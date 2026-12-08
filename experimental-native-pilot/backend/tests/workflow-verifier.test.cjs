const test = require('node:test'), assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { verifyWorkflows, safeFailure } = require('../../deployment/original/rehearsal/workflow-verifier.cjs');
const secret = 'fictional-amd64-access-secret-at-least-32';
const token = (role, expired) => jwt.sign({ id: role, issuer: undefined, iss: 'docuscout-api', aud: 'docuscout-client',
  ...(expired ? { exp: 1 } : { exp: Math.floor(Date.now()/1000)+7200 }) }, secret, { noTimestamp: true });
function fixture(override) {
  const state = { users: ['owner','other'].map(role => ({ email: role+'-amd64@example.invalid', token: token(role,true) })), quoteId: 'quote-fixture', productId: 'product-fixture' };
  const calls = [];
  const request = async (route, options={}) => {
    calls.push({ route, method: options.method || 'GET' });
    if (route === '/api/auth/login') {
      assert.equal(options.body.password,'Fictional-only-2893!');
      return { status:200, data:{ accessToken: token(options.body.email.split('-')[0],false) } };
    }
    let user;
    try { user=jwt.verify(options.token,secret,{issuer:'docuscout-api',audience:'docuscout-client'}); }
    catch { return {status:401,data:{}}; }
    if (override) { const result=override(route,user); if(result)return result; }
    if (user.id==='other')return {status:404,data:{}};
    return {status:200,data:route.startsWith('/api/quotes/') ? {quote:{status:'approved',total:250,margin:210,lineItems:[{costBasis:20}]}} : {data:[]}};
  };
  return {state,request,calls};
}
test('expired signed token gets 401, both fresh logins restore owner and tenant expectations, oracle unchanged', async()=>{
  const f=fixture(), before=JSON.stringify(f.state);
  const result=await verifyWorkflows({...f,expiredRegression:true});
  assert.equal(JSON.stringify(f.state),before);
  assert.deepEqual(result.checks.map(x=>[x.stage,x.status]),[['expired-other-token',401],['login-owner',200],['login-other',200],['owner-quote',200],['other-tenant-quote',404],['other-tenant-product',404],['owner-products',200]]);
  assert.equal(f.calls[0].route,'/api/quotes/quote-fixture');
  assert.equal(result.bothExistingUsersFresh,true);
  assert.equal(JSON.stringify(result).includes('accessToken'),false);
});
test('normal shared verifier refreshes both users even with expired archived credentials',async()=>{
  const f=fixture();const result=await verifyWorkflows(f);
  assert.equal(result.checks[0].stage,'login-owner');assert.equal(result.checks[1].stage,'login-other');
  assert.equal(result.tenantIsolation,true);
});
test('401 cannot satisfy the cross-tenant 404 assertion and failure evidence contains only stage/status',async()=>{
  const f=fixture((route,user)=>user.id==='other'?{status:401,data:{secret:'MUST_NOT_LOG'}}:null);
  await assert.rejects(verifyWorkflows(f),e=>{
    assert.deepEqual(safeFailure(e,'verify-workflows'),{code:'FIXTURE_PHASE_FAILED',phase:'verify-workflows',stage:'other-tenant-quote',expectedStatus:404,actualStatus:401});return true;
  });
});
test('changed quote cost remains a failure without exposing rows',async()=>{
  const f=fixture(route=>route.startsWith('/api/quotes/')?{status:200,data:{quote:{status:'approved',total:250,margin:210,lineItems:[{costBasis:21}]}}}:null);
  await assert.rejects(verifyWorkflows(f),e=>{assert.equal(safeFailure(e,'verify-workflows').stage,'quote-historical-cost');return true;});
});
test('untrusted expired-token oracle is rejected before network use',async()=>{
  const f=fixture();f.state.users[1].token='untrusted';
  await assert.rejects(verifyWorkflows({...f,expiredRegression:true}),{stage:'expired-fixture-signature'});assert.equal(f.calls.length,0);
});
test('sanitized native rejection remains available to encrypted-recovery caller',()=>{
  assert.equal(safeFailure({stderr:Buffer.from('{"status":"failed","code":"DESTINATION_NOT_EMPTY"}')},'recovery').nativeCode,'DESTINATION_NOT_EMPTY');
  assert.deepEqual(safeFailure({message:'MUST_NOT_LOG',stderr:'MUST_NOT_LOG'},'recovery'),{code:'FIXTURE_PHASE_FAILED',phase:'recovery'});
});
