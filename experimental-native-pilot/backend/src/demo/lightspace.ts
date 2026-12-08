/** Fictional integration with explicit visitor scope. Never mounted by the original production API. */
import { createHash, randomUUID } from 'node:crypto';
import { PoolClient } from 'pg';
import { z } from 'zod';
import pool from '../config/database';
import quotes, { Quote } from '../services/quotesService';

export const organizationId = 'a0cc3201-fdc0-4c99-bf80-a4ba27477834';
export const customerId = '1323bb39-ea28-4b98-9b25-d709a08b11d3';
export const productId = 'aa12bc72-4d99-42bd-83b7-bd9944b29f75';
export type DemoContext = { scopeId: string; orgId: string; customerId: string; productId: string };
export const localContext: DemoContext = { scopeId: 'local', orgId: organizationId, customerId, productId };
export async function scopeLock(client: PoolClient, context: DemoContext) {
  if (context.scopeId === 'local') return;
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 1))', [context.scopeId]);
  const valid = await client.query('SELECT 1 FROM lightspace_demo.sessions WHERE id::text=$1 AND org_id=$2 AND expires_at>NOW()', [context.scopeId, context.orgId]);
  if (!valid.rowCount) throw new DemoError(401, 'Demo session expired. Start a new demo.');
}
const properties = ['cedar-grove', 'alpine-commons', 'fernwood', 'moss-house', 'rio-verde', 'lakehaven'] as const;
const id = z.string().min(1).max(160).regex(/^[a-zA-Z0-9:_-]+$/);
export const requestSchema = z.object({
  id, propertyId: z.enum(properties), sourceOrderId: id,
  serviceId: z.literal('water'), brief: z.string().trim().min(15).max(2000),
  expectedRevision: z.number().int().nonnegative(),
}).strict();
export const acceptanceSchema = z.object({
  propertyId: z.enum(properties), quoteId: z.string().uuid(), revision: z.number().int().positive(),
  versionId: z.string().uuid(), contentHash: z.string().regex(/^[a-f0-9]{64}$/), confirm: z.literal(true),
}).strict();
export const identitySchema = acceptanceSchema.omit({ confirm: true });
export const actionSchema = z.object({ propertyId: z.enum(properties), confirm: z.literal(true) }).strict();
type BuyerQuote = {
  id: string; versionId: string; revision: number; serviceId: string; provider: string; scope: string;
  currency: string; lines: { description: string; quantity: number; unitPrice: number; lineTotal: number }[];
  subtotal: number; discountTotal: number; taxTotal: number; feesTotal: number; total: number;
  createdAt: string; validUntil: string; terms: string; deliverables: string[]; exclusions: string[]; contentHash: string;
};
export type DemoRequest = {
  id: string; propertyId: string; sourceOrderId: string; serviceId: string; brief: string; createdAt: string;
  revision: number; stage: 'pending_approval' | 'issued' | 'accepted' | 'delivered' | 'reviewed';
  engine: 'docuscout-demo'; mode: 'demo'; paymentStatus: 'not_connected'; collectedCents: 0;
  quote: BuyerQuote; issuedAt?: string;
  accepted?: { id: string; acceptedAt: string; propertyId: string; quote: BuyerQuote };
  delivery?: { id: string; deliveredAt: string; reviewedAt?: string; title: string; content: string; contentHash: string };
};
export class DemoError extends Error { constructor(public status: number, message: string) { super(message); } }
const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const fail = (condition: boolean, message: string, status = 409) => { if (condition) throw new DemoError(status, message); };

export async function transaction<T>(operation: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try { await client.query('BEGIN'); const result = await operation(client); await client.query('COMMIT'); return result; }
  catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}
