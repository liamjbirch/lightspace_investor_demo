import { createHash } from 'node:crypto';
import Stripe from 'stripe';
import { getPool } from '../config/database';
import { BILLING_API_VERSION, BillingProvider, getBillingProvider } from './billingProvider';

import { BillingContractError, requireBillingContract, billingLiveMode, authenticatedBilling } from './billingContract';
export { BillingContractError, requireBillingContract } from './billingContract';
const requireMatch = (condition: unknown, message = 'Billing binding mismatch') => {
  if (!condition) throw new BillingContractError(409, message);
};
const id = (value: any): string | undefined => typeof value === 'string' ? value : value?.id;
const supported = new Set(['checkout.session.completed', 'customer.subscription.created',
  'customer.subscription.updated', 'customer.subscription.deleted', 'invoice.payment_succeeded',
  'invoice.paid', 'invoice.payment_failed', 'charge.refunded']);

function metadata(value: any, binding: any, required = false) {
  const fields = { organizationId: binding.org_id, userId: binding.payer_user_id, plan: binding.plan_key };
  for (const [key, expected] of Object.entries(fields)) {
    if (required || value?.[key] !== undefined) requireMatch(value?.[key] === expected, 'Billing ownership mismatch');
  }
}
function oneItem(list: any) {
  requireMatch(list && list.has_more === false && Array.isArray(list.data) && list.data.length === 1,
    'Complete single-item billing contract required');
  return list.data[0];
}
function expectedItem(item: any, binding: any) {
  requireMatch(id(item?.price) === binding.price_id && item.quantity === 1, 'Billing price or quantity mismatch');
}
export function eventIdentity(event: Stripe.Event, binding: any) {
  const object: any = event.data.object;
  requireMatch(id(object.customer) === binding.customer_id, 'Billing customer mismatch');
  metadata(object.metadata, binding);
  if (event.type.startsWith('checkout.')) {
    requireMatch(object.object === 'checkout.session' && object.id === binding.checkout_id &&
      object.mode === 'subscription' && object.status === 'complete' && object.payment_status === 'paid' &&
      id(object.subscription) === binding.provider_subscription_id, 'Paid bound subscription checkout required');
  } else if (event.type.startsWith('customer.subscription.')) {
    requireMatch(object.object === 'subscription' && object.id === binding.provider_subscription_id);
    expectedItem(oneItem(object.items), binding);
  } else if (event.type === 'charge.refunded') {
    requireMatch(object.object === 'charge' && typeof id(object.invoice) === 'string', 'Refund invoice identity required');
  } else {
    requireMatch(object.object === 'invoice' && id(object.subscription) === binding.provider_subscription_id);
    expectedItem(oneItem(object.lines), binding);
  }
  requireMatch(object.livemode === billingLiveMode(), 'Billing mode mismatch');
}

