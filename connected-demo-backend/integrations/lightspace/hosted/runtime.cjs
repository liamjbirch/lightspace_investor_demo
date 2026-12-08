// Single-machine fictional demo supervisor. Original customer data is never imported.
const fs=require('node:fs');
const path=require('node:path');
const {randomBytes}=require('node:crypto');
const {spawn,execFileSync}=require('node:child_process');
const {Pool}=require('/app/backend/node_modules/pg');
const data='/data', pgdata='/data/pg', marker='/data/.lightspace-demo-volume-v1', secretFile='/data/runtime-secrets.json';
const children=[];let stopping=false;
function child(command,args,options={}) {
  const p=spawn(command,args,{stdio:'inherit',...options});children.push(p);
  p.on('exit',(code,signal)=>{if(!stopping){console.error('Demo subprocess stopped',command,code,signal);shutdown(1);}});return p;
}
async function shutdown(code=0){
  if(stopping)return;stopping=true;
  for(const p of [...children].reverse())if(p.exitCode===null){
    p.kill(p.spawnfile==='postgres'?'SIGINT':'SIGTERM');
    await Promise.race([new Promise(resolve=>p.once('exit',resolve)),new Promise(resolve=>setTimeout(resolve,12000))]);
  }
  process.exit(code);
}
for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>shutdown());
async function main(){
  if(!fs.existsSync(data))throw new Error('Dedicated persistent volume is required');
  if(fs.existsSync(path.join(pgdata,'PG_VERSION'))&&!fs.existsSync(marker))throw new Error('Unrecognized database volume; refusing to continue');
  if(!fs.existsSync(secretFile)){
    if(fs.existsSync(marker))throw new Error('Demo runtime credentials missing');
    fs.writeFileSync(secretFile,JSON.stringify({admin:randomBytes(32).toString('hex'),app:randomBytes(32).toString('hex'),rateSalt:randomBytes(32).toString('hex')}),{mode:0o600});
  }
  const secrets=JSON.parse(fs.readFileSync(secretFile));
  if(!['admin','app','rateSalt'].every(k=>/^[a-f0-9]{64}$/.test(secrets[k])))throw new Error('Invalid demo runtime credential file');
  fs.mkdirSync(pgdata,{recursive:true,mode:0o700});fs.chownSync(pgdata,999,999);
  if(!fs.existsSync(path.join(pgdata,'PG_VERSION'))){
    const password='/tmp/lightspace-pg-init';fs.writeFileSync(password,secrets.admin,{mode:0o600});fs.chownSync(password,999,999);
    try{execFileSync('gosu',['postgres','initdb','-D',pgdata,'--username=postgres',`--pwfile=${password}`,'--auth-host=scram-sha-256','--auth-local=scram-sha-256','--encoding=UTF8','--locale=C'],{stdio:'inherit'});}finally{fs.unlinkSync(password);}
    fs.writeFileSync(marker,'fictional-lightspace-hosted-v1\n',{mode:0o600});
  }
  child('postgres',['-D',pgdata,'-c','listen_addresses=127.0.0.1','-c','unix_socket_directories=/tmp','-c','shared_buffers=32MB','-c','max_connections=20','-c','work_mem=2MB','-c','maintenance_work_mem=32MB','-c','max_wal_size=128MB','-c','min_wal_size=32MB'],{uid:999,gid:999});
  const admin=new Pool({host:'127.0.0.1',user:'postgres',password:secrets.admin,database:'postgres',max:1,connectionTimeoutMillis:1000});
  for(let i=0;i<80;i++){try{await admin.query('SELECT 1');break;}catch(error){if(i===79)throw error;await new Promise(resolve=>setTimeout(resolve,250));}}
  if(!(await admin.query("SELECT 1 FROM pg_roles WHERE rolname='lightspace_demo'")).rowCount)await admin.query(`CREATE ROLE lightspace_demo LOGIN PASSWORD '${secrets.app}'`);
  if(!(await admin.query("SELECT 1 FROM pg_database WHERE datname='docuscout_lightspace_hosted'")).rowCount)await admin.query('CREATE DATABASE docuscout_lightspace_hosted OWNER lightspace_demo');
  await admin.end();
  const url=`postgresql://lightspace_demo:${secrets.app}@127.0.0.1:5432/docuscout_lightspace_hosted`;
  const db=new Pool({connectionString:url,max:1});
  const count=Number((await db.query("SELECT count(*) FROM information_schema.tables WHERE table_schema='public'")).rows[0].count);
  if(count===0){
    const client=await db.connect();
    try{
      await client.query('BEGIN');
      const files=['/app/database/schema.sql',...fs.readdirSync('/app/backend/migrations').filter(f=>f.endsWith('.sql')&&f!=='012_add_product_description.sql').sort().map(f=>`/app/backend/migrations/${f}`),'/app/hosted/demo-schema.sql','/app/hosted/schema.sql'];
      for(const file of files)await client.query(fs.readFileSync(file,'utf8'));
      await client.query('COMMIT');
    }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
  }
  if((await db.query('SELECT version FROM lightspace_demo.hosted_marker')).rows[0]?.version!==1)throw new Error('Hosted fixture marker missing');
  await db.query(fs.readFileSync('/app/growth/schema.sql','utf8'));
  await db.end();
  const env={PATH:process.env.PATH,HOME:'/tmp',NODE_ENV:'production',PORT:'8080',POSTGRES_URL:url,
    DOCUSCOUT_DATABASE_MODE:'demo-loopback',DOCUSCOUT_LIGHTSPACE_DEMO:'hosted-fictional-only',
    DEMO_ORIGIN:process.env.DEMO_ORIGIN,DEMO_RATE_SALT:secrets.rateSalt,DEMO_SOURCE_REVISION:process.env.DEMO_SOURCE_REVISION||'development',
    LIGHTSPACE_WEB_ROOT:'/app/web',DOCUSCOUT_GROWTH_ROOT:'/app/growth/public',LOG_STDOUT_ONLY:'true',LOG_LEVEL:'error',AWS_EC2_METADATA_DISABLED:'true',
    DB_POOL_MAX:'8',DB_POOL_IDLE_MS:'1000',DB_POOL_CONNECT_MS:'3000',DB_STATEMENT_TIMEOUT_MS:'5000'};
  if(process.env.FLY_APP_NAME)env.FLY_APP_NAME=process.env.FLY_APP_NAME;
  if(process.env.DEMO_ALLOW_HTTP_LOOPBACK==='true')env.DEMO_ALLOW_HTTP_LOOPBACK='true';
  child('node',['--require','/app/hosted/outbound-guard.cjs','/app/backend/dist/demo/lightspaceHostedServer.js'],{uid:1000,gid:1000,cwd:'/app/backend',env});
}
main().catch(error=>{console.error('Demo startup failed',error.message);shutdown(1);});
