import { createHash } from 'node:crypto';
import { PoolClient } from 'pg';
import { z } from 'zod';
import Stripe from 'stripe';
import { authenticatedBilling, billingLiveMode } from './billingContract';
import { billingOffer } from './billingConfiguration';
import { getPool } from '../config/database';
import { BillingContractError, eventIdentity, fulfillBillingEvent, requireBillingContract } from './billingFulfillment';
import { BILLING_API_VERSION, BillingProvider, getBillingProvider } from './billingProvider';
import { CheckoutProvider, getCheckoutProvider } from './billingCheckoutProvider';

// Internal operator input only. No HTTP route accepts this contract. A payer's
// organization membership is necessary, but is NOT a public purchase permission.
const contractSchema = z.object({
  version: z.enum(['operator-test-v1', 'authenticated-v1']), requestId: z.string().uuid(),
  operatorApprovalReference: z.string().trim().min(1).max(200),
  sellerLegalName: z.string().trim().min(1).max(200),
  merchantIdentityEvidenceReference: z.string().trim().min(1).max(200),
  accountId: z.string().regex(/^acct_[A-Za-z0-9_]+$/), livemode: z.boolean(),
  apiVersion: z.literal(BILLING_API_VERSION), organizationId: z.string().uuid(), payerUserId: z.string().uuid(),
  planId: z.string().uuid(), planKey: z.enum(['professional', 'enterprise']),
  productId: z.string().regex(/^prod_/), priceId: z.string().regex(/^price_/),
  currency: z.string().regex(/^[a-z]{3}$/), amountCents: z.number().int().positive(),
  billingInterval: z.enum(['monthly', 'annual']), seatsPurchased: z.number().int().positive(),
  applicationOrigin: z.string().url(),
  // Stripe API v1 may prune keys after 24h. Stop uncertain retries before that
  // boundary instead of creating a second customer/session with a reused key.
  recoveryWindowSeconds: z.number().int().min(60).max(23 * 60 * 60),
  publicCheckoutApproved: z.literal(false), portalApproved: z.literal(false), liveApproved: z.literal(false),
  paidFeaturePolicyApproved: z.literal(false), commercialPolicyReference: z.string().min(1).nullable(),
}).strict();
type Contract = z.infer<typeof contractSchema>;
const match = (condition: unknown, message: string) => {
  if (!condition) throw new BillingContractError(409, message);
};
const objectId = (value: any) => typeof value === 'string' ? value : value?.id;
const stable = (value: any): any => Array.isArray(value) ? value.map(stable) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])])) : value;
const sha = (value: unknown) => createHash('sha256').update(JSON.stringify(stable(value))).digest('hex');

