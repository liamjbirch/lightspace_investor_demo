import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {companyOffers, companyOfferPath, showsIllustrativeSpecialists} from '../src/company-offers.ts';
const read = (name: string) => readFileSync(new URL('../src/fixtures/'+name, import.meta.url),'utf8');
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const sources = JSON.parse(readFileSync(new URL('../design/contribution-sources.json',import.meta.url),'utf8'));
test('provider samples retain their recorded original bytes', () => {
  for (const [name, source] of Object.entries(sources)) assert.equal(hash(read(name)),(source as {sha256:string}).sha256,name);
});
test('Bidgrove public sample preserves artifact hashes and excludes private bindings', () => {
  const sample=JSON.parse(read('bidgrove-quote-pack.json'));
  const q=sample.prepared;
  assert.equal(sample.fictional,true);
  assert.equal(sample.offer.purchasable,false);
  assert.equal(q.serviceFee,null);
  assert.equal(q.payment.settlementAvailable,false);
  assert.equal(q.quotedWorkSubtotalCents,q.lines.reduce((sum:number,line:any)=>sum+line.totalCents,0));
  assert.match(q.source.traceSha256,/^[a-f0-9]{64}$/);
  for (const key of ['inputDigest','preparationDigest','internalBinding']) assert.equal(key in q,false);
  assert.equal('internalBinding' in sample,false);
  assert.equal('sha256' in q.source,false);
  for (const artifact of q.artifacts) {
    assert.equal(hash(artifact.content),artifact.sha256,artifact.name);
    assert.doesNotMatch(artifact.content,/inputDigest|preparationDigest|internalBinding/);
  }
});
test('Canopy original pack remains fictional and marketplace orders remain closed', () => {
  const listing=JSON.parse(read('canopy-listing.json'));
  const evidence=JSON.parse(read('canopy-evidence.json'));
  assert.equal(hash(read('canopy-sample.txt')),evidence.sample.packSha256);
  assert.equal(evidence.sample.mode,'fictional');
  assert.equal(evidence.sample.liveStoreChanged,false);
  assert.equal(listing.price,null);
  assert.equal(listing.payment.ordersOpen,false);
  assert.equal(listing.payment.settlementAvailable,false);
  assert.equal(listing.payment.tokenAmount,null);
});
test('five distinct company offers preserve property context in offer and sample links', () => {
  assert.equal(companyOffers.length,5);
  assert.equal(new Set(companyOffers.map(offer=>offer.id)).size,5);
  assert.deepEqual(companyOffers.map(offer=>offer.provider),['BirdEye Farm','PipesXYZ','DocuScout','Bidgrove','Canopy Rankings']);
  for (const offer of companyOffers) {
    assert.ok(offer.buyer && offer.outcome && offer.price);
    for (const sample of [false,true]) {
      const path=companyOfferPath(offer.id,'moss-house',sample);
      assert.equal(new URL(path,'https://example.test').searchParams.get('property'),'moss-house');
      assert.equal(path.includes('/sample?'),sample);
    }
  }
});
test('existing property-match links retain specialist discovery while the default shows companies', () => {
  assert.equal(showsIllustrativeSpecialists(null,false),false);
  assert.equal(showsIllustrativeSpecialists(null,true),true);
  assert.equal(showsIllustrativeSpecialists('specialists',false),true);
  assert.equal(showsIllustrativeSpecialists('companies',true),false);
});
test('DocuScout sample keeps exact accepted scope, original artifacts and closed commercial intake', () => {
  const listing=JSON.parse(read('docuscout-listing.json'));
  const sample=JSON.parse(read('docuscout-sample.json'));
  assert.equal(sample.offerId,listing.id);
  assert.equal(sample.fictional,true);
  assert.equal(listing.realIntakeAvailable,false);
  assert.equal(listing.purchasable,false);
  assert.equal(listing.payment.ordersOpen,false);
  assert.equal(listing.commercialPrice.amount,null);
  assert.equal(sample.priceContext.docuscoutServiceFee,null);
  assert.equal(sample.priceContext.tokenAmount,null);
  assert.equal(sample.record.collectedCents,0);
  assert.equal(sample.record.quote.revision,2);
  assert.deepEqual(sample.record.acceptance.quote,sample.record.quote);
  assert.ok(sample.record.deliveryChecklist.every((item:any)=>item.status==='listed_for_review'));
  assert.ok(Object.values(sample.checks).every(Boolean));
  for(const artifact of sample.artifacts) assert.equal(hash(artifact.content),artifact.sha256,artifact.name);
});
