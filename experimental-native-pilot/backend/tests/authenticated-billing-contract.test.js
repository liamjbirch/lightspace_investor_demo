const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { requireBillingContract, billingLiveMode } = require('../dist/services/billingContract');
const { billingOffer } = require('../dist/services/billingConfiguration');
const original = {...process.env};
const directory = fs.mkdtempSync(path.join(os.tmpdir(),'docuscout-fictional-offer-'));
const file = path.join(directory,'offer.json');
const offer = {version:'authenticated-v1',accountId:'acct_fixture',livemode:false,sellerLegalName:'Fictional Seller',evidenceReference:'fictional-review',
  policyReference:'fictional-policy',policy:'fixed-seats-current-period-v1',planId:'10101010-1010-4010-8010-101010101010',planKey:'professional',
  productId:'prod_fixture',priceId:'price_fixture',currency:'usd',amountCents:9900,billingInterval:'monthly',seatsPurchased:2,
  applicationOrigin:'https://fixture.example.invalid',portalConfigurationId:'bpc_fixture',recoveryWindowSeconds:3600};
beforeEach(()=>{process.env={...original,DOCUSCOUT_BILLING_CONTRACT:'original-authenticated-v1',DOCUSCOUT_BILLING_MODE:'test',
  STRIPE_SECRET_KEY:'sk_test_fictional',DOCUSCOUT_BILLING_ACCOUNT_ID:'acct_fixture',DOCUSCOUT_BILLING_OFFER_FILE:file};
  delete process.env.DOCUSCOUT_BILLING_LIVE_RELEASE;fs.writeFileSync(file,JSON.stringify(offer));});
afterEach(()=>{process.env={...original};});
test('explicit TEST offer resolves without activating LIVE',()=>{expect(billingOffer()).toEqual(offer);expect(billingLiveMode()).toBe(false);});
test.each(['DOCUSCOUT_BILLING_MODE','DOCUSCOUT_BILLING_ACCOUNT_ID','DOCUSCOUT_BILLING_OFFER_FILE','STRIPE_SECRET_KEY'])('missing %s fails closed',key=>{
  delete process.env[key];expect(()=>billingOffer()).toThrow();});
test.each(['accountId','planId','priceId','policyReference','portalConfigurationId'])('missing offer %s fails closed',key=>{
  const copy={...offer};delete copy[key];fs.writeFileSync(file,JSON.stringify(copy));expect(()=>billingOffer()).toThrow();});
test('LIVE-looking key cannot be used in TEST mode',()=>{process.env.STRIPE_SECRET_KEY='sk_live_fictional';expect(()=>requireBillingContract()).toThrow();});
test('LIVE mode needs matching key, release reference and HTTPS offer; no provider is invoked',()=>{
  process.env.DOCUSCOUT_BILLING_MODE='live';expect(()=>requireBillingContract()).toThrow();
  process.env.STRIPE_SECRET_KEY='sk_live_fictional';expect(()=>requireBillingContract()).toThrow();
  process.env.DOCUSCOUT_BILLING_LIVE_RELEASE='wrong-review';fs.writeFileSync(file,JSON.stringify({...offer,livemode:true}));expect(()=>billingOffer()).toThrow();
  process.env.DOCUSCOUT_BILLING_LIVE_RELEASE=offer.evidenceReference;expect(billingOffer().livemode).toBe(true);
  fs.writeFileSync(file,JSON.stringify({...offer,livemode:true,applicationOrigin:'http://127.0.0.1:8123'}));expect(()=>billingOffer()).toThrow();
});
test('no configurable price/return origin can be smuggled through an unknown offer field',()=>{
  fs.writeFileSync(file,JSON.stringify({...offer,success_url:'https://attacker.invalid'}));expect(()=>billingOffer()).toThrow();
});
