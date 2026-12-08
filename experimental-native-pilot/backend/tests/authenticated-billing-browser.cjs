// Real original UI/API/PostgreSQL; fictional Stripe redirects are intercepted.
const fs=require('node:fs'),path=require('node:path'),net=require('node:net'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{randomUUID}=require('node:crypto');
const {Pool}=require('pg'),Stripe=require('stripe');
const {chromium}=require(process.env.DOCUSCOUT_PLAYWRIGHT_MODULE || 'playwright');
const backend=path.resolve(__dirname,'..'), root=path.resolve(backend,'..');
const output=path.resolve(process.env.DOCUSCOUT_ACCEPTANCE_OUTPUT);assert.ok(!fs.existsSync(output));fs.mkdirSync(output,{recursive:true});
const db=process.env.DOCUSCOUT_FIXTURE_DATABASE_URL, dbURL=new URL(db);assert.equal(dbURL.hostname,'127.0.0.1');assert.match(dbURL.pathname,/^\/docuscout_saved_quote_fixture_checkout_/);
const pool=new Pool({connectionString:db}),result={qualification:'Local browser and database with fictional provider; no real checkout/payment',stages:[],stderr:'',stdout:''};
let app,browser;
(async()=>{
 const server=net.createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;await new Promise(r=>server.close(r));
 const origin=`http://127.0.0.1:${port}`,offer={...JSON.parse(fs.readFileSync(process.env.DOCUSCOUT_BROWSER_OFFER_FILE,'utf8')),applicationOrigin:origin};
 const offerFile=path.join(output,'fictional-offer.json');fs.writeFileSync(offerFile,JSON.stringify(offer));
 const env={PATH:process.env.PATH,HOME:output,NODE_ENV:'production',PORT:String(port),DOCUSCOUT_SECRET_SOURCE:'environment',POSTGRES_URL:db,
 DOCUSCOUT_FIXTURE_DATABASE_URL:db,JWT_SECRET:'original-checkout-fictional-access-secret-32',JWT_REFRESH_SECRET:'original-checkout-fictional-refresh-secret-32',
 STRIPE_SECRET_KEY:'sk_test_original_checkout_fictional',STRIPE_WEBHOOK_SECRET:'whsec_original_checkout_fictional',DOCUSCOUT_BILLING_CONTRACT:'original-authenticated-v1',
 DOCUSCOUT_BILLING_MODE:'test',DOCUSCOUT_BILLING_ACCOUNT_ID:offer.accountId,DOCUSCOUT_BILLING_OFFER_FILE:offerFile,SKIP_MIGRATIONS:'true',SKIP_DB_INIT:'true',
 LOG_STDOUT_ONLY:'true',LOG_LEVEL:'error',AWS_EC2_METADATA_DISABLED:'true',FRONTEND_URL:origin,ALLOWED_ORIGINS:origin,DOCUSCOUT_WEB_ROOT:path.join(root,'dist'),DOCUSCOUT_FIXTURE_RUNTIME_ROOT:backend};
 app=spawn(process.execPath,['--require',path.join(__dirname,'outbound-guard.cjs'),'--require',path.join(__dirname,'authenticated-billing-fixture-provider.cjs'),'dist/standalone.js'],{cwd:backend,env});
 app.stdout.on('data',d=>result.stdout+=d);app.stderr.on('data',d=>result.stderr+=d);
 let ready=false;for(let i=0;i<100;i++){if(app.exitCode!==null)throw new Error('App exited before readiness');try{if((await fetch(origin+'/ready',{headers:{'x-forwarded-proto':'https'}})).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}assert.ok(ready);
 assert.match(result.stderr,/FIXTURE_OUTBOUND_GUARD_READY/);
 browser=await chromium.launch({headless:true});const context=await browser.newContext({viewport:{width:1440,height:1100},extraHTTPHeaders:{'x-forwarded-proto':'https'}});
 await context.route('**/*',async route=>{
  const url=new URL(route.request().url());if(url.origin===origin)return route.continue();
  if(['checkout.stripe.com','billing.stripe.com'].includes(url.hostname)){result.stages.push('fictional-redirect-'+url.hostname);return route.fulfill({contentType:'text/html',body:'<p>Fictional provider redirect accepted</p>'});}
  return route.abort();
 });
 const signup=await context.request.post(origin+'/api/auth/signup',{headers:{origin,'x-forwarded-proto':'https'},data:{email:`browser-${randomUUID()}@example.invalid`,password:'FictionalPass1!Long',firstName:'Browser',lastName:'Owner'}});
 assert.equal(signup.status(),201);const auth=await signup.json();
 await context.addInitScript(({token,user})=>{localStorage.setItem('accessToken',token);localStorage.setItem('user',JSON.stringify(user));},{token:auth.accessToken,user:auth.user});
 const org=(await pool.query('SELECT org_id FROM users WHERE id=$1',[auth.user.id])).rows[0].org_id;
 for(const name of ['Second Member','Third Member'])await pool.query("INSERT INTO users(org_id,name,email,status) VALUES($1,$2,$3,'active')",[org,name,randomUUID()+'@example.invalid']);
 const page=await context.newPage();await page.goto(origin+'/profile');
 await page.getByRole('heading',{name:'Billing & Subscription',exact:true}).waitFor();
 await page.getByRole('button',{name:'Upgrade to Pro',exact:true}).waitFor();
 assert.match(await page.locator('body').innerText(),/Test checkout\. No real payment\./);
 await page.getByLabel(/Second Member/).check();await page.getByLabel(/Third Member/).check();
 assert.equal(await page.getByRole('button',{name:'Save seats',exact:true}).isEnabled(),false);
 await page.getByLabel(/Third Member/).uncheck();
 const saved=page.waitForResponse(r=>r.url().endsWith('/api/billing/seats')&&r.request().method()==='PUT');
 await page.getByRole('button',{name:'Save seats',exact:true}).click();assert.equal((await saved).status(),200);
 await page.screenshot({path:path.join(output,'desktop.png'),fullPage:true});result.stages.push('desktop-configured-price-test-disclosure-two-seat-save');
 await page.setViewportSize({width:390,height:844});
 const overflow=await page.evaluate(()=>[...document.querySelectorAll('body *')].map(e=>({tag:e.tagName,cls:e.className,left:e.getBoundingClientRect().left,right:e.getBoundingClientRect().right})).filter(e=>e.right>window.innerWidth+1));fs.writeFileSync(path.join(output,'mobile-overflow.json'),JSON.stringify(overflow,null,2));
 await page.screenshot({path:path.join(output,'mobile.png'),fullPage:true});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
 await page.screenshot({path:path.join(output,'mobile.png'),fullPage:true});result.stages.push('mobile-no-horizontal-overflow');
 await page.getByRole('button',{name:'Upgrade to Pro',exact:true}).click();await page.waitForURL('https://checkout.stripe.com/**');
 const intent=(await pool.query('SELECT * FROM billing_checkout_intents WHERE org_id=$1',[org])).rows[0];assert.ok(intent.customer_id&&intent.checkout_id);
 assert.equal(Number((await pool.query('SELECT count(*) FROM subscriptions WHERE org_id=$1',[org])).rows[0].count),0);
 result.stages.push('browser-checkout-durable-intent-without-premature-paid-access');
 // API permission survives real original quote creation after fictional signed fulfillment.
 const read=async(kind,id)=>(await pool.query('SELECT body FROM fixture_checkout_objects WHERE kind=$1 AND object_id=$2',[kind,id])).rows[0].body;
 const put=async(kind,id,body)=>pool.query('INSERT INTO fixture_checkout_objects(kind,object_id,body) VALUES($1,$2,$3) ON CONFLICT(kind,object_id) DO UPDATE SET body=EXCLUDED.body',[kind,id,body]);
 const checkout=await read('checkout',intent.checkout_id),subId='sub_browser_'+intent.id,invoiceId='in_browser_'+intent.id,chargeId='ch_browser_'+intent.id;
 const start=Math.floor(Date.now()/1000)-2,end=start+30*86400,list={has_more:false,data:[{price:{id:offer.priceId},quantity:1,period:{start,end}}]};
 Object.assign(checkout,{status:'complete',payment_status:'paid',subscription:subId,url:null});await put('checkout',checkout.id,checkout);
 const invoice={object:'invoice',id:invoiceId,customer:intent.customer_id,subscription:subId,charge:chargeId,livemode:false,currency:'usd',total:9900,amount_paid:9900,amount_remaining:0,status:'paid',paid:true,lines:list};
 await put('invoice',invoiceId,invoice);await put('charge',chargeId,{object:'charge',id:chargeId,customer:intent.customer_id,invoice:invoiceId,livemode:false,currency:'usd',amount:9900,amount_captured:9900,amount_refunded:0,paid:true,disputed:false});
 await put('subscription',subId,{object:'subscription',id:subId,customer:intent.customer_id,metadata:checkout.metadata,livemode:false,status:'active',start_date:start,current_period_start:start,current_period_end:end,cancel_at:null,cancel_at_period_end:false,items:list,latest_invoice:invoice});
 const event={id:'evt_browser_'+randomUUID(),object:'event',type:'checkout.session.completed',api_version:'2023-10-16',livemode:false,data:{object:checkout}};
 const body=JSON.stringify(event),stripe=new Stripe(env.STRIPE_SECRET_KEY);const signature=stripe.webhooks.generateTestHeaderString({payload:body,secret:env.STRIPE_WEBHOOK_SECRET});
 const fulfilled=await context.request.post(origin+'/api/billing/webhook',{headers:{'content-type':'application/json','stripe-signature':signature},data:body});assert.equal(fulfilled.status(),200,await fulfilled.text());
 const productId=randomUUID();await pool.query("INSERT INTO products(id,org_id,name,sku,base_price,cost_price) VALUES($1,$2,'Fictional Item','BROWSER-FIXTURE',125,20)",[productId,org]);
 const quote=await context.request.post(origin+'/api/quotes',{headers:{authorization:'Bearer '+auth.accessToken},data:{quoteNumber:'QA-'+Date.now(),customerId:randomUUID(),customerName:'Fictional Customer',subtotal:250,discountTotal:0,taxTotal:0,feesTotal:0,total:250,lineItems:[{productId,name:'Fictional Item',quantity:2,unitPrice:125,costBasis:20,lineDiscountTotal:0,lineTaxTotal:0,lineTotal:250}]}});
 assert.equal(quote.status(),201,await quote.text());const savedQuote=await quote.json();assert.equal(savedQuote.quote.lineItems[0].costBasis,20);result.stages.push('paid-original-quote-created-with-cost-snapshot');
 await page.goto(origin+'/profile');await page.getByRole('button',{name:'Manage Billing',exact:true}).waitFor();
 await page.getByRole('button',{name:'Manage Billing',exact:true}).click();await page.waitForURL('https://billing.stripe.com/**');
 result.stages.push('browser-bound-customer-portal');result.result='passed';
})().catch(e=>{result.result='failed';result.error={message:e.message,stack:e.stack};process.exitCode=1;console.error(e);}).finally(async()=>{
 if(browser)await browser.close();if(app&&app.exitCode===null){const done=new Promise(r=>app.once('exit',r));app.kill('SIGTERM');await done;}
 result.appExitCode=app?.exitCode;await pool.end();fs.writeFileSync(path.join(output,'browser-acceptance.json'),JSON.stringify(result,null,2));console.log(JSON.stringify({result:result.result,stages:result.stages,error:result.error?.message}));
});
