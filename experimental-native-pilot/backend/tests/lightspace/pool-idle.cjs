// Regression: the original lazy pool proxy must preserve pg's receiver during idle cleanup.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const s=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../../integrations/lightspace/runtime.local/state.json')));
process.env.POSTGRES_URL=`postgresql://postgres:${s.password}@127.0.0.1:55438/${s.databaseName}`;
process.env.DB_POOL_MAX='1';process.env.DB_POOL_IDLE_MS='50';process.env.DB_POOL_CONNECT_MS='300';
process.env.LOG_STDOUT_ONLY='true';process.env.LOG_LEVEL='error';
const {default:proxy,getPool}=require('../../dist/config/database');
(async()=>{
  for(let i=0;i<3;i++) {
    assert.equal((await proxy.query('SELECT 1 AS value')).rows[0].value,1);
    await new Promise(resolve=>setTimeout(resolve,150));
    assert.equal(getPool().totalCount,0,'An idle closed client must leave the real pool');
  }
  console.log('PASS original lazy pool reacquires after idle cleanup across three cycles');
})().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(()=>getPool().end());
