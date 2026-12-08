const assert=require('node:assert/strict');const fs=require('node:fs');const {randomUUID}=require('node:crypto');
const base=process.env.LIGHTSPACE_TEST_ORIGIN||'http://127.0.0.1:4320';
const prefix=process.env.LIGHTSPACE_RECOVERY_PREFIX||'hosted-evidence.local/recovery';
const action=process.argv[2]||'setup';let state=action==='setup'?{origin:base}:JSON.parse(fs.readFileSync(prefix+'-private.json'));
async function call(route,body){const response=await fetch(base+'/api/lightspace'+route,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(body?{Origin:base}:{}),...(state.cookie?{Cookie:state.cookie}:{}),...(state.sessionId?{'X-LightSpace-Session':state.sessionId}:{})},body:body?JSON.stringify(body):undefined});const data=await response.json();assert.equal(response.status,200,JSON.stringify(data));if(response.headers.get('set-cookie'))state.cookie=response.headers.get('set-cookie').split(';')[0];return data;}
(async()=>{
  if(action==='setup'){
    const session=await call('/session',{demo:true});state.sessionId=session.sessionId;state.orderId='recovery:'+randomUUID();state.requestId='followup:'+state.orderId;
    await call('/orders',{id:state.orderId,propertyId:'cedar-grove',serviceId:'land-review',kind:'order',brief:'Fictional restart fixture: preserve the original project brief, quote scope, buyer acceptance and sample delivery.'});
    await call('/orders/'+state.orderId+'/sample-delivery',{confirm:true});await call('/orders/'+state.orderId+'/project-actions',{confirm:true});
    await call('/requests',{id:state.requestId,propertyId:'cedar-grove',sourceOrderId:state.orderId,serviceId:'water',brief:'Fictional fixed-scope water planning package for restart acceptance.',expectedRevision:0});
    const p='/requests/'+state.requestId,r=await call(p+'/simulate-provider-review',{confirm:true});
    const identity={propertyId:r.propertyId,quoteId:r.quote.id,versionId:r.quote.versionId,revision:r.revision,contentHash:r.quote.contentHash,confirm:true};
    await call(p+'/simulate-issue',identity);await call(p+'/accept',identity);await call(p+'/simulate-delivery',{propertyId:r.propertyId,confirm:true});await call(p+'/review',{propertyId:r.propertyId,confirm:true});
    state.before=await call(p);state.orderBefore=await call('/orders/'+state.orderId);
    fs.writeFileSync(prefix+'-private.json',JSON.stringify(state,null,2),{mode:0o600});console.log('Prepared isolated completed-work restart fixture');
  }else if(action==='verify'){
    assert.ok(state.origin===base||(process.env.LIGHTSPACE_ALLOW_RESTORED_ORIGIN==='true'&&base.startsWith('http://127.0.0.1:')&&state.origin.startsWith('http://127.0.0.1:')));assert.deepEqual(await call('/requests/'+state.requestId),state.before);assert.deepEqual(await call('/orders/'+state.orderId),state.orderBefore);
    fs.writeFileSync(prefix+'-verification.json',JSON.stringify({passed:true,at:new Date().toISOString(),origin:base,sessionId:state.sessionId,requestId:state.requestId,quoteId:state.before.quote.id,versionId:state.before.quote.versionId,initialBriefPreserved:true,acceptanceDeliveryReviewPreserved:true,collectedCents:0},null,2));console.log('PASS exact session, initial brief, quote, acceptance, delivery and review survived restart');
  }else if(action==='reset'){await call('/session/reset',{confirm:true});console.log('Reset only the restart fixture session');}
  else throw new Error('Use setup, verify or reset');
})().catch(e=>{console.error(e);process.exitCode=1;});
