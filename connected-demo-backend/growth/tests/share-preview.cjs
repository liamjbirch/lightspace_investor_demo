// Public mode uses only operator-classified calculations/proof. It never submits contact or interest.
const {chromium}=require(process.env.DOCUSCOUT_PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const origin=process.env.GROWTH_ORIGIN,out=process.env.GROWTH_OUTPUT;
assert(origin&&out&&!fs.existsSync(out));fs.mkdirSync(out,{recursive:true});
const canonical='https://lightspace-docuscout-demo.fly.dev/docuscout/';
const image=canonical+'share/dealer-quoting-v1.png';
const result={passed:false,checkedAt:new Date().toISOString(),origin,rawPages:[],viewports:[],errors:[],interestSubmitted:false,customerEventsCreated:false};
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.DOCUSCOUT_CHROMIUM_EXECUTABLE});
 try{
  const parser=await browser.newPage();
  for(const route of ['/docuscout/','/docuscout/?utm_source=lightspace&utm_medium=marketplace&utm_campaign=dealer-workflow&audience=operator','/docuscout?utm_source=lightspace&audience=operator']){
   const response=await fetch(origin+route);assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/text\/html/);
   const html=await response.text();
   const meta=await parser.evaluate(html=>{const d=new DOMParser().parseFromString(html,'text/html');return {canonical:d.querySelector('link[rel=canonical]').href,entries:[...d.querySelectorAll('meta[property],meta[name^="twitter:"]')].map(m=>[m.getAttribute('property')||m.name,m.content])};},html);
   const values=Object.fromEntries(meta.entries);assert.equal(meta.entries.length,Object.keys(values).length);
   for(const key of ['og:title','og:description','og:site_name','og:image:alt','twitter:title','twitter:description','twitter:image:alt'])assert.ok(values[key]?.length>5,key);
   assert.equal(meta.canonical,canonical);assert.equal(values['og:url'],canonical);assert.equal(values['og:type'],'website');
   assert.equal(values['og:image'],image);assert.equal(values['og:image:secure_url'],image);assert.equal(values['twitter:image'],image);
   assert.equal(values['og:image:type'],'image/png');assert.equal(values['og:image:width'],'1200');assert.equal(values['og:image:height'],'630');assert.equal(values['twitter:card'],'summary_large_image');
   assert.match(values['og:description'],/fictional/);assert.match(values['og:description'],/no live subscriptions/);
   if(route.startsWith('/docuscout?'))assert.ok(new URL(response.url).searchParams.has('utm_source'),'trailing slash redirect must retain attribution');
   result.rawPages.push({route,status:response.status,canonical:meta.canonical,metadata:values});
  }
  const imageResponse=await fetch(origin+'/docuscout/share/dealer-quoting-v1.png');assert.equal(imageResponse.status,200);assert.equal(imageResponse.headers.get('content-type'),'image/png');
  const bytes=Buffer.from(await imageResponse.arrayBuffer());assert.equal(bytes.readUInt32BE(16),1200);assert.equal(bytes.readUInt32BE(20),630);assert.equal(bytes.subarray(1,4).toString(),'PNG');
  result.image={status:200,mime:'image/png',width:1200,height:630,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
  const robots=await(await fetch(origin+'/robots.txt')).text();assert.ok(robots.includes('Allow: /docuscout/share/dealer-quoting-v1.png$'));assert.ok(robots.includes('Allow: /docuscout/?'));assert.ok(robots.includes('Disallow: /\n'));
  await parser.setViewportSize({width:390,height:205});await parser.setContent('<style>body{margin:0}img{display:block;width:390px;height:auto}</style><img alt="DocuScout share preview" src="data:image/png;base64,'+bytes.toString('base64')+'">');await parser.locator('img').evaluate(e=>e.decode());await parser.screenshot({path:path.join(out,'share-card-390.png')});await parser.close();
  for(const width of [1440,390]){
   const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'});const page=await context.newPage();
   page.on('pageerror',e=>result.errors.push(e.message));
   await page.route('**/api/docuscout-growth/interest',()=>{throw new Error('Share preview check must never submit interest');});
   let sessionRequest;
   page.on('request',r=>{if(r.url().endsWith('/api/docuscout-growth/session'))sessionRequest=r.postDataJSON();});
   const query='?utm_source=lightspace&utm_medium=marketplace&utm_campaign=dealer-workflow&audience=operator&property=fernwood';
   await page.goto(origin+'/docuscout/'+query);await page.getByRole('heading',{name:/Make the next quote/}).waitFor();
   await page.getByRole('link',{name:/Calculate the opportunity/}).click();assert.equal(new URL(page.url()).searchParams.get('utm_source'),'lightspace');
   await page.locator('#quotes').fill('20');assert.equal(await page.locator('#business-use').isChecked(),false);
   await page.getByRole('button',{name:'Calculate my workflow'}).click();await page.getByText('Estimate ready.',{exact:false}).waitFor();
   assert.equal(await page.locator('#hours-result').innerText(),'7.22');assert.equal(await page.locator('#value-result').innerText(),'$216.67');
   assert.deepEqual(sessionRequest,{audience:'operator',source:'lightspace',medium:'marketplace',campaign:'dealer-workflow'});
   const history=page.waitForResponse(r=>r.url().endsWith('/proof')&&r.status()===200);await page.locator('#history-step summary').click();await history;
   const proof=page.waitForResponse(r=>r.url().endsWith('/proof')&&r.status()===200),popup=context.waitForEvent('page');await page.locator('#sample-html').click();const copy=await popup;await copy.waitForLoadState();assert.match(await copy.locator('body').innerText(),/398.50/);await copy.close();await proof;
   const pdf=await context.request.get(origin+'/docuscout/samples/fictional-quote.pdf');assert.equal(pdf.status(),200);assert.equal(createHash('sha256').update(await pdf.body()).digest('hex'),'d30f6c3eb5bf73c228d9bc5f51468ad078c3d415c5ca9e62788d877f5b6907e1');
   await page.getByText('You have reviewed the original workflow.',{exact:false}).waitFor();
   await page.locator('#interest-submit').scrollIntoViewIfNeeded();assert.equal(await page.locator('#interest-submit').isEnabled(),true);assert.equal(await page.locator('#interest-form').evaluate(f=>f.checkValidity()),false);
   assert.equal(new URL(page.url()).searchParams.get('property'),'fernwood');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await page.screenshot({path:path.join(out,width+'-pilot-action.png'),fullPage:false});
   result.viewports.push({width,sourcePreserved:true,operatorClassification:true,calculator:true,originalCustomerCopy:true,pdfUnchanged:true,pilotActionAvailable:true,contactRequired:true,noOverflow:true});await context.close();
  }
  assert.deepEqual(result.errors,[]);result.passed=true;console.log('PASS raw share metadata, image, canonical/query handling, operator destination and pilot action');
 }finally{await browser.close();fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify(result,null,2)+'\n');}
})().catch(e=>{console.error(e);process.exitCode=1;});
