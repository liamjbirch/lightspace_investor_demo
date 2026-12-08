const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { fork, execFileSync } = require('node:child_process'), { createHash } = require('node:crypto');
const { Pool } = require('pg'), { chromium } = require('playwright');
const root = path.resolve(__dirname, '../..'), out = process.env.PILOT_ACCEPTANCE_OUTPUT;
const address = new URL(process.env.POSTGRES_URL);
assert.equal(address.hostname, '127.0.0.1');
assert.match(address.pathname, /^\/docuscout_saved_quote_fixture_native_pilot_browser_[a-z0-9_]+$/);
assert.ok(out && !fs.existsSync(out) && !process.env.FLY_APP_NAME);
fs.mkdirSync(out, { recursive:true });
Object.assign(process.env,{ NODE_ENV:'test', DOCUSCOUT_FIXTURE_DATABASE_URL:address.href,
  LOG_STDOUT_ONLY:'true',LOG_LEVEL:'error',PILOT_SOURCE_ROOT:root,PILOT_BROWSER_REHEARSAL:'1',
  JWT_SECRET:'fictional-pilot-access-not-a-real-credential',JWT_REFRESH_SECRET:'fictional-pilot-refresh-not-a-real-credential',
  NATIVE_FIXTURE_SIGNING_KEY:'fictional-pilot-signing-not-a-real-credential' });
const db = new Pool({ connectionString:address.href }), stages=[], requests=[], errors=[], blocked=[];
const receipt={passed:false,mode:'existing_local_fixture_browser_rehearsal',startedAt:new Date().toISOString(),
  sourceBase:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),
  noRealAccountsCredentialsProvidersOrFunds:true,productionDeployed:false,actualOperatorAccepted:false,
  stages,requests,errors,blockedExternalRequests:blocked};
const pass=(name,detail={})=>{stages.push({name,...detail});console.log('PASS '+name);};
const sha=b=>createHash('sha256').update(b).digest('hex');
let browser,server,log,origin,pp,bp,ip,enrollment;
async function start() {
  log=fs.openSync(path.join(out,`server-${Date.now()}.log`),'a');
  server=fork(path.join(__dirname,'private-pilot-server.cjs'),[],{env:process.env,execArgv:['--require',path.join(__dirname,'outbound-guard.cjs')],stdio:['ignore',log,log,'ipc']});
  origin=await new Promise((resolve,reject)=>{ const timeout=setTimeout(()=>reject(Error('Fixture startup timeout')),20000);
    server.once('message',m=>{clearTimeout(timeout);resolve('http://127.0.0.1:'+m.port);});
    server.once('exit',c=>{clearTimeout(timeout);reject(Error('Fixture exited '+c));}); });
}
async function stop() {
  if(server&&server.exitCode===null){const done=new Promise(r=>server.once('exit',r));server.kill('SIGTERM');await done;}
  if(log){fs.closeSync(log);log=null;}
}
async function page(width=1440){
  const context=await browser.newContext({viewport:{width,height:1000},acceptDownloads:true});
  await context.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();blocked.push(new URL(r.request().url()).origin);return r.abort();});
  const p=await context.newPage();p.setDefaultTimeout(12000);
  p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
  p.on('response',r=>{if(r.url().startsWith(origin+'/api/'))requests.push({method:r.request().method(),path:new URL(r.url()).pathname,status:r.status()});});
  return p;
}
async function shot(p,name){await p.screenshot({path:path.join(out,name+'.png'),fullPage:true,animations:'disabled'});}
async function login(p,email){await p.goto(origin+'/login');await p.getByPlaceholder('you@company.com').fill(email);
  await p.locator('input[type=password]').fill('FictionalIntakeOnly2026!');
  const [response]=await Promise.all([p.waitForResponse(r=>r.url().endsWith('/auth/login')&&r.request().method()==='POST'),
    p.getByRole('button',{name:'Sign in',exact:true}).click()]);assert.equal(response.status(),200);await p.waitForURL('**/dashboard');}