async function lock(client: PoolClient, requestId: string, context: DemoContext): Promise<DemoRequest | null> {
  await scopeLock(client, context);
  // Includes not-yet-created requests, so simultaneous first submissions cannot duplicate quotes.
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`lightspace-demo:${context.scopeId}:${requestId}`]);
  return (await client.query('SELECT state FROM lightspace_demo.requests WHERE id=$1 AND scope_id=$2 FOR UPDATE', [requestId, context.scopeId])).rows[0]?.state || null;
}
async function save(client: PoolClient, state: DemoRequest, event: string, role: string, context: DemoContext) {
  await client.query(`INSERT INTO lightspace_demo.requests(id, state, scope_id) VALUES ($1,$2,$3)
    ON CONFLICT(scope_id,id) DO UPDATE SET state=excluded.state`, [state.id, JSON.stringify(state), context.scopeId]);
  await client.query('INSERT INTO lightspace_demo.events(request_id,event,role,revision,scope_id) VALUES ($1,$2,$3,$4,$5)', [state.id,event,role,state.revision,context.scopeId]);
  return state;
}
/** Deliberate server allowlist. Raw quote metadata/costs never cross this boundary. */
function projectQuote(quote: Quote, brief: string, revision: number): BuyerQuote {
  const snapshot = {
    id: quote.id, versionId: quote.currentVersionId!, revision, serviceId: 'water',
    provider: 'Terra Water Studio (fictional)', scope: brief, currency: quote.currency!,
    lines: quote.lineItems.map(item => ({ description: item.name, quantity: item.quantity, unitPrice: item.unitPrice, lineTotal: item.lineTotal })),
    subtotal: quote.subtotal, discountTotal: quote.discountTotal, taxTotal: quote.taxTotal, feesTotal: quote.feesTotal, total: quote.total,
    createdAt: new Date(quote.createdAt).toISOString(), validUntil: quote.metadata.validUntil as string,
    terms: quote.metadata.terms as string,
    deliverables: ['Planning brief with phased options', 'Evidence gaps and site-visit checklist', 'Customer review of the sample planning document'],
    exclusions: ['Installation, surveying, permits and engineering advice', 'Verified imagery, measured quantities or site suitability', 'Real scheduling, payment and provider fulfillment'],
  };
  return { ...snapshot, contentHash: hash(snapshot) };
}
export function forBuyer(state: DemoRequest) {
  const { quote, ...safe } = state;
  return { ...safe, ...(state.stage === 'pending_approval' ? {} : { quote }) };
}
export async function listRequests(propertyId?: string, context: DemoContext = localContext) {
  const result = await pool.query('SELECT state FROM lightspace_demo.requests WHERE scope_id=$2 AND ($1::text IS NULL OR state->>\'propertyId\'=$1) ORDER BY state->>\'createdAt\' DESC', [propertyId || null, context.scopeId]);
  return result.rows.map(row => row.state as DemoRequest);
}
export async function getRequest(requestId: string, context: DemoContext = localContext) {
  const row = (await pool.query('SELECT state FROM lightspace_demo.requests WHERE id=$1 AND scope_id=$2', [requestId, context.scopeId])).rows[0];
  if (!row) throw new DemoError(404, 'Request not found');
  return row.state as DemoRequest;
}
export async function prepareRequest(value: unknown, context: DemoContext = localContext) {
  const input = requestSchema.parse(value);
  return transaction(async client => {
    const previous = await lock(client, input.id, context);
    if (previous) {
      fail(previous.propertyId !== input.propertyId || previous.sourceOrderId !== input.sourceOrderId, 'Request context cannot change');
      // Retry of an already-applied exact request is stable, even after acceptance.
      if (previous.brief === input.brief && previous.serviceId === input.serviceId) return previous;
      fail(!!previous.accepted, 'Accepted scope is locked');
    }
    fail(input.expectedRevision !== (previous?.revision || 0), 'Revision changed; reload the current request');
    if (context.scopeId !== 'local') {
      const bytes=Number((await client.query('SELECT pg_database_size(current_database()) AS bytes')).rows[0].bytes);
      fail(bytes>512*1024*1024, 'Demo storage is full. Existing records remain available.', 503);
      const source = (await client.query('SELECT state FROM lightspace_demo.orders WHERE scope_id=$1 AND id=$2', [context.scopeId,input.sourceOrderId])).rows[0]?.state;
      fail(!source || source.propertyId !== input.propertyId || !source.deliveredAt, 'A delivered BirdEye demo request from this session and property is required', 422);
      if (!previous) {
        const count = Number((await client.query('SELECT count(*) FROM lightspace_demo.requests WHERE scope_id=$1',[context.scopeId])).rows[0].count);
        fail(count >= 5, 'This demo allows five follow-up requests. Reset your demo to start again.', 429);
      }
      fail((previous?.revision || 0) >= 5, 'This demo allows five revisions per request.', 429);
    }
    const revision = (previous?.revision || 0) + 1;
    const product = (await client.query('SELECT * FROM products WHERE id=$1 AND org_id=$2 AND status=\'active\' FOR SHARE', [context.productId, context.orgId])).rows[0];
    fail(!product || product.currency !== 'USD', 'Provider catalog requires review', 422);
    const price = Number(product.base_price);
    fail(!Number.isFinite(price) || price <= 0, 'Provider price requires review', 422);
    if (previous) await quotes.updateQuoteStatus(context.orgId, previous.quote.id, 'expired', undefined, client);
    const quote = await quotes.createQuote({
      orgId: context.orgId, customerId: context.customerId, customerName: 'Fictional LightSpace Steward', customerEmail: 'steward@example.invalid',
      quoteNumber: `LS-${randomUUID()}`, status: 'pending_approval', currency: 'USD',
      subtotal: price, discountTotal: 0, taxTotal: 0, feesTotal: 0, total: price,
      lineItems: [{ productId: context.productId, name: product.name, sku: product.sku, quantity: 1, unitPrice: price,
        costBasis: product.cost_price == null ? null : Number(product.cost_price), lineDiscountTotal: 0, lineTaxTotal: 0, lineTotal: price }],
      metadata: { lightspaceRequestId: input.id, scope: input.brief, revision,
        validUntil: new Date(Date.now() + 7 * 86400000).toISOString(),
        terms: 'Fictional fixed-scope planning package. Demo only. No charge, booking or real work authorization. Valid for 7 days.',
        internalNote: 'PRIVATE_PROVIDER_NOTE_DO_NOT_EXPOSE', evidence: 'Illustrative BirdEye report. Imagery acquisition date, cloud cover, resolution and surveyed boundary are unknown.' },
    }, client);
    // Read original persisted decimal values, not request amounts or recalculated browser prices.
    const persisted = await quotes.getQuoteById(context.orgId, quote.id, client);
    if (!persisted) throw new Error('Quote persistence failed');
    return save(client, {
      id: input.id, propertyId: input.propertyId, sourceOrderId: input.sourceOrderId, serviceId: input.serviceId, brief: input.brief,
      createdAt: previous?.createdAt || new Date().toISOString(), revision, stage: 'pending_approval',
      engine: 'docuscout-demo', mode: 'demo', paymentStatus: 'not_connected', collectedCents: 0,
      quote: projectQuote(persisted, input.brief, revision),
    }, 'quote_prepared', 'buyer', context);
  });
}
function sameQuote(state: DemoRequest, identity: z.infer<typeof identitySchema>) {
  fail(state.propertyId !== identity.propertyId || state.quote.id !== identity.quoteId || state.quote.versionId !== identity.versionId
    || state.quote.contentHash !== identity.contentHash || state.revision !== identity.revision, 'Quote changed; reload and review the current version');
}
async function mutate(requestId: string, operation: (state: DemoRequest, client: PoolClient) => Promise<DemoRequest>, context: DemoContext) {
  return transaction(async client => {
    const state = await lock(client, requestId, context);
    if (!state) throw new DemoError(404, 'Request not found');
    return operation(state, client);
  });
}
export async function issueQuote(requestId: string, value: unknown, context: DemoContext = localContext) {
  const identity = identitySchema.parse(value);
  return mutate(requestId, async (state, client) => {
    sameQuote(state, identity);
    if (state.issuedAt) return state;
    fail(Date.parse(state.quote.validUntil) <= Date.now(), 'Quote expired; prepare a revised brief');
    await quotes.updateQuoteStatus(context.orgId, state.quote.id, 'approved', undefined, client);
    await quotes.updateQuoteStatus(context.orgId, state.quote.id, 'sent', undefined, client);
    return save(client, { ...state, stage: 'issued', issuedAt: new Date().toISOString() }, 'quote_issued', 'provider', context);
  }, context);
}
export async function acceptQuote(requestId: string, value: unknown, context: DemoContext = localContext) {
  const identity = acceptanceSchema.parse(value);
  return mutate(requestId, async (state, client) => {
    sameQuote(state, identity);
    if (state.accepted) return state;
    fail(!state.issuedAt, 'Provider must issue this quote first');
    fail(Date.parse(state.quote.validUntil) <= Date.now(), 'Quote expired');
    return save(client, { ...state, stage: 'accepted', accepted: {
      id: `work:${state.id}`, acceptedAt: new Date().toISOString(), propertyId: state.propertyId, quote: structuredClone(state.quote),
    } }, 'quote_accepted', 'buyer', context);
  }, context);
}
export async function deliverWork(requestId: string, value: unknown, context: DemoContext = localContext) {
  const action = actionSchema.parse(value);
  return mutate(requestId, async (state, client) => {
    fail(state.propertyId !== action.propertyId, 'Wrong project');
    fail(!state.accepted, 'Accept the issued quote before delivery');
    if (state.delivery) return state;
    const q = state.accepted!.quote;
    const content = `SAMPLE PLANNING DOCUMENT\n\nProperty: ${state.propertyId}\nSource request: ${state.sourceOrderId}\nAccepted quote: ${q.id}\nDocuScout version: ${q.versionId}\nMarketplace revision: ${q.revision}\n\nAGREED BRIEF\n${q.scope}\n\nPHASED PLANNING OPTIONS\n1. Confirm the boundary, permitted access and water objectives with the steward.\n2. Gather dated imagery and local records, recording coverage and uncertainty.\n3. Arrange a qualified site visit to compare collection, storage and irrigation options.\n4. Request separately priced installation proposals after measurements and permissions.\n\nDELIVERABLES\n${q.deliverables.join('\n')}\n\nEXCLUSIONS\n${q.exclusions.join('\n')}\n\nEVIDENCE LIMITS\nThe BirdEye illustration is not verified imagery. Acquisition date, cloud cover, resolution and surveyed boundary are unknown. No site-specific assessment has been performed.\n\nCOMMERCIAL RECORD\nUSD ${q.total.toFixed(2)} fictional quoted amount. Payment not connected. Collected $0. No scheduling or actual provider fulfillment.\n\nREVIEW\nConfirm this sample document reflects the accepted brief. Real implementation requires a qualified provider and verified site evidence.`;
    const delivery = { id: `delivery:${state.id}`, deliveredAt: new Date().toISOString(), title: 'Water resilience planning brief (sample)', content, contentHash: hash(content) };
    await quotes.updateQuoteStatus(context.orgId, state.quote.id, 'fulfilled', undefined, client);
    return save(client, { ...state, stage: 'delivered', delivery }, 'sample_delivered', 'provider', context);
  }, context);
}
export async function reviewWork(requestId: string, value: unknown, context: DemoContext = localContext) {
  const action = actionSchema.parse(value);
  return mutate(requestId, async (state, client) => {
    fail(state.propertyId !== action.propertyId, 'Wrong project');
    fail(!state.delivery, 'Delivery is required before review');
    if (state.delivery!.reviewedAt) return state;
    return save(client, { ...state, stage: 'reviewed', delivery: { ...state.delivery!, reviewedAt: new Date().toISOString() } }, 'delivery_reviewed', 'buyer', context);
  }, context);
}