function requireOperatorContract(input: unknown): Contract {
  const account = requireBillingContract();
  if (process.env.DOCUSCOUT_CHECKOUT_INTENTS !== 'operator-test-v1' && !authenticatedBilling()) {
    throw new BillingContractError(503, 'Operator TEST checkout preparation is not configured');
  }
  const parsed = contractSchema.safeParse(input);
  match(parsed.success, 'Complete explicit reviewed TEST contract required');
  const contract = parsed.data as Contract;
  match(contract.accountId === account && contract.livemode === billingLiveMode(), 'Reviewed account or mode does not match runtime');
  if (contract.version === 'authenticated-v1') {
    const offer = billingOffer();
    for (const key of ['accountId','livemode','sellerLegalName','planId','planKey','productId','priceId','currency',
      'amountCents','billingInterval','seatsPurchased','applicationOrigin','recoveryWindowSeconds'] as const) {
      match(contract[key] === offer[key], 'Stored offer requires reconciliation');
    }
    match(contract.commercialPolicyReference === offer.policyReference && contract.merchantIdentityEvidenceReference === offer.evidenceReference,
      'Stored policy requires reconciliation');
  } else match(!authenticatedBilling() && contract.livemode === false && contract.commercialPolicyReference === null, 'Operator TEST mode required');
  const origin = new URL(contract.applicationOrigin);
  match(origin.origin === contract.applicationOrigin && !origin.username && !origin.password &&
    (origin.protocol === 'https:' || (origin.protocol === 'http:' && origin.hostname === '127.0.0.1')),
  'A reviewed HTTPS origin or local fictional loopback origin is required');
  return contract;
}
function ownership(contract: Contract, intentId: string) {
  return { organizationId: contract.organizationId, userId: contract.payerUserId, plan: contract.planKey, billingIntentId: intentId };
}
function metadata(actual: any, contract: Contract, intentId: string) {
  for (const [key, value] of Object.entries(ownership(contract, intentId))) {
    match(actual?.[key] === value, 'Canonical checkout ownership mismatch');
  }
}
function singleItem(list: any, contract: Contract) {
  match(list?.has_more === false && Array.isArray(list.data) && list.data.length === 1 &&
    objectId(list.data[0].price) === contract.priceId && list.data[0].quantity === 1, 'Canonical checkout item mismatch');
}
async function transaction<T>(client: PoolClient, fn: () => Promise<T>): Promise<T> {
  await client.query('BEGIN');
  try { const result = await fn(); await client.query('COMMIT'); return result; }
  catch (error) { await client.query('ROLLBACK'); throw error; }
}
async function membership(client: PoolClient, contract: Contract, expectedEmail?: string) {
  const result = await client.query(`SELECT u.email,p.price_cents,p.billing_interval,p.seat_limit
    FROM users u JOIN organizations o ON o.id=u.org_id JOIN plans p ON p.id=$3
    WHERE u.id=$1 AND u.org_id=$2 AND u.status='active' AND o.status IN ('active','trial') FOR SHARE OF u,o,p`,
  [contract.payerUserId, contract.organizationId, contract.planId]);
  const row = result.rows[0];
  match(result.rows.length === 1 && row.price_cents === contract.amountCents && row.billing_interval === contract.billingInterval &&
    (row.seat_limit === null || row.seat_limit === contract.seatsPurchased) && (!expectedEmail || row.email === expectedEmail),
  'Reviewed payer, organization or original plan changed');
  if (contract.version === 'authenticated-v1') {
    const enrollment = await client.query(`SELECT org_id FROM billing_enrollments WHERE org_id=$1 AND payer_user_id=$2
      AND account_id=$3 AND livemode=$4 AND plan_id=$5 AND intent_id=$6 AND policy_reference=$7 FOR SHARE`,
    [contract.organizationId,contract.payerUserId,contract.accountId,contract.livemode,contract.planId,contract.requestId,contract.commercialPolicyReference]);
    match(enrollment.rows.length === 1, 'Billing payer enrollment changed');
  }
  const bindings = await client.query('SELECT id,account_id,checkout_intent_id,subscription_id FROM billing_bindings WHERE org_id=$1 FOR SHARE',
    [contract.organizationId]);
  match(bindings.rows.length === 0 || (bindings.rows.length === 1 && bindings.rows[0].account_id === contract.accountId &&
    bindings.rows[0].checkout_intent_id === contract.requestId), 'Existing organization billing requires explicit reconciliation');
  const subscriptions = await client.query('SELECT id FROM subscriptions WHERE org_id=$1 FOR SHARE', [contract.organizationId]);
  match(subscriptions.rows.length === 0 || (subscriptions.rows.length === 1 &&
    subscriptions.rows[0].id === bindings.rows[0]?.subscription_id), 'Unbound original subscription requires explicit reconciliation');
  return row.email as string;
}
async function providerContract(provider: BillingProvider, contract: Contract) {
  const account = await provider.account();
  match(account.id === contract.accountId && account.company?.name === contract.sellerLegalName,
    'Canonical seller account or legal name mismatch');
  const price = await provider.price(contract.priceId);
  match(price.id === contract.priceId && price.livemode === contract.livemode && price.active === true &&
    price.product?.id === contract.productId && price.product?.active === true && price.product?.livemode === contract.livemode &&
    price.type === 'recurring' && price.recurring?.usage_type === 'licensed' && price.recurring.interval_count === 1 &&
    price.recurring.interval === (contract.billingInterval === 'monthly' ? 'month' : 'year') &&
    price.currency === contract.currency && price.unit_amount === contract.amountCents, 'Canonical reviewed price mismatch');
}
async function locked<T>(intentId: string, fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("SELECT pg_advisory_lock(hashtextextended('docuscout-checkout:' || $1,0))", [intentId]);
    return await fn(client);
  } finally {
    // Also unlock after an ambiguous timeout while acquiring the session lock.
    let broken: Error | undefined;
    try { await client.query("SELECT pg_advisory_unlock(hashtextextended('docuscout-checkout:' || $1,0))", [intentId]); }
    catch { broken = new Error('Checkout lock connection unavailable'); }
    finally { client.release(broken); }
  }
}
async function load(client: PoolClient, intentId: string) {
  const result = await client.query('SELECT * FROM billing_checkout_intents WHERE id=$1', [intentId]);
  match(result.rows.length === 1, 'Prepared TEST checkout intent not found');
  return result.rows[0];
}
async function attempt(client: PoolClient, intent: any, operation: 'customer' | 'checkout', contract: Contract) {
  const column = operation === 'customer' ? 'customer_attempted_at' : 'checkout_attempted_at';
  // Commit the outbox attempt BEFORE calling the provider. These are fixed
  // internal column names, never caller-supplied SQL.
  await client.query(`UPDATE billing_checkout_intents SET ${column}=COALESCE(${column},NOW()),updated_at=NOW() WHERE id=$1`, [intent.id]);
  const result = await client.query(`SELECT NOW() >= ${column} + make_interval(secs=>$2) AS expired
    FROM billing_checkout_intents WHERE id=$1`, [intent.id, contract.recoveryWindowSeconds]);
  if (result.rows[0].expired) {
    await client.query("UPDATE billing_checkout_intents SET state='recovery_required',updated_at=NOW() WHERE id=$1", [intent.id]);
    throw new BillingContractError(409, 'Uncertain provider outcome needs explicit recovery; retry window expired');
  }
}
async function canonicalCustomer(provider: BillingProvider, contract: Contract, intent: any, customerId: string) {
  match(typeof customerId === 'string' && customerId.startsWith('cus_'), 'Canonical customer ID required');
  const customer = await provider.customer(customerId);
  match(customer.id === customerId && customer.livemode === contract.livemode && !customer.deleted && customer.email === intent.payer_email,
    'Canonical customer does not match the reviewed payer');
  metadata(customer.metadata, contract, intent.id);
}
async function canonicalCheckout(provider: BillingProvider, contract: Contract, intent: any, checkoutId: string) {
  match(typeof checkoutId === 'string' && checkoutId.startsWith(contract.livemode ? 'cs_live_' : 'cs_test_'), 'Canonical TEST Checkout ID required');
  const checkout = await provider.checkout(checkoutId);
  match(checkout.id === checkoutId && checkout.livemode === contract.livemode && checkout.mode === 'subscription' &&
    objectId(checkout.customer) === intent.customer_id && checkout.currency === contract.currency &&
    checkout.amount_subtotal === contract.amountCents && checkout.amount_total === contract.amountCents,
  'Canonical Checkout Session mismatch');
  metadata(checkout.metadata, contract, intent.id); singleItem(checkout.line_items, contract);
  return checkout;
}
async function finalize(client: PoolClient, intent: any, provider: BillingProvider, event?: Stripe.Event) {
  const contract = requireOperatorContract(intent.reviewed_contract);
  match(intent.contract_sha256 === sha(contract) && intent.id === contract.requestId && intent.org_id === contract.organizationId &&
    intent.payer_user_id === contract.payerUserId && intent.plan_id === contract.planId && intent.account_id === contract.accountId &&
    intent.livemode === contract.livemode, 'Stored reviewed contract changed');
  if (!intent.customer_id || !intent.checkout_id) throw new BillingContractError(503, 'Provider create outcome awaits operator recovery');
  await transaction(client, () => membership(client, contract, intent.payer_email));
  await providerContract(provider, contract);
  await canonicalCustomer(provider, contract, intent, intent.customer_id);
  const checkout = await canonicalCheckout(provider, contract, intent, intent.checkout_id);
  if (checkout.status !== 'complete' || checkout.payment_status !== 'paid') {
    match(!intent.binding_id && checkout.status === 'open' && checkout.subscription === null, 'Checkout is not ready or requires explicit recovery');
    const url = new URL(checkout.url);
    match(url.protocol === 'https:' && url.hostname === 'checkout.stripe.com', 'Hosted checkout URL required');
    await client.query("UPDATE billing_checkout_intents SET state='awaiting_payment',updated_at=NOW() WHERE id=$1", [intent.id]);
    return { intentId: intent.id, state: 'awaiting_payment', checkoutId: intent.checkout_id, checkoutUrl: checkout.url, bindingId: null };
  }
  const subscriptionId = objectId(checkout.subscription);
  match(typeof subscriptionId === 'string' && subscriptionId.startsWith('sub_'), 'Canonical subscription is not yet assigned');
  const subscription = await provider.subscription(subscriptionId);
  match(subscription.id === subscriptionId && subscription.livemode === contract.livemode && objectId(subscription.customer) === intent.customer_id,
    'Canonical subscription ownership mismatch');
  metadata(subscription.metadata, contract, intent.id); singleItem(subscription.items, contract);
  const binding = { org_id: contract.organizationId, payer_user_id: contract.payerUserId, plan_key: contract.planKey,
    customer_id: intent.customer_id, checkout_id: intent.checkout_id, provider_subscription_id: subscriptionId, price_id: contract.priceId };
  // Reuse the accepted identity validator BEFORE any callback can create a binding.
  if (event) eventIdentity(event, binding);
  const bindingId = await transaction(client, async () => {
    await membership(client, contract, intent.payer_email);
    await client.query(`INSERT INTO billing_bindings(org_id,payer_user_id,plan_id,plan_key,account_id,livemode,
      customer_id,checkout_id,provider_subscription_id,product_id,price_id,currency,seats_purchased,checkout_intent_id)
      VALUES ($1,$2,$3,$4,$5,$14,$6,$7,$8,$9,$10,$11,$12,$13) ON CONFLICT(checkout_intent_id) DO NOTHING`,
    [contract.organizationId, contract.payerUserId, contract.planId, contract.planKey, contract.accountId,
      intent.customer_id, intent.checkout_id, subscriptionId, contract.productId, contract.priceId, contract.currency,
      contract.seatsPurchased, intent.id, contract.livemode]);
    const result = await client.query('SELECT * FROM billing_bindings WHERE checkout_intent_id=$1 FOR UPDATE', [intent.id]);
    const b = result.rows[0];
    match(b && b.org_id === contract.organizationId && b.payer_user_id === contract.payerUserId && b.plan_id === contract.planId && b.plan_key === contract.planKey &&
      b.account_id === contract.accountId && b.livemode === contract.livemode && b.customer_id === intent.customer_id &&
      b.checkout_id === intent.checkout_id && b.provider_subscription_id === subscriptionId && b.price_id === contract.priceId &&
      b.product_id === contract.productId && b.currency === contract.currency && b.seats_purchased === contract.seatsPurchased,
    'Existing binding differs from the reviewed intent');
    await client.query("UPDATE billing_checkout_intents SET binding_id=$2,state='bound',updated_at=NOW() WHERE id=$1", [intent.id, b.id]);
    return b.id;
  });
  // Binding is ownership only. Paid state is granted solely by accepted signed
  // fulfillment, never by this operator command or a checkout redirect.
  return { intentId: intent.id, state: 'bound', checkoutId: intent.checkout_id, checkoutUrl: null, bindingId };
}

