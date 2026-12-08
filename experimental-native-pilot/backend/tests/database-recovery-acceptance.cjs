const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), net = require('node:net');
const { spawn, execFileSync } = require('node:child_process');
const { randomUUID, createHash } = require('node:crypto');
const { Pool } = require('pg');
const Stripe = require('stripe'), jwt = require('jsonwebtoken');
const root = path.resolve(__dirname, '../..'), backend = path.join(root, 'backend');
const baseUrl = new URL(process.env.DOCUSCOUT_RECOVERY_FIXTURE_ADMIN_URL);
assert.equal(baseUrl.hostname, '127.0.0.1'); assert.equal(baseUrl.pathname, '/postgres');
const privateRoot = fs.realpathSync(process.env.DOCUSCOUT_RECOVERY_FIXTURE_PRIVATE_ROOT);
assert.ok(!privateRoot.startsWith(root + path.sep));
const output = path.resolve(process.env.DOCUSCOUT_ACCEPTANCE_OUTPUT); fs.mkdirSync(output, { mode: 0o700 });
const hash = b => createHash('sha256').update(b).digest('hex');
const id = randomUUID().replaceAll('-', '').slice(0,6), prefix = 'docuscout_saved_quote_fixture_checkout_recovery_' + id;
const sourceName = prefix + '_source', destinationName = prefix + '_restore', providerName = 'docuscout_recovery_provider_' + id;
const url = name => { const u = new URL(baseUrl); u.pathname = '/' + name; u.password = 'fictional-recovery-only'; return u.href; };
const admin = new Pool({ connectionString: baseUrl.href }), source = new Pool({ connectionString: url(sourceName) }),
  destination = new Pool({ connectionString: url(destinationName) }), provider = new Pool({ connectionString: url(providerName) });
