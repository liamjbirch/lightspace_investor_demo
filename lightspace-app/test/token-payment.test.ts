import test from 'node:test';
import assert from 'node:assert/strict';
import { tokenPaymentKey, tokenPaymentSimulation } from '../src/token-payment-model.ts';
import { acceptQuote } from '../src/marketplace-model.ts';
const request = { id: 'request-a', propertyId: 'fernwood', sourceOrderId: 'source-a', brief: 'Review dated evidence and scope a site visit.', serviceId: 'water', createdAt: '2026-11-12', quote: { id: 'quote-a', revision: 1, serviceId: 'water', provider: 'Example provider', scope: 'Review dated evidence and scope a site visit.', currency: 'USD' as const, lines: [{ description: 'Planning', quantity: 1, unitPrice: 2400 }], total: 2400, createdAt: '2026-11-12', versionId: 'original-v1', contentHash: 'hash-v1' } };
test('token simulation requires accepted work and carries no amount or settlement', () => {
  assert.equal(tokenPaymentKey(request), null);
  assert.equal(tokenPaymentSimulation(request, 'now'), null);
  const accepted = acceptQuote(request, request.quote.id, 'accepted');
  const original = JSON.stringify(accepted);
  const result = tokenPaymentSimulation(accepted, 'now')!;
  assert.equal(result.mode, 'illustrative');
  assert.equal(result.status, 'simulation_recorded');
  assert.equal(result.tokenAmount, null);
  assert.equal(result.settlement, 'not_connected');
  assert.equal(JSON.stringify(accepted), original);
  assert.equal('total' in result, false);
});
test('simulation identity isolates property, request and exact accepted quote snapshot', () => {
  const accepted = acceptQuote(request, request.quote.id, 'accepted');
  const key = tokenPaymentKey(accepted);
  for (const update of [{ revision: 2 }, { versionId: 'original-v2' }, { contentHash: 'hash-v2' }]) {
    const changed = structuredClone(accepted);
    Object.assign(changed.accepted!.quote, update);
    assert.notEqual(tokenPaymentKey(changed), key);
  }
  assert.notEqual(tokenPaymentKey({ ...accepted, id: 'request-b' }), key);
  assert.equal(tokenPaymentKey({ ...accepted, propertyId: 'alpine-commons' }), null);
});
test('repeat simulation uses one identity and cannot rewrite an accepted quote', () => {
  const accepted = acceptQuote(request, request.quote.id, 'accepted');
  assert.equal(tokenPaymentSimulation(accepted, 'first')!.key, tokenPaymentSimulation(accepted, 'second')!.key);
  assert.equal(accepted.accepted!.quote.total, 2400);
});

import { pilotApi } from '../src/pilot/api.ts';
test('closed native vendor UI blocks all payment and order writes before network access', async () => {
  const prior = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error('unexpected network'); };
  try {
    for (const path of ['/api/marketplace/orders/test/checkout', '/api/marketplace/orders/test/reconcile', '/api/marketplace/orders/test/refund-request', '/api/marketplace/quotes/test/accept', '/api/marketplace/projects'])
      await assert.rejects(pilotApi(path, {}), /closed while native settlement/);
    assert.equal(calls, 0);
  } finally { globalThis.fetch = prior; }
});