async function canonical(provider: BillingProvider, binding: any) {
  // Called AFTER the binding row lock. Concurrent deliveries cannot read an old
  // provider snapshot and commit it after a newer delivery's revocation.
  const account = await provider.account();
  requireMatch(account.id === binding.account_id, 'Billing seller account mismatch');
  const customer = await provider.customer(binding.customer_id);
  requireMatch(customer.id === binding.customer_id && !customer.deleted && customer.livemode === billingLiveMode());
  metadata(customer.metadata, binding, true);
  const checkout = await provider.checkout(binding.checkout_id);
  const subscription = await provider.subscription(binding.provider_subscription_id);
  const price = await provider.price(binding.price_id);
  requireMatch(checkout.id === binding.checkout_id && checkout.livemode === billingLiveMode() && checkout.mode === 'subscription' &&
    checkout.status === 'complete' && id(checkout.customer) === binding.customer_id &&
    id(checkout.subscription) === binding.provider_subscription_id);
  metadata(checkout.metadata, binding, true);
  expectedItem(oneItem(checkout.line_items), binding);
  requireMatch(subscription.id === binding.provider_subscription_id && subscription.livemode === billingLiveMode() &&
    id(subscription.customer) === binding.customer_id);
  metadata(subscription.metadata, binding, true);
  expectedItem(oneItem(subscription.items), binding);
  requireMatch(price.id === binding.price_id && price.livemode === billingLiveMode() && price.active === true &&
    price.product?.id === binding.product_id && price.product?.active === true && price.product?.livemode === billingLiveMode() &&
    price.type === 'recurring' && price.recurring?.usage_type === 'licensed' && price.recurring.interval_count === 1 &&
    price.recurring.interval === ({ monthly: 'month', annual: 'year' }[binding.billing_interval]) &&
    price.currency === binding.currency && price.unit_amount === binding.price_cents &&
    Number.isSafeInteger(binding.price_cents) && binding.price_cents > 0 &&
    (binding.seat_limit === null || binding.seats_purchased === binding.seat_limit), 'Billing plan mapping mismatch');
  requireMatch(checkout.currency === binding.currency && checkout.amount_subtotal === binding.price_cents &&
    checkout.amount_total === binding.price_cents, 'Unreviewed checkout amount, discount or tax');
  const periodStart = subscription.current_period_start;
  const periodEnd = subscription.current_period_end;
  requireMatch(Number.isSafeInteger(periodStart) && Number.isSafeInteger(periodEnd) && periodEnd > periodStart &&
    Number.isSafeInteger(subscription.start_date) && subscription.start_date <= periodStart);
  const cancelAt = subscription.cancel_at;
  requireMatch(cancelAt === null || Number.isSafeInteger(cancelAt));
  requireMatch(typeof subscription.cancel_at_period_end === 'boolean');
  if (binding.terminal_cancelled) requireMatch(subscription.status === 'canceled', 'Cancelled subscription cannot be restored');
  if (subscription.status === 'canceled') return { status: 'cancelled', periodEnd, cancelAt, subscription };

  const invoice = subscription.latest_invoice;
  requireMatch(invoice && typeof invoice === 'object' && invoice.object === 'invoice' && invoice.livemode === billingLiveMode() &&
    id(invoice.subscription) === binding.provider_subscription_id && id(invoice.customer) === binding.customer_id &&
    invoice.currency === binding.currency && invoice.total === binding.price_cents, 'Canonical invoice mismatch');
  const line = oneItem(invoice.lines);
  expectedItem(line, binding);
  requireMatch(line.period?.start === periodStart && line.period?.end === periodEnd, 'Invoice does not cover subscription period');
  if (subscription.status === 'past_due' || subscription.status === 'unpaid') {
    return { status: 'past_due', periodEnd, cancelAt, subscription };
  }
  if (subscription.status === 'active') {
    if (authenticatedBilling()) {
      requireMatch(provider.charge && typeof id(invoice.charge) === 'string', 'Paid invoice charge required');
      const charge = await provider.charge!(id(invoice.charge)!);
      requireMatch(charge.id === id(invoice.charge) && charge.livemode === billingLiveMode() &&
        id(charge.invoice) === invoice.id && id(charge.customer) === binding.customer_id && charge.paid === true &&
        charge.currency === binding.currency && charge.amount === binding.price_cents && charge.amount_captured === binding.price_cents &&
        Number.isSafeInteger(charge.amount_refunded) && charge.amount_refunded >= 0 && charge.amount_refunded <= charge.amount_captured,
      'Canonical paid charge mismatch');
      // Current-period full refunds revoke access. Partial refunds retain the paid
      // period. A later paid invoice can establish a new period. Never cancel or
      // refund at the provider from a webhook.
      if (charge.amount_refunded === charge.amount_captured || charge.disputed === true) {
        return { status: 'expired', periodEnd, cancelAt, subscription };
      }
    }
    requireMatch(checkout.payment_status === 'paid' && invoice.status === 'paid' && invoice.paid === true &&
      invoice.amount_paid === binding.price_cents && invoice.amount_remaining === 0, 'Paid canonical invoice required');
    return { status: Math.min(periodEnd, cancelAt ?? periodEnd) > Date.now() / 1000 ? 'active' : 'expired', periodEnd, cancelAt, subscription };
  }
  requireMatch(['incomplete', 'incomplete_expired', 'trialing', 'paused'].includes(subscription.status), 'Unsupported subscription state');
  return { status: 'expired', periodEnd, cancelAt, subscription };
}