async function refresh(p){await p.getByRole('button',{name:'Refresh order',exact:true}).click();await p.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='Refresh order'&&!b.disabled));}
async function action(p,name,suffix,status=200){const [r]=await Promise.all([p.waitForResponse(r=>r.url().endsWith(suffix)&&r.request().method()==='POST'),p.getByRole('button',{name,exact:true}).click()]);assert.equal(r.status(),status,await r.text());return r;}
async function csv(p,count,status){
  const text='name,sku,price,listPrice,category,description\n'+Array.from({length:count},(_,i)=>`Fictional Product ${String(i+1).padStart(2,'0')},REHEARSAL-${i+1},${5+i},${25+i},Fictional Irrigation,Fictional authorized catalog row`).join('\n')+'\n';
  const name=`fictional-catalog-${count}.csv`;fs.writeFileSync(path.join(out,name),text);
  await p.getByRole('button',{name:'Bulk Upload',exact:true}).click();await p.locator('input[type=file]').setInputFiles({name,mimeType:'text/csv',buffer:Buffer.from(text)});
  const r=await action(p,'Upload Products','/products/bulk',status);const body=await r.json();
  await p.getByRole('button',{name:'OK',exact:true}).waitFor(); const message=await p.locator('.swal2-html-container').innerText(); receipt.importResults ??= []; receipt.importResults.push({count,status,message}); if(status>=400){assert.doesNotMatch(message,/Successfully imported|Server returned|\{\"error\"/i);assert.match(message,/fifty|50/i);} else assert.match(message,/Successfully imported 50/i); await shot(p,'csv-result-'+count); await p.getByRole('button',{name:'OK',exact:true}).click();await p.locator('.swal2-container').waitFor({state:'detached'});return body;
}
(async()=>{
  // This is a clone of the retained November 20 fixture, never a new credential or production database.
  const rows=await db.query('SELECT * FROM native_payments.enrollments');assert.equal(rows.rowCount,1);enrollment=rows.rows[0];
  const users=(await db.query('SELECT id,email,name,password_hash FROM users')).rows;assert.ok(users.every(u=>u.email.endsWith('@example.invalid')));
  await db.query('TRUNCATE native_payments.orders,quotes,quote_versions,quote_line_items,products,product_categories,native_fixture.intents,native_fixture.refund_requests RESTART IDENTITY CASCADE');
  await db.query("UPDATE users SET status='invited' WHERE id=ANY($1::uuid[])",[[enrollment.provider_user_id,enrollment.buyer_user_id]]);
  await db.query('UPDATE native_payments.enrollments SET active=false');
  Object.assign(process.env,{DOCUSCOUT_PRIVATE_PILOT_ENROLLMENT_ID:enrollment.id,DOCUSCOUT_PRIVATE_PILOT_CURRENCY:'USD',DOCUSCOUT_PRIVATE_PILOT_CATALOG_AUTHORIZATION:'fictional-rehearsal-authorized-catalog'});
  receipt.operatorProvisioning={kind:'copied_existing_fictional_invited_users',enrollmentId:enrollment.id,
    providerId:enrollment.provider_user_id,buyerId:enrollment.buyer_user_id,separateOrganizations:enrollment.seller_org_id!==enrollment.buyer_org_id,
    noRealIdentityVerification:true,noCredentialCreation:true};
  assert(receipt.operatorProvisioning.separateOrganizations);
  await start();browser=await chromium.launch({headless:true});pp=await page();
  await login(pp,'provider@example.invalid');await pp.goto(origin+'/lightspace/orders');
  await pp.getByRole('alert').waitFor();await shot(pp,'01-inactive-enrollment-desktop');
  assert.equal((await db.query('SELECT count(*) FROM products')).rows[0].count,'0');
  pass('Original browser login works with retained fictional identity; inactive assignment denies workspace before provisioning activation');
  await db.query('BEGIN');
  await db.query("UPDATE users SET status='active' WHERE id=ANY($1::uuid[])",[[enrollment.provider_user_id,enrollment.buyer_user_id]]);
  await db.query('UPDATE native_payments.enrollments SET active=true WHERE id=$1',[enrollment.id]);await db.query('COMMIT');
  receipt.operatorActivation={enrollment:(await db.query('SELECT id,active,environment FROM native_payments.enrollments WHERE id=$1',[enrollment.id])).rows[0],participants:(await db.query('SELECT id,org_id,name,status FROM users WHERE id=ANY($1::uuid[])',[[enrollment.provider_user_id,enrollment.buyer_user_id]])).rows};
  assert.ok(receipt.operatorActivation.enrollment.active && receipt.operatorActivation.participants.every(u=>u.status==='active'));
  await pp.reload();await pp.getByRole('heading',{name:'Your private orders',exact:true}).waitFor();
  await pp.goto(origin+'/rules?tab=catalog');await pp.getByRole('button',{name:'Bulk Upload',exact:true}).waitFor();
  await csv(pp,51,400);assert.equal((await db.query('SELECT count(*) FROM products')).rows[0].count,'0');
  await shot(pp,'02-oversized-import-recovery');
  // Failed upload keeps its dialog open for correction.
  const cancel=pp.getByRole('button',{name:'Cancel',exact:true});if(await cancel.isVisible())await cancel.click();
  const imported=await csv(pp,50,201);assert.equal(imported.count,50);
  assert.equal((await db.query('SELECT count(*) FROM products WHERE org_id=$1',[enrollment.seller_org_id])).rows[0].count,'50');
  await shot(pp,'03-imported-catalog-desktop');
  pass('Original CSV upload rejects 51 rows without writes; the corrected 50-row upload persists through the original import controls');
  await pp.goto(origin+'/quotes');await pp.getByRole('button',{name:'Manual Quote',exact:true}).click();
  await pp.getByRole('status').filter({hasText:'Private pilot for'}).waitFor();
  assert.equal(await pp.getByPlaceholder('Enter customer name').inputValue(),'Fictional enrolled buyer');
  assert.ok(await pp.getByPlaceholder('Enter customer name').getAttribute('readonly')!==null);
  await pp.getByPlaceholder('customer@email.com').fill('fictional-buyer@example.invalid');
  await pp.getByRole('button',{name:'Select Products',exact:true}).click();
  for(let i=1;i<=10;i++)await pp.getByRole('heading',{name:'Fictional Product '+String(i).padStart(2,'0'),exact:true}).first().click();
  await pp.getByRole('button',{name:'Add to Quote',exact:true}).click();await shot(pp,'04-ten-line-editor-desktop');
  const saved=await action(pp,'Save Quote','/quotes',201);const q=(await saved.json()).quote;
  assert.equal(q.customerId,enrollment.customer_id);assert.equal(q.lineItems.length,10);
  receipt.quoteId=q.id;receipt.versionId=q.currentVersionId;
  pass('Original browser editor saves ten catalog lines for the enrolled customer');
  // Continue with the same original saved quote. No seeded quote replaces editor output.
  const [approved]=await Promise.all([pp.waitForResponse(r=>r.url().endsWith('/quotes/'+q.id+'/status')&&r.request().method()==='PUT'),pp.getByRole('button',{name:'Approve',exact:true}).click()]);assert.equal(approved.status(),200);
  bp=await page(390);await login(bp,'buyer@example.invalid');await bp.goto(origin+'/lightspace/orders');
  await bp.getByLabel('Enrolled customer',{exact:true}).selectOption(enrollment.id);
  await bp.getByLabel('Private project brief',{exact:true}).fill('Fictional operator rehearsal: original fifty-SKU catalog and ten-line irrigation quote. No real order or funds.');
  const created=await action(bp,'Save private brief','/lightspace-native/orders');const order=await created.json();receipt.orderId=order.id;
  await bp.waitForURL('**/lightspace/orders/'+order.id);await pp.goto(origin+'/lightspace/orders/'+order.id);
  await pp.getByLabel('Approved original quote',{exact:true}).selectOption(q.id);await pp.getByRole('checkbox').check();await action(pp,'Send scope for review','/issue');
  await refresh(bp);await shot(bp,'05-customer-scope-phone');await bp.getByRole('checkbox').check();await action(bp,'Accept original scope','/accept-scope');
  await action(bp,'Review fictional token terms','/terms');await bp.getByRole('checkbox').check();await action(bp,'Accept fictional token terms','/accept-terms');
  await action(bp,'Check payment status','/reconcile');await shot(bp,'06-pending-phone');
  await refresh(pp);assert.ok(await pp.getByRole('button',{name:'Deliver original quote',exact:true}).isDisabled());
  const f=(await db.query('SELECT * FROM native_fixture.intents WHERE id=$1',['fixture-intent:'+order.id])).rows[0],now=new Date().toISOString();
  await db.query('UPDATE native_fixture.intents SET payment=payment||$2::jsonb,settlement=settlement||$3::jsonb WHERE id=$1',[f.id,
    {status:'confirmed',finality:'final',receivedAtomic:f.terms.buyerTotalAtomic,paidAt:now,transferKey:'fictional:browser:rehearsal:0'},
    {status:'settled',sellerReceivedAtomic:f.terms.sellerNetAtomic,platformReceivedAtomic:f.terms.platformFeeAtomic,transferKeys:['fictional:browser:settlement'],settledAt:now}]);
  await action(bp,'Check payment status','/reconcile');await refresh(pp);await action(pp,'Deliver original quote','/deliver');await refresh(bp);
  assert.ok(await bp.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await shot(bp,'07-delivered-phone');
  for(const [label,extension] of [['Download original quote','html'],['Download original PDF','pdf'],['Download original CSV','csv'],['Download original JSON','json']]) {
    const pending=bp.waitForEvent('download');await bp.getByRole('button',{name:label,exact:true}).click();await(await pending).saveAs(path.join(out,'customer-quote.'+extension));
  }
  for(const ext of ['html','json','csv'])assert.doesNotMatch(fs.readFileSync(path.join(out,'customer-quote.'+ext),'utf8'),/costBasis|costPrice|marginPercent|fictional-buyer@example\.invalid/);
  pass('Same browser-saved quote passes scope/fixture consent and delivery; phone downloads original customer-safe HTML, PDF, CSV and JSON');
  ip=await page(390);await login(ip,'intruder@example.invalid');await ip.goto(origin+'/lightspace/orders/'+order.id);
  await ip.getByRole('alert').waitFor();assert.equal(await ip.getByRole('button',{name:'Download original quote',exact:true}).count(),0);await shot(ip,'08-unauthorized-phone');
  pass('A separately signed-in fictional unauthorized user cannot see the private quote or customer download controls');
  await bp.reload();await bp.getByRole('heading',{name:'Your quote is delivered',exact:true}).waitFor();
  await bp.setViewportSize({width:1440,height:1000});await shot(bp,'09-delivered-desktop');
  assert.equal((await db.query('SELECT count(*) FROM native_payments.delivery_jobs WHERE order_id=$1',[order.id])).rows[0].count,'1');
  receipt.passed=true;
})().catch(async e=>{receipt.error=e.stack;console.error(e.stack);for(const [label,p] of [['provider',pp],['buyer',bp]])if(p){await shot(p,'failure-'+label).catch(()=>{});fs.writeFileSync(path.join(out,'failure-'+label+'.txt'),await p.locator('body').innerText().catch(()=>''));}process.exitCode=1;})
.finally(async()=>{if(browser)await browser.close();await stop();await db.end();receipt.finishedAt=new Date().toISOString();receipt.sourceFiles={};
  for(const f of ['backend/src/services/privatePilot.ts','backend/src/routes/user.ts','src/pages/NewQuote.tsx','src/context/AppContext.tsx','src/pages/RulesEngine.tsx','src/services/apiService.ts','backend/tests/private-pilot-browser.cjs','backend/tests/private-pilot-server.cjs'])receipt.sourceFiles[f]=sha(fs.readFileSync(path.join(root,f)));
  receipt.frontendFiles={};for(const f of fs.readdirSync(path.join(root,'dist/assets')))receipt.frontendFiles['dist/assets/'+f]=sha(fs.readFileSync(path.join(root,'dist/assets',f)));
  fs.writeFileSync(path.join(out,'acceptance.json'),JSON.stringify(receipt,null,2)+'\n');});