export async function prepareCheckoutIntent(input: unknown) {
  const contract = requireOperatorContract(input);
  const client = await getPool().connect();
  try {
    await transaction(client, async () => {
      const email = await membership(client, contract);
      await client.query(`INSERT INTO billing_checkout_intents(id,org_id,payer_user_id,plan_id,account_id,livemode,
        reviewed_contract,contract_sha256,payer_email) VALUES ($1,$2,$3,$4,$5,$9,$6,$7,$8) ON CONFLICT DO NOTHING`,
      [contract.requestId, contract.organizationId, contract.payerUserId, contract.planId, contract.accountId, contract, sha(contract), email, contract.livemode]);
      const saved = await load(client, contract.requestId);
      // Concurrent identical inserts can encounter either unique index first.
      // Only this exact request ID plus immutable contract can resume. A different
      // request ID for the same organization still has no row and fails closed.
      match(saved.contract_sha256 === sha(contract) && sha(saved.reviewed_contract) === sha(contract) && saved.payer_email === email &&
        saved.org_id === contract.organizationId && saved.payer_user_id === contract.payerUserId && saved.plan_id === contract.planId &&
        saved.account_id === contract.accountId && saved.livemode === contract.livemode, 'Intent request was changed; new approval is required');
    });
  } finally { client.release(); }
  return locked(contract.requestId, async client => {
    let intent = await load(client, contract.requestId);
    await transaction(client, () => membership(client, contract, intent.payer_email));
    const provider: CheckoutProvider = getCheckoutProvider();
    await providerContract(provider, contract);
    if (!intent.customer_id) {
      await attempt(client, intent, 'customer', contract);
      const customer = await provider.createCustomer({ email: intent.payer_email, metadata: ownership(contract, intent.id) },
        `docuscout:${contract.livemode ? 'live' : 'test'}:${intent.id}:customer:v1`);
      await canonicalCustomer(provider, contract, intent, customer.id);
      await transaction(client, async () => {
        await membership(client, contract, intent.payer_email);
        await client.query('UPDATE billing_checkout_intents SET customer_id=$2,updated_at=NOW() WHERE id=$1', [intent.id, customer.id]);
      });
      intent = await load(client, intent.id);
    }
    await canonicalCustomer(provider, contract, intent, intent.customer_id);
    if (!intent.checkout_id) {
      await attempt(client, intent, 'checkout', contract);
      const session = await provider.createCheckout({ customer: intent.customer_id, mode: 'subscription',
        payment_method_types: ['card'], line_items: [{ price: contract.priceId, quantity: 1 }],
        success_url: `${contract.applicationOrigin}/dashboard?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${contract.applicationOrigin}/profile`, metadata: ownership(contract, intent.id),
        subscription_data: { metadata: ownership(contract, intent.id) } }, `docuscout:${contract.livemode ? 'live' : 'test'}:${intent.id}:checkout:v1`);
      await canonicalCheckout(provider, contract, intent, session.id);
      await transaction(client, async () => {
        await membership(client, contract, intent.payer_email);
        await client.query('UPDATE billing_checkout_intents SET checkout_id=$2,updated_at=NOW() WHERE id=$1', [intent.id, session.id]);
      });
      intent = await load(client, intent.id);
    }
    return finalize(client, intent, provider);
  });
}