export async function fulfillBillingEvent(event: Stripe.Event) {
  if (!supported.has(event.type) || (event.type === 'charge.refunded' && !authenticatedBilling())) return { outcome: 'ignored' };
  const accountId = requireBillingContract();
  requireMatch(event.livemode === billingLiveMode() && (!event.account || event.account === accountId), 'Billing mode or account mismatch');
  requireMatch(event.api_version === BILLING_API_VERSION && /^evt_/.test(event.id), 'Unsupported billing event contract');
  const object: any = event.data.object;
  const checkoutEvent = event.type.startsWith('checkout.');
  let eventSubscriptionId = event.type.startsWith('customer.subscription.') ? object.id : id(object.subscription);
  if (event.type === 'charge.refunded') {
    requireMatch(authenticatedBilling(), 'Refund processing requires authenticated billing');
    const provider = getBillingProvider();
    requireMatch(provider.invoice && provider.charge && typeof id(object.invoice) === 'string');
    const invoice = await provider.invoice!(id(object.invoice)!);
    const charge = await provider.charge!(object.id);
    requireMatch(invoice.id === id(object.invoice) && invoice.livemode === billingLiveMode() &&
      id(invoice.customer) === id(object.customer) && id(invoice.charge) === object.id &&
      charge.id === object.id && charge.livemode === billingLiveMode() && id(charge.customer) === id(object.customer) &&
      id(charge.invoice) === invoice.id, 'Canonical refund association mismatch');
    eventSubscriptionId = id(invoice.subscription);
  }
  requireMatch(typeof object.id === 'string' && typeof eventSubscriptionId === 'string');
  const digest = createHash('sha256').update(JSON.stringify(event)).digest('hex');
  const client = await getPool().connect();
  let savepoint = false;
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(`SELECT b.*, p.price_cents, p.seat_limit, p.billing_interval
      FROM billing_bindings b JOIN plans p ON p.id=b.plan_id
      JOIN users u ON u.id=b.payer_user_id AND u.org_id=b.org_id AND u.status='active'
      JOIN organizations o ON o.id=b.org_id AND o.status IN ('active','trial')
      WHERE b.account_id=$1 AND b.livemode=$4 AND b.provider_subscription_id=$2
        AND ($3::text IS NULL OR b.checkout_id=$3) FOR UPDATE OF b`,
    [accountId, eventSubscriptionId, checkoutEvent ? object.id : null, billingLiveMode()]);
    if (rows.length !== 1) throw new BillingContractError(409, 'No verified billing binding', 'BINDING_REQUIRED');
    const binding = rows[0];
    eventIdentity(event, binding);
    const prior = await client.query(`SELECT payload_sha256 FROM billing_fulfillment_events
      WHERE account_id=$1 AND livemode=$3 AND event_id=$2`, [accountId, event.id, billingLiveMode()]);
    if (prior.rows.length) {
      requireMatch(prior.rows[0].payload_sha256 === digest, 'Event ID payload conflict');
      await client.query('COMMIT');
      return { outcome: 'duplicate' };
    }
    // Persist an unresolved read state if canonical validation fails. Do not
    // acknowledge/consume the event; a legitimate retry can complete fulfillment.
    await client.query('UPDATE billing_bindings SET reconciliation_required=true WHERE id=$1', [binding.id]);
    await client.query('SAVEPOINT fulfillment');
    savepoint = true;
    const snapshot = await canonical(getBillingProvider(), binding);
    let subscriptionId = binding.subscription_id;
    if (subscriptionId) {
      const update = await client.query(`UPDATE subscriptions SET status=$1, next_billing_at=to_timestamp($2),
        updated_at=NOW() WHERE id=$3 AND org_id=$4 AND plan_id=$5 AND external_billing_id=$6
          AND amount_cents=$7 AND seats_purchased=$8 RETURNING id`,
      [snapshot.status, snapshot.periodEnd, subscriptionId, binding.org_id, binding.plan_id,
        binding.provider_subscription_id, binding.price_cents, binding.seats_purchased]);
      requireMatch(update.rowCount === 1, 'Original subscription binding changed');
    } else {
      const existing = await client.query('SELECT id FROM subscriptions WHERE external_billing_id=$1 OR org_id=$2',
        [binding.provider_subscription_id, binding.org_id]);
      requireMatch(existing.rowCount === 0, 'Existing subscription requires explicit reconciliation');
      const inserted = await client.query(`INSERT INTO subscriptions
        (org_id,plan_id,status,seats_purchased,started_at,next_billing_at,amount_cents,external_billing_id)
        VALUES ($1,$2,$3,$4,to_timestamp($5),to_timestamp($6),$7,$8) RETURNING id`,
      [binding.org_id, binding.plan_id, snapshot.status, binding.seats_purchased,
        snapshot.subscription.start_date, snapshot.periodEnd, binding.price_cents, binding.provider_subscription_id]);
      subscriptionId = inserted.rows[0].id;
    }
    await client.query(`UPDATE billing_bindings SET subscription_id=$2, reconciliation_required=false,
      terminal_cancelled=terminal_cancelled OR $3, cancel_at_period_end=$4, cancel_at=to_timestamp($5), verified_at=NOW()
      WHERE id=$1`, [binding.id, subscriptionId, snapshot.status === 'cancelled',
      snapshot.subscription.cancel_at_period_end, snapshot.cancelAt]);
    await client.query(`INSERT INTO billing_fulfillment_events
      (account_id,livemode,event_id,binding_id,event_type,object_id,payload_sha256,projected_status)
      VALUES ($1,$8,$2,$3,$4,$5,$6,$7)`, [accountId, event.id, binding.id, event.type, object.id, digest, snapshot.status, billingLiveMode()]);
    await client.query('COMMIT');
    return { outcome: 'persisted', status: snapshot.status };
  } catch (error) {
    try {
      if (savepoint) { await client.query('ROLLBACK TO SAVEPOINT fulfillment'); await client.query('COMMIT'); }
      else await client.query('ROLLBACK');
    } catch { /* A failed connection cannot acknowledge fulfillment; caller returns failure. */ }
    throw error;
  } finally { client.release(); }
}

