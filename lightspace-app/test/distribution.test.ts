import test from 'node:test';
import assert from 'node:assert/strict';
import { audienceFor, productForRoute, productLink, productPaths } from '../src/distribution-model.ts';

test('all five products retain canonical proof routes and known destinations', () => {
  const expected = ['birdeye-land.fly.dev','pipesxyz.fly.dev','lightspace-docuscout-demo.fly.dev','bidgrove-pilot.fly.dev','canopy-rankings.fly.dev'];
  assert.equal(productPaths.length,5);
  productPaths.forEach((p,i) => {
    const link = new URL(productLink(p.id,'selector','unknown'));
    assert.equal(link.hostname,expected[i]);
    assert.equal(link.protocol,'https:');
    assert.equal(link.searchParams.get('utm_source'),'lightspace');
    assert.equal(link.searchParams.get('utm_medium'),'marketplace');
    assert.equal(link.searchParams.get('utm_content'),`${p.id}-selector`);
    assert.equal(productForRoute(p.samplePath)?.id,p.id);
  });
  const bidgrove=new URL(productLink('bidgrove','offer','unknown'));
  assert.equal(bidgrove.hash,'#estimate');
  assert.equal(bidgrove.searchParams.get('source'),'lightspace');
  assert.equal(bidgrove.searchParams.get('campaign'),'own-rate-trial');
  assert.equal(new URL(productLink('docuscout','offer','unknown')).pathname,'/docuscout/');
  assert.equal(new URL(productLink('docuscout','offer','unknown')).searchParams.get('utm_campaign'),'dealer-workflow');
  assert.equal(new URL(productLink('pipesxyz','offer','unknown')).pathname,'/report-readiness');
  assert.equal(productForRoute('/checkout/land-review'),undefined);
  assert.equal(productForRoute('/services/land-review/unknown'),undefined);
});
test('operator and fixture journeys stay excluded after internal navigation', () => {
  for (const search of ['?audience=operator','?audience=fixture','?utm_source=qa-smoke']) {
    const audience=audienceFor(search,'lightspace-docuscout-demo.fly.dev');
    assert.equal(audience,'operator');
    assert.equal(audienceFor('','lightspace-docuscout-demo.fly.dev',audience),'operator');
    for (const product of productPaths) {
      const url = new URL(productLink(product.id,'sample',audience));
      assert.equal(url.searchParams.get('audience'),'operator');
      if (product.id === 'pipesxyz') assert.equal(url.searchParams.get('traffic'),'operator');
      assert.match(url.searchParams.get('utm_source')!,/^qa-/);
      assert.match(url.searchParams.get('utm_campaign')!,/^qa-/);
      assert.ok(url.searchParams.get('utm_campaign')!.length<=40);
    }
  }
  assert.equal(audienceFor('','127.0.0.1'),'operator');
  assert.equal(audienceFor('?audience=customer','example.com'),'unknown');
});
test('source attribution contains no arbitrary inbound data and preserves only known passport context', () => {
  const audience=audienceFor('?email=private@example.com&return_to=https://evil.test&property=secret','example.com');
  const link=new URL(productLink('pipesxyz','sample',audience,'passport','moss-house'));
  assert.equal(link.searchParams.get('property'),'moss-house');
  assert.equal(link.pathname,'/lightspace');
  assert.deepEqual([...link.searchParams.keys()].sort(),['property','utm_campaign','utm_content','utm_medium','utm_source']);
  assert.equal(new URL(productLink('pipesxyz','sample',audience,'passport','private-address')).searchParams.has('property'),false);
  assert.equal(new URL(productLink('canopy','sample',audience,'amazon')).pathname,'/amazon');
  for (const p of productPaths) assert.doesNotMatch(productLink(p.id,'offer',audience),/private|evil|email|checkout|subscribe/);
});