export async function fulfillPreparedCheckoutEvent(event: Stripe.Event) {
  try { return await fulfillBillingEvent(event); }
  catch (error) {
    if (!(error instanceof BillingContractError) || error.code !== 'BINDING_REQUIRED' ||
        (process.env.DOCUSCOUT_CHECKOUT_INTENTS !== 'operator-test-v1' && !authenticatedBilling())) throw error;
    // Signature, API version, event type/account/mode and basic identity have
    // already passed the accepted handler. This fallback performs reads only.
    const object: any = event.data.object;
    const intentHint = object.metadata?.billingIntentId;
    if (intentHint !== undefined) match(z.string().uuid().safeParse(intentHint).success, 'Invalid checkout intent reference');
    const result = await getPool().query(`SELECT id FROM billing_checkout_intents WHERE account_id=$1 AND livemode=$4
      AND (($2::uuid IS NOT NULL AND id=$2) OR ($2::uuid IS NULL AND customer_id=$3))`,
    [requireBillingContract(), intentHint || null, objectId(object.customer), billingLiveMode()]);
    if (result.rows.length !== 1) throw error;
    await locked(result.rows[0].id, async client => {
      const intent = await load(client, result.rows[0].id);
      const prepared = await finalize(client, intent, getBillingProvider(), event);
      if (!prepared.bindingId) throw new BillingContractError(503, 'Checkout has not completed; no binding or paid state granted');
    });
    return fulfillBillingEvent(event);
  }
}
