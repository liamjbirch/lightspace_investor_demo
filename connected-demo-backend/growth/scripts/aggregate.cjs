// Private CLI only. Emits aggregate counts, never contact fields or visit IDs.
const fs=require('node:fs'),path=require('node:path');
const {Pool}=require(path.resolve(__dirname,'../../backend/node_modules/pg'));
async function aggregate(db,start,end){
 const rows=(await db.query(`SELECT population,source,medium,campaign,
 count(*) FILTER(WHERE v.created_at >= $1 AND v.created_at < $2)::int AS visits,
 count(*) FILTER(WHERE i.created_at >= $1 AND i.created_at < $2)::int AS interest_requests,
 count(*) FILTER(WHERE qualified_at >= $1 AND qualified_at < $2)::int AS qualified_visitors,
 count(*) FILTER(WHERE activated_at >= $1 AND activated_at < $2)::int AS activations,
 count(*) FILTER(WHERE i.created_at >= $1 AND i.created_at < $2 AND i.qualified AND v.activated_at IS NOT NULL)::int AS qualified_leads
 FROM docuscout_growth.visits v LEFT JOIN docuscout_growth.interests i ON i.visit_id=v.id
 GROUP BY population,source,medium,campaign ORDER BY population,source,medium,campaign`,[start,end])).rows;
 return {schema_version:1,product:'docuscout',observed_at:new Date().toISOString(),period:{start,end},revision:process.env.DEMO_SOURCE_REVISION||'local',rows};
}
module.exports={aggregate};
if(require.main===module)(async()=>{
 const end=process.argv[3]||new Date().toISOString(),start=process.argv[2]||'2026-11-18T00:00:00.000Z';
 if(!Number.isFinite(Date.parse(start))||!Number.isFinite(Date.parse(end))||Date.parse(start)>=Date.parse(end)||Date.parse(end)>Date.now()+1000)throw new Error('Invalid export window');
 let config;if(process.env.DOCUSCOUT_GROWTH_TEST_DB){config={connectionString:process.env.DOCUSCOUT_GROWTH_TEST_DB};}else{const s=JSON.parse(fs.readFileSync('/data/runtime-secrets.json'));config={host:'127.0.0.1',port:5432,user:'lightspace_demo',password:s.app,database:'docuscout_lightspace_hosted'};}
 const db=new Pool({...config,max:1});try{process.stdout.write(JSON.stringify(await aggregate(db,new Date(start).toISOString(),new Date(end).toISOString()))+'\n');}finally{await db.end();}
})().catch(()=>{console.error('Growth aggregate unavailable; no export written.');process.exitCode=1;});
