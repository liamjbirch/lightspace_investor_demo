#!/usr/bin/env node
// Runs on the owner Mac. Only this product's aggregate leaves its runtime.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const metricNames=['qualified_visitors','activations','qualified_leads','checkout_starts','paid_orders','active_subscriptions','mrr_usd','gross_cash_usd','refunds_usd','repeat_customers','delivery_cost_usd','founder_minutes'];
function buildExport(raw,{fixture=false,evidence}={}){
 if(raw.product!=='docuscout'||raw.schema_version!==1||!Array.isArray(raw.rows)||!Number.isFinite(Date.parse(raw.period?.start))||!Number.isFinite(Date.parse(raw.period?.end))||Date.parse(raw.period.start)>=Date.parse(raw.period.end))throw new Error('Invalid aggregate');
 const sum={qualified_visitors:0,activations:0,qualified_leads:0};
 for(const row of raw.rows){if(!['unknown','customer','operator','fixture'].includes(row.population))throw new Error('Invalid population');for(const key of Object.keys(sum)){if(!Number.isSafeInteger(row[key])||row[key]<0)throw new Error('Invalid count');if(row.population==='customer')sum[key]+=row[key];}}
 const metrics={};for(const key of metricNames)metrics[key]=key in sum?{value:sum[key],coverage:'partial',evidence,population:fixture?'fixture':'customer'}:{value:null,coverage:'unavailable',evidence:'No accepted live commercial source or measured cost record is connected.',population:'unknown'};
 return {schema_version:1,product:'docuscout',observed_at:raw.observed_at,period:raw.period,release:{url:'https://lightspace-docuscout-demo.fly.dev/docuscout/',revision:raw.revision,status:fixture?'fixture':'live',evidence:path.resolve(__dirname,'../SHARE-PREVIEW-RELEASE.md')},metrics,
 channels:[{id:'lightspace',name:'LightSpace original-product entry',entry_url:'https://lightspace-docuscout-demo.fly.dev/docuscout/?utm_source=lightspace&utm_medium=marketplace&utm_campaign=dealer-workflow',status:'live',evidence},{id:'dealer-guide',name:'Dealer quoting workflow guide',entry_url:'https://lightspace-docuscout-demo.fly.dev/docuscout/dealer-quoting-guide.html',status:'live',evidence}],
 experiments:[{id:'original-workflow-to-interest',hypothesis:'Dealers with repeat quoting work use original output proof and a savings estimate to request a bounded pilot review.',primary_metric:'qualified_leads',target:3,review_at:'2026-11-25T18:30:00Z',status:fixture?'fixture':'running',stop_rule:'Review after 20 qualified uses or seven days. Stop contact on decline. Operator and fixture usage is excluded. No automatic follow-up.',spend_cap_usd:0}],
 recurring_offer:{status:'hypothesis',name:'DocuScout dealer workspace',price_usd:99,interval:'month',deliverable:'Proposed three named users, one catalog, 200 new saved quotes per month, quote history, internal approval and customer copies.',validation_gate:'Buyer-confirmed repeat value, production data/media and recovery custody, provider acceptance, verified seat/quota enforcement, onboarding, cancellation/export controls, approved final terms and live payment acceptance.'},
 next_action:'Review new opt-in requests privately, confirm quoting volume and time with a genuine dealer, and measure one five-line original-app comparison before proposing a paid launch.',
 limitations:['Customer population is self-attested business use with at least 10 quotes weekly, not identity-verified demand. Coverage is partial and limited to this tool.','Activation requires a calculated qualified workflow plus both original saved-record and customer-copy interactions. Interest remains unverified until owner review.','Operator and fixture populations are excluded from prospect metrics; unknown visits are excluded. Contact data stays in the product database.','No live checkout, paid order, subscription, MRR or cash source is connected. Financial values are unavailable, not assumed zero.','Raw visits and interest records expire after 30 days; exports cover retained records only. A withdrawn request no longer counts as a lead.','Original production data, media, custody and connected providers remain unresolved. No restoration or service charge is claimed.']};
}
module.exports={buildExport};
if(require.main===module)(async()=>{
 const args=process.argv.slice(2),value=(key,def)=>args.includes(key)?args[args.indexOf(key)+1]:def;
 const root=path.resolve(__dirname,'../..'),end=new Date().toISOString(),start=value('--start','2026-11-18T00:00:00.000Z');
 if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(start))throw new Error('Use an ISO UTC start');
 const fixture=value('--fixture',null),destination=value('--output',fixture?path.join(root,'growth-evidence.local/fixture-export.json'):'/Users/jamesdykstra/Documents/jamesos/data/growth/owner-exports/docuscout.json');
 if(fixture&&destination.endsWith('/owner-exports/docuscout.json'))throw new Error('Fixture export cannot overwrite portfolio customer evidence');
 let raw;if(fixture)raw=JSON.parse(fs.readFileSync(fixture));else{
  const health=await(await fetch('https://lightspace-docuscout-demo.fly.dev/health',{signal:AbortSignal.timeout(30000)})).json();
  raw=JSON.parse(cp.execFileSync('/Users/jamesdykstra/.fly/bin/flyctl',['ssh','console','-a','lightspace-docuscout-demo','-C',`node /app/growth/scripts/aggregate.cjs ${start} ${end}`],{encoding:'utf8',stdio:['ignore','pipe','inherit'],timeout:60000}));
  if(raw.revision!==health.revision||health.paymentStatus!=='not_connected')throw new Error('Runtime provenance changed during export');
 }
 const receipt=path.join(root,'growth/evidence/latest-aggregate.json');
 const output=buildExport(raw,{fixture:Boolean(fixture),evidence:receipt});
 fs.mkdirSync(path.dirname(destination),{recursive:true});
 if(!fixture)fs.writeFileSync(receipt,JSON.stringify(raw,null,2)+'\n');
 fs.writeFileSync(destination+'.tmp',JSON.stringify(output,null,2)+'\n');fs.renameSync(destination+'.tmp',destination);
 console.log('Wrote aggregate DocuScout export: '+destination);
})().catch(e=>{console.error(e.message);process.exitCode=1;});
