const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.DOCUSCOUT_PLAYWRIGHT_MODULE || 'playwright');
const output=path.resolve(__dirname,'../../../integrations/lightspace/runtime.local/browser-'+Date.now());
fs.mkdirSync(output,{recursive:true});
const evidence={startedAt:new Date().toISOString(),mode:'fictional-local-integration',stages:[],errors:[],blockedRequests:[]};
let browser;
async function main(){
  browser=await chromium.launch({headless:true,...(process.env.DOCUSCOUT_CHROMIUM_EXECUTABLE?{executablePath:process.env.DOCUSCOUT_CHROMIUM_EXECUTABLE}:{})});
  for(const [name,width,property] of [['desktop',1440,'fernwood'],['phone',390,'rio-verde']]){
    const context=await browser.newContext({viewport:{width,height:950},serviceWorkers:'block'});
    await context.route('**/*',route=>{const u=new URL(route.request().url());if(['http://127.0.0.1:4185','http://127.0.0.1:4318'].includes(u.origin))return route.continue();evidence.blockedRequests.push(u.origin);return route.abort();});
    const page=await context.newPage();page.on('pageerror',e=>evidence.errors.push(e.message));
    await page.goto(`http://127.0.0.1:4185/checkout/land-review?property=${property}`);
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
    assert.ok((await page.locator('.skip-link').boundingBox()).y<0,'Skip link should be hidden in pointer flow');
    await page.getByRole('button',{name:'Accept issued demo quote'}).click();
    await page.getByRole('button',{name:'Simulate provider delivery'}).waitFor();
    assert.equal(await page.getByLabel('Requested scope').isDisabled(),true);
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
    const request=await context.request.get(`http://127.0.0.1:4318/api/lightspace/requests/${encodeURIComponent(requestId)}`,{headers:{'X-DocuScout-Demo':'lightspace-v1','X-Demo-Role':'buyer'}});
    const record=await request.json();assert.equal(record.stage,'reviewed');assert.equal(record.propertyId,property);assert.equal(record.paymentStatus,'not_connected');assert.equal(record.collectedCents,0);assert.equal(record.accepted.quote.total,2400);assert.ok(record.delivery.content.includes(scope));
    const workUrl=page.url();
    await page.getByRole('link',{name:'Open project progress'}).click();
    const taskState=await page.evaluate(()=>JSON.parse(localStorage.getItem('lightspace-docuscout-demo-v1')));
    assert.equal(taskState.projectTasks.filter(t=>t.requestId===requestId).length,1);
    await page.goto(workUrl);
    await page.getByRole('link',{name:'Find the next service'}).click();
    await page.waitForURL(`**/marketplace?property=${property}`);
    await page.screenshot({path:path.join(output,`${name}-marketplace.png`),fullPage:false,animations:'disabled'});
    // A new browser has no localStorage; server listing must restore the completed work.
    const fresh=await browser.newContext({viewport:{width,height:950}});const recovered=await fresh.newPage();
    await recovered.goto(workUrl);await recovered.getByRole('heading',{name:'Demo work reviewed and recorded.'}).waitFor();
    await recovered.screenshot({path:path.join(output,`${name}-fresh-browser.png`),fullPage:false,animations:'disabled'});
    await fresh.close();await context.close();
    evidence.stages.push({name,property,requestId,quoteId:record.quote.id,versionId:record.quote.versionId,revision:record.revision,stage:record.stage,workUrl,freshBrowserRestored:true,termsExclusionsVisibleBeforeAcceptance:true});
    console.log(`PASS ${name}: brief, original quote, issue, acceptance, delivery, review, task, same-property marketplace, fresh browser`);
  }
  assert.deepEqual(evidence.errors,[]);assert.deepEqual(evidence.blockedRequests,[]);evidence.passed=true;
}
main().catch(error=>{evidence.failure=error.stack;console.error(error);process.exitCode=1;}).finally(async()=>{fs.writeFileSync(path.join(output,'verification.json'),JSON.stringify(evidence,null,2));console.log(`Evidence: ${output}`);await browser?.close();});
