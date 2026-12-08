const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { randomUUID, createHash } = require('node:crypto'), { fork, execFileSync } = require('node:child_process');
const root = path.resolve(process.env.PILOT_SOURCE_ROOT || path.join(__dirname, '../..'));
const out = process.env.PILOT_ACCEPTANCE_OUTPUT, baseline = process.env.PILOT_BASELINE === '1';
const url = new URL(process.env.POSTGRES_URL);
assert.equal(url.hostname, '127.0.0.1');
assert.match(url.pathname, /^\/docuscout_saved_quote_fixture_native_pilot_[a-z0-9_]+$/);
assert(out && !fs.existsSync(out)); fs.mkdirSync(out, { recursive: true });
Object.assign(process.env, { NODE_ENV: 'test', DOCUSCOUT_FIXTURE_DATABASE_URL: url.href,
  LOG_STDOUT_ONLY: 'true', LOG_LEVEL: 'error', JWT_SECRET: 'fictional-pilot-access-not-a-real-credential',
  JWT_REFRESH_SECRET: 'fictional-pilot-refresh-not-a-real-credential',
  NATIVE_FIXTURE_SIGNING_KEY: 'fictional-pilot-signing-not-a-real-credential', PILOT_SOURCE_ROOT: root });
for (const key of ['FLY_APP_NAME','DOCUSCOUT_DATABASE_MODE','DOCUSCOUT_BILLING_CONTRACT']) assert(!process.env[key]);
const load = p => require(path.join(root, 'backend/dist', p));
const { Pool } = require('pg'), db = new Pool({ connectionString: url.href });
const stages = [], requests = [], receipt = { passed: false, mode: 'isolated_local_fictional_records', baseline,
  sourceBase: execFileSync('git', ['rev-parse','HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
  productionDeployed: false, actualOperatorAccepted: false, credentialsProvisioned: false,
  realFundsMoved: false, newRuntimeProvisioned: false, startedAt: new Date().toISOString(), stages, requests };
const pass = (name, detail = {}) => { stages.push({ name, ...detail }); console.log('PASS ' + name); };
let server, origin, log, provider, buyer, peer, intruder;
const enrollment = { id: randomUUID(), customer: randomUUID() };
const tokens = new Map();
const token = user => tokens.get(user.id) || load('middleware/auth').generateAccessToken({ ...user, organizationId: user.org, role: 'sales' });
async function start() {
  log = fs.openSync(path.join(out, `server-${Date.now()}.log`), 'a');
  server = fork(path.join(__dirname, 'private-pilot-server.cjs'), [], {
    env: process.env, execArgv: ['--require',path.join(root,'backend/tests/outbound-guard.cjs')], stdio: ['ignore',log,log,'ipc'] });
  origin = await new Promise((resolve,reject) => {
    const timer = setTimeout(() => reject(Error('Fixture startup timeout')), 20000);
    server.once('message', m => { clearTimeout(timer); resolve(`http://127.0.0.1:${m.port}`); });
    server.once('exit', code => { clearTimeout(timer); reject(Error('Fixture exited ' + code)); });
  });
}
async function stop() {
  if (server && server.exitCode === null) { const done = new Promise(r => server.once('exit', r)); server.kill('SIGTERM'); await done; }
  if (log) { fs.closeSync(log); log = null; }
}
async function api(user, route, body, expected = 200, method = body === undefined ? 'GET' : 'POST') {
  const response = await fetch(origin + '/api' + route, { method,
    headers: { 'Content-Type': 'application/json', ...(user ? { Authorization: 'Bearer ' + token(user) } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await response.text();
  requests.push({ method, route, status: response.status });
  assert.equal(response.status, expected, route + ': ' + text.slice(0,1500));
  return response.headers.get('Content-Type')?.includes('json') ? JSON.parse(text) : text;
}
const product = i => ({ sku: 'PILOT-' + i, name: 'Fictional authorized product ' + i,
  category: 'Fictional irrigation', listPrice: 25 + i, costPrice: 4 + i, stock: 3, active: true });
function quoteBody(products) {
  const lines = products.map(p => ({ productId: p.id, sku: p.sku, name: p.name, quantity: 2,
    unitPrice: Number(p.listPrice), costBasis: Number(p.costPrice), lineDiscountTotal: 0, lineTaxTotal: 0, lineTotal: Number(p.listPrice)*2 }));
  const total = lines.reduce((s,x) => s+x.lineTotal,0);
  return { quoteNumber: 'PILOT-' + randomUUID(), customerId: enrollment.customer, customerName: 'Fictional enrolled buyer',
    customerEmail: 'private-contact@example.invalid', status: 'approved', currency: 'USD',
    subtotal: total, discountTotal: 0, taxTotal: 0, feesTotal: 0, total, lineItems: lines,
    metadata: { private: 'DO_NOT_EXPORT_INTERNAL_PILOT' } };
}
async function newOrder() { return api(buyer, '/lightspace-native/orders', { enrollmentId: enrollment.id, requestKey: randomUUID(), brief: 'Fictional authorized catalog and original quote pilot acceptance.' }); }
async function issue(order, quote, expected=200) {
  return api(provider, `/lightspace-native/orders/${order.id}/issue`, { quoteId: quote.id, versionId: quote.currentVersionId,
    expiresAt: new Date(Date.now()+3600000).toISOString() }, expected);
}
(async () => {
  assert.equal((await db.query("SELECT count(*) FROM information_schema.tables WHERE table_schema='public'")).rows[0].count, '0');
  for (const file of ['database/schema.sql', ...fs.readdirSync(path.join(root,'backend/migrations')).filter(f=>f.endsWith('.sql')&&!f.startsWith('012_')).sort().map(f=>'backend/migrations/'+f), 'integrations/lightspace/native-payments/schema.sql'])
    await db.query(fs.readFileSync(path.join(root,file),'utf8'));
  await db.query(`CREATE SCHEMA native_fixture;CREATE TABLE native_fixture.intents(id text PRIMARY KEY,idempotency_key text UNIQUE NOT NULL,terms jsonb NOT NULL,payment jsonb NOT NULL,settlement jsonb NOT NULL,refunds jsonb NOT NULL DEFAULT '[]',payment_revision bigint NOT NULL DEFAULT 0,settlement_revision bigint NOT NULL DEFAULT 0,fault text);CREATE TABLE native_fixture.refund_requests(id uuid PRIMARY KEY,intent_id text UNIQUE NOT NULL);`);
  const password = 'FictionalIntakeOnly2026!';
  const passwordHash = await load('middleware/auth').hashPassword(password);
  for (const name of ['provider','buyer','peer','intruder']) {
    const user = { id: randomUUID(), org: name === 'peer' ? provider.org : randomUUID(), email: name+'@example.invalid' };
    if (name !== 'peer') await db.query('INSERT INTO organizations(id,name) VALUES($1,$2)', [user.org,'Fictional '+name]);
    await db.query("INSERT INTO users(id,org_id,email,name,status,password_hash) VALUES($1,$2,$3,$4,'active',$5)", [user.id,user.org,user.email,'Fictional '+name,passwordHash]);
    if(name==='provider')provider=user; if(name==='buyer')buyer=user; if(name==='peer')peer=user; if(name==='intruder')intruder=user;
  }
  await db.query('INSERT INTO customers(id,org_id,name) VALUES($1,$2,$3)',[enrollment.customer,provider.org,'Fictional enrolled buyer']);
  await db.query(`INSERT INTO native_payments.enrollments(id,seller_org_id,buyer_org_id,provider_user_id,buyer_user_id,customer_id,environment,operator_id,operator_account_id,seller_id,seller_recipient,refund_recipient,platform_recipient,offer_reference,approval_reference,active)
    VALUES($1,$2,$3,$4,$5,$6,'fixture','fixture-operator','fixture-account','fixture-seller','fixture-seller','fixture-refund',NULL,'fixture-offer','fixture-approved-mandate',false)`,
    [enrollment.id,provider.org,buyer.org,provider.id,buyer.id,enrollment.customer]);
  if (!baseline) Object.assign(process.env, { DOCUSCOUT_PRIVATE_PILOT_ENROLLMENT_ID: enrollment.id,
    DOCUSCOUT_PRIVATE_PILOT_CURRENCY:'USD', DOCUSCOUT_PRIVATE_PILOT_CATALOG_AUTHORIZATION:'fictional-catalog-permission-only' });
  await start();
  for(const user of [provider,buyer]) {
    const login = await api(null,'/auth/login',{ email:user.email, password });
    assert.ok(login.accessToken); tokens.set(user.id,login.accessToken);
  }
  pass('Existing original password login used for two separate fictional users; no public signup or external identity provider');
  if(!baseline) {
    await api(provider,'/products/bulk',{ products:[product(1)] },403);
    await api(buyer,'/lightspace-native/workspace',undefined,403);
    pass('Inactive private enrollment blocks intake and order workspace');
  }
  await db.query('UPDATE native_payments.enrollments SET active=true WHERE id=$1',[enrollment.id]);
  if(baseline) {
    const bulk=await api(provider,'/products/bulk',{ products:Array.from({length:51},(_,i)=>product(i)) },201);
    assert.equal(bulk.count,0);
    assert.equal((await db.query('SELECT count(*) FROM products')).rows[0].count,'0');
    pass('Demonstrated original bulk-import failure: partial unique-index predicate omitted; API reports 201 with zero products');
    for(let i=0;i<51;i++) await api(provider,'/products',product(i),201);
    const products=(await api(provider,'/products')).data;
    assert.equal(products.length,51);
    const quote=(await api(provider,'/quotes',quoteBody(products.slice(0,11)),201)).quote;
    await issue(await newOrder(),quote);
    pass('Demonstrated baseline gaps: 51 catalog SKUs and direct issuance of 11 quote lines accepted', { catalogSkus:51,issuedLines:11 });
    receipt.passed=true; return;
  }
  const usersBefore=(await db.query('SELECT count(*) FROM users')).rows[0].count;
  for(const route of ['/auth/signup','/auth/google','/integrations/postgres','/admin/migrate','/ai']) await api(null,route,{},403);
  assert.equal((await db.query('SELECT count(*) FROM users')).rows[0].count,usersBefore);
  await api(null,'/products',undefined,401);
  await api(null,'/quotes',undefined,401);
  for(const actor of [buyer,peer,intruder]) await api(actor,'/products/bulk',{products:[product(1)]},403);
  await api(provider,'/quotes/test',{},403);
  await api(provider,'/quotes/TEST',{},403);
  await api(provider,'/QuOtEs/TeSt/',{},403);
  await api(buyer,'/PrOdUcTs/BULK',{products:[product(1)]},403);
  await api(null,'/AuTh/SiGnUp',{},403);
  pass('Private API closes registration, external connectors and test writes; anonymous, buyer, peer and wrong tenant cannot import');
  await api(provider,'/products/bulk',{products:Array.from({length:51},(_,i)=>product(i))},400);
  await api(provider,'/products/bulk',{products:[product(1),{...product(1),sku:' pilot-1 '}]},400);
  await api(provider,'/products/bulk',{products:[product(1),{...product(2),listPrice:'invalid'}]},400);
  assert.equal((await db.query('SELECT count(*) FROM products')).rows[0].count,'0');
  pass('Oversized, duplicate-normalized and invalid-price imports fail without writing rows');
  await db.query(`CREATE FUNCTION fail_fixture_product() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN IF NEW.sku='PILOT-2' THEN RAISE EXCEPTION 'fictional rollback fault'; END IF; RETURN NEW; END$$;
    CREATE TRIGGER fixture_import_failure BEFORE INSERT ON products FOR EACH ROW EXECUTE FUNCTION fail_fixture_product();`);
  await api(provider,'/products/bulk',{products:[product(1),product(2)]},500);
  assert.equal((await db.query('SELECT count(*) FROM products')).rows[0].count,'0');
  assert.equal((await db.query('SELECT count(*) FROM product_categories')).rows[0].count,'0');
  await db.query('DROP TRIGGER fixture_import_failure ON products; DROP FUNCTION fail_fixture_product()');
  pass('A mid-import database fault rolls back products and categories atomically');
  await api(provider,'/products/bulk',{products:Array.from({length:49},(_,i)=>product(i))},201);
  const attempted = await Promise.all([49,50].map(async i => {
    const response=await fetch(origin+'/api/products',{method:'POST',headers:{Authorization:'Bearer '+token(provider),'Content-Type':'application/json'},body:JSON.stringify(product(i))});
    return {status:response.status,body:await response.text()};
  }));
  assert.deepEqual(attempted.map(r=>r.status).sort(),[201,409]);
  assert.equal((await db.query('SELECT count(*) FROM products WHERE org_id=$1',[provider.org])).rows[0].count,'50');
  await api(provider,'/products',{...product(1),sku:' pilot-1 ',name:'Updated fictional product'},201);
  await api(provider,'/products/bulk',{products:[product(100)]},409);
  await api(provider,'/products',product(101),409);
  const products=(await api(provider,'/products')).data;
  assert.equal(products.length,50);
  for(const actor of [buyer,peer,intruder]) {
    await api(actor,'/products/'+products[0].id,undefined,403);
    await api(actor,'/quotes',undefined,403);
  }
  await api(provider,'/products/'+products[0].id,{name:'Unreviewed edit'},403,'PUT');
  pass('Two concurrent final-slot imports keep exactly 50 SKUs; retry/upsert is stable and other users cannot read supplier costs');
  const body=quoteBody(products.slice(0,10));
  await api(provider,'/quotes',quoteBody(products.slice(0,11)),400);
  await api(provider,'/QuOtEs/',quoteBody(products.slice(0,11)),400);
  await api(provider,'/quotes',{...body,currency:'JPY'},400);
  await api(provider,'/quotes',{...body,customerId:randomUUID()},400);
  await api(provider,'/quotes',{...body,lineItems:[{...body.lineItems[0],productId:randomUUID()}]},400);
  const quote=(await api(provider,'/quotes',body,201)).quote;
  assert.equal(quote.lineItems.length,10);
  const saved=(await api(provider,'/quotes/'+quote.id)).quote;
  assert.equal(saved.lineItems.length,10);
  for(const actor of [buyer,peer,intruder]) await api(actor,'/quotes/'+quote.id,undefined,403);
  const oversized=await load('services/quotesService').default.createQuote({ ...quoteBody(products.slice(0,11)),orgId:provider.org,createdBy:provider.id });
  const order=await newOrder();
  const differentCurrency=await load('services/quotesService').default.createQuote({ ...body,quoteNumber:'FOREIGN-'+randomUUID(),currency:'JPY',orgId:provider.org,createdBy:provider.id });
  await api(provider,`/lightspace-native/orders/${order.id}/ISSUE`,{quoteId:differentCurrency.id,versionId:differentCurrency.currentVersionId,expiresAt:new Date(Date.now()+3600000).toISOString()},400);
  await api(provider,`/LiGhTsPaCe-NaTiVe/OrDeRs/${order.id}/CoRrEcTiOn-PrOpOsAl`,{quoteId:differentCurrency.id},400);
  await issue(order,oversized,409);
  const issued=await issue(order,quote);
  pass('Original create/read accepts ten lines and one currency; direct issuance rejects eleven lines, including mixed-case private route checks');
  const route='/lightspace-native/orders/'+order.id;
  await api(buyer,route+'/accept-scope',{scopeHash:issued.scopeHash,confirm:true});
  const terms=await api(buyer,route+'/terms',{});
  await api(buyer,route+'/accept-terms',{termsHash:terms.termsHash,confirm:true});
  await api(buyer,route+'/customer-copy',undefined,409);
  const fixture=(await db.query('SELECT * FROM native_fixture.intents WHERE id=$1',['fixture-intent:'+order.id])).rows[0];
  const now=new Date().toISOString();
  await db.query('UPDATE native_fixture.intents SET payment=payment||$2::jsonb,settlement=settlement||$3::jsonb WHERE id=$1',
    [fixture.id,{status:'confirmed',finality:'final',receivedAtomic:fixture.terms.buyerTotalAtomic,paidAt:now,transferKey:'fictional:pilot:tx:0'},
      {status:'settled',sellerReceivedAtomic:fixture.terms.sellerNetAtomic,platformReceivedAtomic:fixture.terms.platformFeeAtomic,transferKeys:['fictional:settlement:pilot'],settledAt:now}]);
  await api(buyer,route+'/reconcile',{});
  await api(provider,route+'/deliver',{confirm:true});
  for(const format of ['', '/json','/csv']) {
    const output=await api(buyer,route+'/customer-copy'+format);
    const text=typeof output==='string'?output:JSON.stringify(output);
    assert.doesNotMatch(text,/costBasis|costPrice|marginPercent|DO_NOT_EXPORT_INTERNAL_PILOT|private-contact@example\.invalid/);
    fs.writeFileSync(path.join(out,'customer-copy'+(format||'/html').replace('/','.')),text);
    await api(null,route+'/customer-copy'+format,undefined,401);
    await api(intruder,route+'/customer-copy'+format,undefined,403);
    await api(peer,route+'/customer-copy'+format,undefined,403);
  }
  pass('Imported original quote reaches customer HTML/JSON/CSV only after fixture settlement and delivery; private costs/metadata and other identities are excluded');
  await db.query('UPDATE users SET org_id=$2 WHERE id=$1',[provider.id,intruder.org]);
  await api(provider,'/products',undefined,403);
  await api(buyer,route+'/customer-copy',undefined,403);
  await db.query('UPDATE users SET org_id=$2 WHERE id=$1',[provider.id,provider.org]);
  await db.query("UPDATE users SET status='deactivated' WHERE id=$1",[buyer.id]);
  await api(buyer,route+'/customer-copy',undefined,403);
  await db.query("UPDATE users SET status='active' WHERE id=$1",[buyer.id]);
  await stop(); await start();
  await api(buyer,route+'/customer-copy');
  assert.equal((await api(provider,'/products')).data.length,50);
  assert.equal(load('nativePayments/contract').productionProvider(),undefined);
  pass('Current database membership, deactivation and restart are enforced; production provider remains closed');
  const configuration = load('services/privatePilot').privatePilotConfiguration;
  const permission = process.env.DOCUSCOUT_PRIVATE_PILOT_CATALOG_AUTHORIZATION;
  delete process.env.DOCUSCOUT_PRIVATE_PILOT_CATALOG_AUTHORIZATION;
  assert.throws(configuration);
  process.env.DOCUSCOUT_PRIVATE_PILOT_CATALOG_AUTHORIZATION=permission;
  process.env.DOCUSCOUT_PRIVATE_PILOT_ENROLLMENT_ID='invalid';
  assert.throws(configuration);
  await stop();
  delete process.env.DOCUSCOUT_PRIVATE_PILOT_ENROLLMENT_ID;
  assert.throws(configuration);
  delete process.env.DOCUSCOUT_PRIVATE_PILOT_CURRENCY;
  delete process.env.DOCUSCOUT_PRIVATE_PILOT_CATALOG_AUTHORIZATION;
  assert.equal(configuration(),null);
  await start();
  const ordinary=await api(intruder,'/products/bulk',{products:[product(201),product(202)]},201);
  assert.equal(ordinary.count,2);
  await api(buyer,'/closed/orders',{enrollmentId:enrollment.id,requestKey:randomUUID(),brief:'The production provider must remain unavailable.'},503);
  pass('Incomplete pilot configuration fails closed; unconfigured original bulk route still works and the production payment router rejects orders');
  receipt.fixture = { enrollmentId:enrollment.id,quoteId:quote.id,orderId:order.id,catalogSkus:50,quoteLines:10 };
  receipt.passed=true;
})().catch(error=>{receipt.error=error.stack;console.error(error.stack);process.exitCode=1;}).finally(async()=>{
  await stop(); await db.end(); await load('config/database').default.end();
  receipt.finishedAt=new Date().toISOString(); receipt.sourceFiles={};
  for(const file of ['backend/src/services/privatePilot.ts','backend/src/services/databaseService.ts','backend/src/routes/products.ts',
    'backend/src/index.ts','backend/src/nativePayments/service.ts','backend/src/nativePayments/platformContract.ts',
    'backend/tests/private-pilot-acceptance.cjs','backend/tests/private-pilot-server.cjs']) {
    const absolute=path.join(root,file); if(fs.existsSync(absolute)) receipt.sourceFiles[file]=createHash('sha256').update(fs.readFileSync(absolute)).digest('hex');
  }
  fs.writeFileSync(path.join(out,'acceptance.json'),JSON.stringify(receipt,null,2)+'\n');
});