export async function readBillingSubscription(user: { id: string; organizationId?: string }) {
  const accountId = requireBillingContract();
  const result = await getPool().query(`SELECT b.id AS binding_id, b.reconciliation_required, b.plan_key,
    b.cancel_at_period_end, b.cancel_at, s.status, s.next_billing_at
    FROM users u JOIN organizations o ON o.id=u.org_id AND o.status IN ('active','trial')
    LEFT JOIN billing_bindings b ON b.org_id=u.org_id AND b.account_id=$3 AND b.livemode=$4
    LEFT JOIN subscriptions s ON s.id=b.subscription_id AND s.org_id=u.org_id AND s.plan_id=b.plan_id
      AND s.external_billing_id=b.provider_subscription_id
    WHERE u.id=$1 AND u.org_id=$2 AND u.status='active'`, [user.id, user.organizationId, accountId, billingLiveMode()]);
  requireMatch(result.rows.length === 1, 'Billing organization membership mismatch');
  const row = result.rows[0];
  if (row.binding_id && (row.reconciliation_required || !row.status)) {
    throw new BillingContractError(503, 'Billing reconciliation is pending');
  }
  const expires = Math.min(row.next_billing_at?.getTime() || 0, row.cancel_at?.getTime() ?? Infinity);
  const active = row.status === 'active' && expires > Date.now();
  return { plan: active ? row.plan_key : 'free', status: active ? 'active' : row.status === 'active' ? 'expired' : row.status || 'active',
    currentPeriodEnd: row.next_billing_at?.toISOString() || null,
    cancelAtPeriodEnd: row.cancel_at_period_end || false, cancelAt: row.cancel_at?.toISOString() || null };
}