const evidence = { source: execFileSync('git', ['rev-parse','HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
  workingDiffSha256: hash(execFileSync('git',['diff','HEAD'],{cwd:root})), harnessSha256:hash(fs.readFileSync(__filename)),
  qualification: 'Isolated fictional PostgreSQL and original compiled workflows. Provider database is separate and never in the application backup. No AWS, production data, real Stripe, deployment, RPO or revenue claim.',
  stages: [], runs: [], recoveryOperations: [], startedAt: new Date().toISOString() };
const stage = (name, details = {}) => { evidence.stages.push({name,...details}); console.log('PASS',name); };
const account = 'acct_original_checkout_fictional', seller = 'Fictional Original Seller LLC', secret = 'original-recovery-fictional-access-secret-32', signing = 'whsec_original_recovery_fictional';
const stripe = new Stripe('sk_test_original_checkout_fictional');
let app, appDb = sourceName, origin, port, operationNumber = 0;
function env(name) { return { PATH:process.env.PATH, HOME:privateRoot, NODE_ENV:'production', PORT:String(port),
  DOCUSCOUT_SECRET_SOURCE:'environment',POSTGRES_URL:url(name),DOCUSCOUT_FIXTURE_DATABASE_URL:url(name),
  DOCUSCOUT_RECOVERY_PROVIDER_DATABASE_URL:url(providerName),DOCUSCOUT_FIXTURE_RUNTIME_ROOT:backend,
  JWT_SECRET:secret,JWT_REFRESH_SECRET:'original-recovery-fictional-refresh-secret-32',STRIPE_SECRET_KEY:'sk_test_original_checkout_fictional',
  STRIPE_WEBHOOK_SECRET:signing,DOCUSCOUT_BILLING_CONTRACT:'original-test-v1',DOCUSCOUT_BILLING_ACCOUNT_ID:account,
  DOCUSCOUT_CHECKOUT_INTENTS:'operator-test-v1',SKIP_MIGRATIONS:'true',SKIP_DB_INIT:'true',LOG_STDOUT_ONLY:'true',LOG_LEVEL:'error',
  AWS_EC2_METADATA_DISABLED:'true',FRONTEND_URL:origin,ALLOWED_ORIGINS:origin,DOCUSCOUT_WEB_ROOT:path.join(root,'dist') }; }
function launch(kind, name, contract) {
  const record = { kind,number:evidence.runs.length+1,stdout:'',stderr:'' }; evidence.runs.push(record);
  const child = spawn(process.execPath,['--require',path.join(__dirname,'outbound-guard.cjs'),'--require',path.join(__dirname,'recovery-fixture-provider.cjs'),
    kind==='app' ? path.join(__dirname,'recovery-runtime.cjs') : path.join(backend,'dist/billingCheckoutOperator.js'),...(kind==='app'?[]:['/dev/stdin'])],
    {env:env(name),cwd:backend,stdio:['pipe','pipe','pipe']});
  child.stdout.on('data',b=>record.stdout+=b); child.stderr.on('data',b=>record.stderr+=b);
  child.once('exit',(code,signal)=>{record.exitCode=code;record.signal=signal;});
  child.stdin.end(contract?JSON.stringify(contract):undefined); return {child,record};
}
async function start(name) {
  appDb=name;const run=launch('app',name);app=run.child;
  for(let i=0;i<100;i++) { assert.equal(app.exitCode,null);
    try{if((await fetch(origin+'/ready',{headers:{'x-forwarded-proto':'https'}})).status===200)return;}catch{}
    await new Promise(r=>setTimeout(r,100)); }
  throw new Error('Runtime readiness timeout');
}
async function stop(){if(!app)return;const p=app;app=null;if(p.exitCode===null){const done=new Promise(r=>p.once('exit',r));p.kill('SIGTERM');await done;}assert.equal(p.exitCode,0);}
async function prepare(contract, expected=0){const r=launch('operator',appDb,contract);await new Promise(resolve=>r.child.once('exit',resolve));assert.equal(r.record.exitCode,expected,r.record.stderr);if(expected)return;return JSON.parse(r.record.stdout.trim().split('\n').filter(l=>l.startsWith('{')).at(-1));}
async function request(route,{method='GET',token,body}={}){const r=await fetch(origin+route,{method,headers:{'x-forwarded-proto':'https','content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,data:await r.json()};}
async function object(kind,id,body){if(body)await provider.query('INSERT INTO fixture_checkout_objects VALUES($1,$2,$3) ON CONFLICT(kind,object_id) DO UPDATE SET body=EXCLUDED.body',[kind,id,body]);return(await provider.query('SELECT body FROM fixture_checkout_objects WHERE kind=$1 AND object_id=$2',[kind,id])).rows[0]?.body;}
async function pay(c){
  const operation=(await provider.query("SELECT object_id FROM fixture_checkout_operations WHERE operation_key=$1",[`docuscout:test:${c.requestId}:checkout:v1`])).rows[0];
  const checkout=await object('checkout',operation.object_id),subId='sub_fixture_'+c.requestId,start=Math.floor(Date.now()/1000)-1,end=start+2592000;
  const list={has_more:false,data:[{price:{id:c.priceId},quantity:1,period:{start,end}}]};
  Object.assign(checkout,{status:'complete',payment_status:'paid',subscription:subId,url:null});await object('checkout',checkout.id,checkout);
  await object('subscription',subId,{id:subId,object:'subscription',customer:checkout.customer,metadata:checkout.metadata,livemode:false,status:'active',start_date:start,current_period_start:start,current_period_end:end,cancel_at:null,cancel_at_period_end:false,items:list,
    latest_invoice:{object:'invoice',id:'in_fixture_'+c.requestId,customer:checkout.customer,subscription:subId,livemode:false,currency:'usd',total:9900,amount_paid:9900,amount_remaining:0,status:'paid',paid:true,lines:list}});
  return {id:'evt_fixture_'+randomUUID(),object:'event',type:'checkout.session.completed',api_version:'2023-10-16',livemode:false,created:1700000000,data:{object:checkout}};
}
async function post(event){const body=JSON.stringify(event),signature=stripe.webhooks.generateTestHeaderString({payload:body,secret:signing});const r=await fetch(origin+'/api/billing/webhook',{method:'POST',headers:{'x-forwarded-proto':'https','content-type':'application/json','stripe-signature':signature},body});return {status:r.status,data:await r.json()};}
async function makeContract(token,label){const p=jwt.decode(token),plan=randomUUID(),requestId=randomUUID();
  await source.query("INSERT INTO plans(id,name,billing_interval,price_cents,seat_limit) VALUES($1,$2,'monthly',9900,2)",[plan,'Fictional '+label]);
  const c={version:'operator-test-v1',requestId,operatorApprovalReference:'fictional-recovery',sellerLegalName:seller,merchantIdentityEvidenceReference:'fictional-canonical',accountId:account,livemode:false,apiVersion:'2023-10-16',organizationId:p.organizationId,payerUserId:p.id,planId:plan,planKey:'professional',productId:'prod_fixture_'+requestId,priceId:'price_fixture_'+requestId,currency:'usd',amountCents:9900,billingInterval:'monthly',seatsPurchased:2,applicationOrigin:origin,recoveryWindowSeconds:3600,publicCheckoutApproved:false,portalApproved:false,liveApproved:false,paidFeaturePolicyApproved:false,commercialPolicyReference:null};
  await object('price',c.priceId,{id:c.priceId,livemode:false,active:true,type:'recurring',currency:'usd',unit_amount:9900,product:{id:c.productId,active:true,livemode:false},recurring:{interval:'month',interval_count:1,usage_type:'licensed'}});return c;
}
async function identity(name){const p=new Pool({connectionString:url(name)});try{const x=(await p.query("SELECT inet_server_addr()::text AS address,inet_server_port() AS port,current_setting('server_version_num')::int AS version")).rows[0];return {identifier:'fictional-'+name,databaseName:name,serverAddress:x.address,serverPort:x.port,serverVersionNum:x.version};}finally{await p.end();}}
const pin=file=>({path:file,sha256:hash(fs.readFileSync(file))});
async function recover(operation,name,extras={},expected){
  const dir=path.join(privateRoot,'operation-'+id+'-'+(++operationNumber)),config={version:'original-pg-recovery-v1',identity:await identity(name),outputDirectory:dir,...extras};
  const configFile=path.join(privateRoot,'config-'+id+'-'+operationNumber+'.json');fs.writeFileSync(configFile,JSON.stringify(config),{mode:0o600,flag:'wx'});
  const p=spawn(process.execPath,[path.join(backend,'recovery/database-recovery.cjs'),operation,configFile],{env:{PATH:process.env.PATH,HOME:privateRoot,DOCUSCOUT_RECOVERY_DATABASE_URL:url(name)},stdio:['ignore','pipe','pipe']});let stdout='',stderr='';p.stdout.on('data',b=>stdout+=b);p.stderr.on('data',b=>stderr+=b);await new Promise(r=>p.once('exit',r));
  const failure=fs.existsSync(path.join(dir,'failure.json'))?JSON.parse(fs.readFileSync(path.join(dir,'failure.json'))):null;
  evidence.recoveryOperations.push({operation,number:operationNumber,exitCode:p.exitCode,failure});
  if(expected){assert.equal(p.exitCode,1,stdout);assert.equal(failure?.code,expected,stderr);}else assert.equal(p.exitCode,0,stderr+' '+JSON.stringify(failure));return dir;
}
async function counts(pool){return (await pool.query(`SELECT (SELECT count(*)::int FROM quotes) AS quotes,(SELECT count(*)::int FROM quote_versions) AS versions,
 (SELECT count(*)::int FROM quote_line_items) AS items,(SELECT count(*)::int FROM subscriptions) AS subscriptions,
 (SELECT count(*)::int FROM billing_checkout_intents) AS intents,(SELECT count(*)::int FROM billing_bindings) AS bindings,
 (SELECT count(*)::int FROM billing_fulfillment_events) AS receipts`)).rows[0];}
async function providerCounts(){return (await provider.query('SELECT kind,count(*)::int AS objects FROM fixture_checkout_operations GROUP BY kind ORDER BY kind')).rows;}
async function providerFingerprint(){const fingerprints=[];for(const table of ['fixture_checkout_objects','fixture_checkout_operations','fixture_checkout_faults','fixture_checkout_reads']){
  const rows=(await provider.query('SELECT to_jsonb(t)::text AS value FROM '+table+' t ORDER BY to_jsonb(t)::text COLLATE "C"')).rows;fingerprints.push({table,count:rows.length,sha256:hash(JSON.stringify(rows))});}return fingerprints;}
let baseline, backup;
(async()=>{
  for(const name of [sourceName,destinationName,providerName])await admin.query('CREATE DATABASE "'+name+'" TEMPLATE template0');
  const sql=['database/schema.sql',...fs.readdirSync(path.join(backend,'migrations')).filter(f=>f.endsWith('.sql')&&f!=='012_add_product_description.sql').sort().map(f=>'backend/migrations/'+f),'database/proposals/001_billing_fulfillment_test_contract.sql','database/proposals/002_checkout_intents_test_contract.sql'];
  for(const f of sql)await source.query(fs.readFileSync(path.join(root,f),'utf8'));
  await provider.query(`CREATE TABLE fixture_checkout_objects(kind text,object_id text,body jsonb,PRIMARY KEY(kind,object_id));CREATE TABLE fixture_checkout_operations(operation_key text PRIMARY KEY,kind text,request_sha256 text,request_body jsonb,object_id text,attempts integer);CREATE TABLE fixture_checkout_faults(operation_key text PRIMARY KEY,remaining integer);CREATE TABLE fixture_checkout_reads(kind text,object_id text)`);
  await object('account','current',{id:account,company:{name:seller}});
  const server=net.createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));port=server.address().port;await new Promise(r=>server.close(r));origin=`http://127.0.0.1:${port}`;
  await start(sourceName);const users=[];
  for(const name of ['owner','other']){const r=await request('/api/auth/signup',{method:'POST',body:{email:name+'-'+id+'@example.invalid',password:'Fictional-only-2893!',firstName:name,lastName:'Fixture',organizationName:'Fictional recovery '+name}});assert.equal(r.status,201);users.push(r.data.accessToken);}
  const product=(await request('/api/products',{method:'POST',token:users[0],body:{sku:'RECOVERY-001',name:'Fictional recovery product',listPrice:125,costPrice:20,stock:30,active:true}})).data.data;
  const quotes=[];
  for(const quantity of [2,3]){const r=await request('/api/quotes',{method:'POST',token:users[0],body:{quoteNumber:'RECOVERY-'+id+'-'+quantity,customerId:randomUUID(),customerName:'Fictional recovery buyer',customerEmail:'buyer@example.invalid',subtotal:quantity*125,total:quantity*125,discountTotal:0,taxTotal:0,feesTotal:0,currency:'USD',status:'draft',lineItems:[{productId:product.id,name:product.name,sku:product.sku,quantity,unitPrice:125,costBasis:20,lineDiscountTotal:0,lineTaxTotal:0,lineTotal:quantity*125}]}});assert.equal(r.status,201);quotes.push(r.data.quote.id);}
  assert.equal((await request('/api/quotes/'+quotes[0]+'/status',{method:'PUT',token:users[0],body:{status:'approved'}})).status,200);
  assert.equal((await request('/api/products/'+product.id,{method:'PUT',token:users[0],body:{costPrice:95}})).status,200);
  const paid=await makeContract(users[0],'paid'),uncertain=await makeContract(users[1],'uncertain');
  await prepare(paid);const paidEvent=await pay(paid);assert.equal((await post(paidEvent)).status,200);
  await provider.query('INSERT INTO fixture_checkout_faults VALUES($1,1)',[`docuscout:test:${uncertain.requestId}:checkout:v1`]);await prepare(uncertain,1);
  assert.equal((await source.query('SELECT checkout_id FROM billing_checkout_intents WHERE id=$1',[uncertain.requestId])).rows[0].checkout_id,null);
  await stop();
  // Dedicated sequence probe is explicitly fictional and unclassified, not a claimed original schema object.
  await source.query('CREATE SEQUENCE recovery_fixture_sequence START 100 INCREMENT 5; SELECT nextval(\'recovery_fixture_sequence\'); SELECT nextval(\'recovery_fixture_sequence\')');
  baseline=await counts(source);assert.deepEqual(baseline,{quotes:2,versions:2,items:2,subscriptions:1,intents:2,bindings:1,receipts:1});
  const pc=await providerCounts(),providerBefore=await providerFingerprint();assert.deepEqual(pc,[{kind:'checkout',objects:2},{kind:'customer',objects:2}]);stage('accepted-original-quote-and-billing-workflows-populate-source',baseline);
  const inventory=await recover('inventory',sourceName);const ip=pin(path.join(inventory,'inventory.json'));const before=JSON.parse(fs.readFileSync(ip.path));
  assert.ok(before.data.tables.some(t=>t.name==='quotes'&&t.group==='original'));assert.ok(before.data.tables.some(t=>t.name==='billing_checkout_intents'&&t.group==='proposed-test-billing'));
  assert.ok(!before.data.tables.some(t=>t.name.startsWith('fixture_checkout')));stage('read-only-inventory-classifies-original-and-proposed-tables');
  backup=await recover('backup',sourceName,{reviewedInventory:ip,sourceQuiesced:true});const mp=pin(path.join(backup,'backup-manifest.json'));const manifest=JSON.parse(fs.readFileSync(mp.path));
  stage('native-consistent-snapshot-backup-and-full-archive-decode',{format:manifest.format,archiveSha256:manifest.archive.sha256});
  const restoreExtras={backupManifest:mp,expectedSourceIdentifier:before.identity.identifier,isolatedDestination:true,trustedSourceReviewed:true};
  const corrupt=path.join(privateRoot,'corrupt-'+id);fs.mkdirSync(corrupt,{mode:0o700});for(const f of ['database.dump','inventory.json','backup-manifest.json'])fs.copyFileSync(path.join(backup,f),path.join(corrupt,f));fs.truncateSync(path.join(corrupt,'database.dump'),manifest.archive.bytes-64);
  await recover('restore',destinationName,{...restoreExtras,backupManifest:pin(path.join(corrupt,'backup-manifest.json'))},'ARCHIVE_HASH_OR_SIZE_MISMATCH');stage('truncated-archive-rejected-before-destination-write');
  const damaged=path.join(privateRoot,'damaged-'+id);fs.mkdirSync(damaged,{mode:0o700});for(const f of ['database.dump','inventory.json','backup-manifest.json'])fs.copyFileSync(path.join(backup,f),path.join(damaged,f));const changed=fs.readFileSync(path.join(damaged,'database.dump'));changed[Math.floor(changed.length/2)]^=1;fs.writeFileSync(path.join(damaged,'database.dump'),changed,{mode:0o600});
  await recover('restore',destinationName,{...restoreExtras,backupManifest:pin(path.join(damaged,'backup-manifest.json'))},'ARCHIVE_HASH_OR_SIZE_MISMATCH');stage('same-size-corrupt-archive-rejected-before-destination-write');
  await recover('restore',destinationName,{...restoreExtras,expectedSourceIdentifier:'wrong-source'},'BACKUP_SOURCE_OR_FORMAT_MISMATCH');stage('wrong-source-identifier-rejected');
  await recover('restore',destinationName,{...restoreExtras,identity:{...await identity(destinationName),databaseName:sourceName}},'URL_DATABASE_MISMATCH');stage('wrong-destination-rejected');
  await recover('inventory',sourceName,{identity:{...await identity(sourceName),serverVersionNum:before.identity.server_version_num+1}},'DATABASE_IDENTITY_OR_VERSION_MISMATCH');stage('unreviewed-server-version-rejected');
  // Source is never edited to manufacture drift. An independent diagnostic database proves detection.
  const drift='docuscout_recovery_drift_'+id;await admin.query('CREATE DATABASE "'+drift+'" TEMPLATE template0');const dp=new Pool({connectionString:url(drift)});await dp.query("CREATE TABLE drift_probe(id integer,state varchar(10) CHECK(state IN ('open','done')))");const di=await recover('inventory',drift);await dp.query('ALTER TABLE drift_probe ADD COLUMN changed text');await recover('backup',drift,{reviewedInventory:pin(path.join(di,'inventory.json')),sourceQuiesced:true},'REVIEWED_SCHEMA_OR_IDENTITY_CHANGED');stage('schema-difference-detected-before-backup');
  const ci=await recover('inventory',drift);await dp.query("ALTER TABLE drift_probe DROP CONSTRAINT drift_probe_state_check; ALTER TABLE drift_probe ADD CONSTRAINT drift_probe_state_check CHECK(state IN ('open','hold'))");await recover('backup',drift,{reviewedInventory:pin(path.join(ci,'inventory.json')),sourceQuiesced:true},'REVIEWED_SCHEMA_OR_IDENTITY_CHANGED');await dp.end();stage('changed-check-constraint-values-are-not-normalized-away');
  const occupied='docuscout_restore_occupied_'+id;await admin.query('CREATE DATABASE "'+occupied+'" TEMPLATE template0');const op=new Pool({connectionString:url(occupied)});await op.query('CREATE TABLE keep_me(value integer); INSERT INTO keep_me VALUES(7)');await op.end();await recover('restore',occupied,restoreExtras,'DESTINATION_NOT_EMPTY');const op2=new Pool({connectionString:url(occupied)});assert.deepEqual((await op2.query('SELECT * FROM keep_me')).rows,[{value:7}]);await op2.end();stage('nonempty-destination-refused-and-preserved');
  const restored=await recover('restore',destinationName,restoreExtras);const restoredInventory=JSON.parse(fs.readFileSync(path.join(restored,'inventory.json')));
  assert.deepEqual(restoredInventory.data,before.data);assert.deepEqual(await providerCounts(),pc);assert.deepEqual(await providerFingerprint(),providerBefore);assert.deepEqual(await counts(destination),baseline);stage('fresh-restore-matches-all-content-relationships-and-sequences',{separateProviderUnchanged:true});
  const { normalizeCheck }=require('../recovery/database-recovery.cjs');
  const query="SELECT r.relname,c.conname,pg_get_constraintdef(c.oid) AS definition FROM pg_constraint c JOIN pg_class r ON r.oid=c.conrelid JOIN pg_namespace n ON n.oid=r.relnamespace WHERE n.nspname='public' AND c.contype='c' ORDER BY r.relname,c.conname";
  const originals=(await source.query(query)).rows,restoredChecks=(await destination.query(query)).rows;let predicates=0,valuesChecked=0;
  for(const c of originals){if(normalizeCheck(c.definition)===c.definition)continue;const d=restoredChecks.find(d=>d.relname===c.relname&&d.conname===c.conname);assert.ok(d);const column=c.definition.match(/^CHECK \(\(\(([a-z_][a-z0-9_]*)\)::text/)[1];
    const values=[null,'','__invalid_recovery__',"a'b",'a,b','δ',...[...c.definition.matchAll(/'((?:[^']|'')*)'::character varying/g)].map(v=>v[1].replaceAll("''","'"))];
    for(const value of values){const evaluate=(pool,def)=>pool.query('SELECT ('+def.slice(6)+') AS result FROM (SELECT $1::varchar AS "'+column+'") x',[value]);assert.deepEqual((await evaluate(source,c.definition)).rows,(await evaluate(destination,d.definition)).rows);valuesChecked++;}predicates++;}
  assert.equal(predicates,33);stage('native-check-reparse-equivalence-verified-with-null-valid-and-invalid-values',{predicates,valuesChecked});
  await start(destinationName);
  for(const quoteId of quotes){const r=await request('/api/quotes/'+quoteId,{token:users[0]});assert.equal(r.status,200);assert.equal(r.data.quote.lineItems[0].costBasis,20);assert.equal((await request('/api/quotes/'+quoteId,{token:users[1]})).status,404);}
  assert.equal((await request('/api/quotes/'+quotes[0],{token:users[0]})).data.quote.status,'approved');
  assert.equal((await destination.query('SELECT count(*)::int AS n FROM schema_migrations')).rows[0].n,0);stage('original-quote-cost-history-approval-and-tenant-access-survive');
  const duplicate=await post(paidEvent);assert.equal(duplicate.data.outcome,'duplicate');assert.deepEqual(await counts(destination),baseline);stage('consumed-event-cannot-grant-twice-after-restore');
  const resume=await prepare(uncertain);assert.equal(resume.state,'awaiting_payment');assert.deepEqual(await providerCounts(),pc);const attempt=(await provider.query('SELECT attempts FROM fixture_checkout_operations WHERE operation_key=$1',[`docuscout:test:${uncertain.requestId}:checkout:v1`])).rows[0];assert.equal(attempt.attempts,2);stage('uncertain-provider-create-resumes-without-duplicate-object');
  const recoveredEvent=await pay(uncertain);assert.equal((await post(recoveredEvent)).status,200);assert.equal((await counts(destination)).subscriptions,2);
  await stop();await start(destinationName);assert.equal((await post(paidEvent)).data.outcome,'duplicate');assert.equal((await post(recoveredEvent)).data.outcome,'duplicate');assert.equal((await counts(destination)).receipts,2);await stop();stage('binding-receipt-and-recovered-intent-survive-app-restart');
  assert.equal((await destination.query("SELECT nextval('recovery_fixture_sequence')::text AS n")).rows[0].n,'110');stage('restored-sequence-supports-next-value-without-collision');
  // A verification mismatch after native restore preserves the populated target.
  const partial='docuscout_restore_partial_'+id;await admin.query('CREATE DATABASE "'+partial+'" TEMPLATE template0');const bad=path.join(privateRoot,'mismatch-'+id);fs.mkdirSync(bad,{mode:0o700});for(const f of ['database.dump','inventory.json'])fs.copyFileSync(path.join(backup,f),path.join(bad,f));
  const badInventory=JSON.parse(fs.readFileSync(path.join(bad,'inventory.json')));badInventory.data.tables[0].count++;fs.writeFileSync(path.join(bad,'inventory.json'),JSON.stringify(badInventory),{mode:0o600});const badManifest={...manifest,inventory:{...manifest.inventory,sha256:hash(fs.readFileSync(path.join(bad,'inventory.json')))}};fs.writeFileSync(path.join(bad,'backup-manifest.json'),JSON.stringify(badManifest),{mode:0o600});
  await recover('restore',partial,{...restoreExtras,backupManifest:pin(path.join(bad,'backup-manifest.json'))},'RESTORE_CONTENT_OR_SCHEMA_MISMATCH');const pp=new Pool({connectionString:url(partial)});assert.deepEqual(await counts(pp),baseline);await pp.end();stage('failed-post-restore-verification-preserves-partial-target-and-evidence');
  const final=await recover('inventory',sourceName);const finalInventory=JSON.parse(fs.readFileSync(path.join(final,'inventory.json')));assert.deepEqual(finalInventory.data,before.data);assert.deepEqual(finalInventory.structure,before.structure);stage('source-schema-content-and-sequences-unchanged');
  evidence.sourceVersion=before.identity.version;evidence.destinationVersion=restoredInventory.identity.version;evidence.tableCount=before.data.tables.length;evidence.relationshipCount=before.data.relationships.length;evidence.sequenceCount=before.data.sequences.length;evidence.originalSql=before.data.originalSql;evidence.sourceContentSha256=hash(JSON.stringify(before.data));evidence.restoredContentSha256=hash(JSON.stringify(restoredInventory.data));evidence.archiveSha256=manifest.archive.sha256;evidence.providerBeforeRestore=providerBefore;evidence.providerObjects=await providerCounts();evidence.result='passed';
  for(const [label,file] of [['source-inventory',ip.path],['backup-manifest',mp.path],['restored-inventory',path.join(restored,'inventory.json')],['source-schema-fingerprint',path.join(inventory,'schema-fingerprint.json')],['restored-schema-fingerprint',path.join(restored,'schema-fingerprint.json')]])fs.copyFileSync(file,path.join(output,label+'.json'));
})().catch(error=>{evidence.result='failed';evidence.error={message:error.message,stack:error.stack};console.error(error);process.exitCode=1;})
.finally(async()=>{try{await stop();}catch(e){evidence.cleanupError=e.message;process.exitCode=1;}await Promise.all([admin.end(),source.end(),destination.end(),provider.end()]);
  for(const r of evidence.runs){const logs=r.stdout+r.stderr;r.guardReady=logs.includes('FIXTURE_OUTBOUND_GUARD_READY');r.separateProviderReady=logs.includes('RECOVERY_PROVIDER_SEPARATE_DATABASE_READY');r.canaryBlocks=(logs.match(/FIXTURE_OUTBOUND_BLOCKED/g)||[]).length;
    // Logs stay in the private fixture directory; reports retain hashes only.
    const file=path.join(privateRoot,'runtime-'+id+'-'+r.number+'.log');fs.writeFileSync(file,logs,{mode:0o600,flag:'wx'});r.logSha256=hash(logs);delete r.stdout;delete r.stderr;}
  evidence.finishedAt=new Date().toISOString();fs.writeFileSync(path.join(output,'acceptance.json'),JSON.stringify(evidence,null,2)+'\n');console.log('Evidence:',output);});
