const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.DOCUSCOUT_PLAYWRIGHT_MODULE || 'playwright');
const base=process.env.LIGHTSPACE_TEST_ORIGIN||'http://127.0.0.1:4320';
const tokenFlow=process.env.LIGHTSPACE_TEST_TOKEN_FLOW==='true';
const output=path.resolve('hosted-evidence.local/browser-'+Date.now());
fs.mkdirSync(output,{recursive:true});
const evidence={startedAt:new Date().toISOString(),mode:'hosted-fictional-integration',tokenFlow,stages:[],errors:[],blockedRequests:[]};
let browser;
async function main(){
  browser=await chromium.launch({headless:true,...(process.env.DOCUSCOUT_CHROMIUM_EXECUTABLE?{executablePath:process.env.DOCUSCOUT_CHROMIUM_EXECUTABLE}:{})});
  for(const [name,width,property] of [['desktop',1440,'fernwood'],['phone',390,'rio-verde']]){
    const context=await browser.newContext({viewport:{width,height:950},serviceWorkers:'block'});
    await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===base)return route.continue();evidence.blockedRequests.push(u.origin);return route.abort();});
    const page=await context.newPage();page.on('pageerror',e=>evidence.errors.push(e.message));
    await page.goto(`${base}/checkout/land-review?property=${property}`);
    await page.getByLabel('What would you like to achieve?').fill(`Fictional ${name} demonstration: assess evidence gaps before choosing water planning options.`);
    await page.getByRole('checkbox').check();
    await page.getByRole('button',{name:'Review demo order'}).click();
    await page.getByRole('button',{name:'Create demo order'}).click();
    await page.getByRole('link',{name:'View demo request'}).click();
    await page.getByRole('button',{name:'Simulate sample delivery'}).click();
    await page.getByRole('button',{name:'Add 3 demo tasks to project'}).click();
    await page.getByRole('button',{name:'Request follow-up work'}).click();
    await page.getByRole('heading',{name:'A clear brief. An accountable record.'}).waitFor();
    const requestId=decodeURIComponent(new URL(page.url()).pathname.split('/').pop());
    const scope=`Fictional ${name} ${property}: prepare phased water planning options, evidence gaps and a site visit checklist. No installation or measured quantities.`;
    await page.getByLabel('Requested scope').fill(scope);
    await page.getByRole('button',{name:'Prepare DocuScout quote',exact:true}).click();
    await page.getByRole('button',{name:'Review as demo provider'}).click();
    await page.getByRole('button',{name:'Simulate provider review and issue'}).click();
    await page.getByRole('button',{name:'Accept issued demo quote'}).waitFor();
    if(name==='desktop'){
      await page.getByLabel('Requested scope').fill(scope+' Include a phased implementation outline.');
      assert.equal(await page.getByRole('button',{name:'Accept issued demo quote'}).isDisabled(),true);
      await page.getByRole('button',{name:'Prepare revised DocuScout quote'}).click();
      await page.getByRole('button',{name:'Review as demo provider'}).click();
      await page.getByRole('button',{name:'Simulate provider review and issue'}).click();
      await page.getByRole('heading',{name:'Quote · revision 2'}).waitFor();
    }
    await page.getByText('Deliverables, exclusions and terms',{exact:true}).waitFor();
    assert.equal(await page.locator('details.quote-terms').getAttribute('open'),'');
    await page.getByText('Installation, surveying, permits and engineering advice',{exact:true}).waitFor();
    await page.getByText('Planning brief with phased options',{exact:true}).waitFor();
    assert.match(await page.locator('details.quote-terms').innerText(),/No charge, booking or real work authorization/);
    if(tokenFlow)assert.equal(await page.getByRole('region',{name:'Illustrative platform-token payment'}).count(),0);
    assert.ok((await page.locator('.skip-link').boundingBox()).y<0,'Skip link should be hidden in pointer flow');
    await page.getByRole('button',{name:'Accept issued demo quote'}).click();
    await page.getByRole('button',{name:'Simulate provider delivery'}).waitFor();
    assert.equal(await page.getByLabel('Requested scope').isDisabled(),true);
    if(tokenFlow){
      const tokenSession=await page.evaluate(async()=>{const r=await fetch('/api/lightspace/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({demo:true})});return r.json();});
      const read=async()=>{const r=await context.request.get(`${base}/api/lightspace/requests/${encodeURIComponent(requestId)}`,{headers:{'X-LightSpace-Session':tokenSession.sessionId}});assert.equal(r.status(),200);return r.json();};
      const before=await read();
      const flow=page.getByRole('region',{name:'Illustrative platform-token payment'});
      assert.match(await page.locator('body').innerText(),/Reference estimate · USD/);
      assert.match(await flow.innerText(),/Platform-token amount: To be defined/);
      await flow.getByRole('button',{name:'Review token payment'}).click();
      assert.equal(await flow.getByRole('button',{name:'Simulate platform-token payment'}).isDisabled(),true);
      await flow.getByRole('checkbox').check();
      await flow.evaluate(el=>el.scrollIntoView({block:'start'}));
      assert.ok((await page.locator('.skip-link').boundingBox()).y<0);
      await page.screenshot({path:path.join(output,`${name}-token-review.png`),fullPage:false,animations:'disabled'});
      await flow.getByRole('button',{name:'Simulate platform-token payment'}).click();
      await flow.getByRole('heading',{name:'Simulation complete. No settlement occurred.'}).waitFor();
      assert.deepEqual(await read(),before,'Browser payment simulation must not change any server record');
      const payments=await page.evaluate(id=>JSON.parse(localStorage.getItem('lightspace-hosted-demo-v1:'+id)).tokenPayments,tokenSession.sessionId);
      const quote=before.accepted.quote;
      const key=JSON.stringify([before.propertyId,before.id,before.accepted.id,quote.id,quote.revision,quote.versionId,quote.contentHash]);
      assert.equal(Object.keys(payments).length,1);assert.equal(payments[key].mode,'illustrative');assert.equal(payments[key].tokenAmount,null);assert.equal(payments[key].settlement,'not_connected');
      await flow.evaluate(el=>el.scrollIntoView({block:'start'}));
      assert.ok((await page.locator('.skip-link').boundingBox()).y<0);
      await page.screenshot({path:path.join(output,`${name}-token-recorded.png`),fullPage:false,animations:'disabled'});
      await page.reload();
      await page.getByRole('heading',{name:'Simulation complete. No settlement occurred.'}).waitFor();
      await page.getByRole('button',{name:'Continue to sample delivery'}).click();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    }
    // A full-page capture while scrolled can paint an offscreen fixed skip link
    // inside the output. Capture from the actual top viewport instead.
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({path:path.join(output,`${name}-accepted.png`),fullPage:true,animations:'disabled'});
    await page.reload();
    await page.getByRole('button',{name:'Simulate provider delivery'}).click();
    await page.getByRole('heading',{name:'Water resilience planning brief (sample)'}).waitFor();
    await page.getByRole('button',{name:'Review demo delivery and complete task'}).click();
    await page.getByRole('heading',{name:'Demo work reviewed and recorded.'}).waitFor();
    await page.reload();
    await page.getByRole('heading',{name:'Demo work reviewed and recorded.'}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    const session=await page.evaluate(async()=>{const r=await fetch('/api/lightspace/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({demo:true})});return r.json();});
    const request=await context.request.get(`${base}/api/lightspace/requests/${encodeURIComponent(requestId)}`,{headers:{'X-LightSpace-Session':session.sessionId}});
    const record=await request.json();assert.equal(record.stage,'reviewed');assert.equal(record.propertyId,property);assert.equal(record.paymentStatus,'not_connected');assert.equal(record.collectedCents,0);assert.equal(record.accepted.quote.total,2400);assert.ok(record.delivery.content.includes(scope));
    const workUrl=page.url();
    await page.getByRole('link',{name:'Open project progress'}).click();
    const taskState=await page.evaluate(id=>JSON.parse(localStorage.getItem('lightspace-hosted-demo-v1:'+id)),session.sessionId);
    assert.equal(taskState.projectTasks.filter(t=>t.requestId===requestId).length,1);
    await page.goto(workUrl);
    await page.getByRole('link',{name:'Find the next service'}).click();
    await page.waitForURL(`**/marketplace?property=${property}`);
    await page.screenshot({path:path.join(output,`${name}-marketplace.png`),fullPage:false,animations:'disabled'});
    // Preserve only the HttpOnly cookie while clearing browser workspace state.
    const cookies=await context.cookies();
    const fresh=await browser.newContext({viewport:{width,height:950}});await fresh.addCookies(cookies);const recovered=await fresh.newPage();
    await recovered.goto(workUrl);await recovered.getByRole('heading',{name:'Demo work reviewed and recorded.'}).waitFor();
    if(tokenFlow){
      await recovered.getByRole('button',{name:'Review token payment'}).waitFor();
      assert.equal(await recovered.getByRole('heading',{name:'Simulation complete. No settlement occurred.'}).count(),0,'Cookie-only restore must not invent a payment simulation');
    }
    await recovered.getByRole('link',{name:/Source BirdEye/}).click();
    await recovered.getByText(`Fictional ${name} demonstration: assess evidence gaps before choosing water planning options.`,{exact:false}).waitFor();
    await recovered.screenshot({path:path.join(output,`${name}-restored-source.png`),fullPage:false,animations:'disabled'});
    await fresh.close();
    if(tokenFlow){
      await page.getByRole('button',{name:'Reset demo',exact:true}).click();
      await page.getByRole('button',{name:'Reset demo',exact:true}).last().click();
      await page.waitForURL(base+'/');
      assert.equal(await page.evaluate(id=>localStorage.getItem('lightspace-hosted-demo-v1:'+id),session.sessionId),null,'Reset must remove the old visitor payment simulation');
    }
    await context.close();
    evidence.stages.push({name,property,requestId,quoteId:record.quote.id,versionId:record.quote.versionId,revision:record.revision,stage:record.stage,workUrl,cookieOnlyBrowserRestored:true,sourceBriefRestored:true,termsExclusionsVisibleBeforeAcceptance:true,...(tokenFlow?{tokenSimulation:{consentRequired:true,exactAcceptedIdentity:true,browserLocalOnly:true,serverRecordUnchanged:true,resetCleared:true}}:{})});
    console.log(`PASS ${name}: brief, original quote, issue, acceptance, delivery, review, task, same-property marketplace, fresh browser`);
  }
  assert.deepEqual(evidence.errors,[]);assert.deepEqual(evidence.blockedRequests,[]);evidence.passed=true;
}
main().catch(error=>{evidence.failure=error.stack;console.error(error);process.exitCode=1;}).finally(async()=>{fs.writeFileSync(path.join(output,'verification.json'),JSON.stringify(evidence,null,2));console.log(`Evidence: ${output}`);await browser?.close();});
