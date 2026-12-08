import { PoolClient } from 'pg';
import { z } from 'zod';
import { getPool } from '../config/database';
import { authenticatedBilling, BillingContractError } from './billingContract';
import { billingOffer } from './billingConfiguration';
import { prepareCheckoutIntent } from './billingCheckoutIntents';
import { readBillingSubscription } from './billingFulfillment';
import { getCheckoutProvider } from './billingCheckoutProvider';

type User = { id: string; organizationId?: string };
const ensure = (value: unknown, message: string, status = 409) => { if (!value) throw new BillingContractError(status, message); };
const id = (x: any) => typeof x === 'string' ? x : x?.id;

export async function enrollment(user: User, payer = false, client = getPool() as any) {
  const offer = billingOffer();
  const result = await client.query(`SELECT e.* FROM billing_enrollments e
    JOIN users u ON u.org_id=e.org_id AND u.id=$1 AND u.status='active'
    JOIN organizations o ON o.id=e.org_id AND o.status IN ('active','trial')
    JOIN users payer ON payer.id=e.payer_user_id AND payer.org_id=e.org_id AND payer.status='active'
    JOIN plans p ON p.id=e.plan_id AND p.price_cents=$7 AND p.seat_limit=$8 AND p.billing_interval=$9
    WHERE e.org_id=$2 AND e.account_id=$3 AND e.livemode=$4 AND e.plan_id=$5 AND e.policy_reference=$6`,
  [user.id, user.organizationId, offer.accountId, offer.livemode, offer.planId, offer.policyReference,offer.amountCents,offer.seatsPurchased,offer.billingInterval]);
  ensure(result.rows.length === 1, 'Billing enrollment requires reconciliation', 403);
  const row = result.rows[0];
  ensure(!payer || row.payer_user_id === user.id, 'Only the assigned billing payer may manage billing', 403);
  return { row, offer };
}

// Called inside the original signup transaction. Only the creator of a NEW
// organization is assigned; existing organizations require explicit reconciliation.
export async function enrollNewOrganization(client: PoolClient, org: string, user: string) {
  if (!authenticatedBilling()) return;
  const offer = billingOffer();
  const plan = await client.query('SELECT price_cents,billing_interval,seat_limit FROM plans WHERE id=$1 FOR SHARE', [offer.planId]);
  ensure(plan.rows[0]?.price_cents === offer.amountCents && plan.rows[0]?.billing_interval === offer.billingInterval &&
    plan.rows[0]?.seat_limit === offer.seatsPurchased, 'Configured original plan is unavailable', 503);
  await client.query(`INSERT INTO billing_enrollments(org_id,payer_user_id,account_id,livemode,plan_id,policy_reference,enrollment_reference)
    VALUES ($1,$2,$3,$4,$5,$6,'new-organization-signup')`, [org,user,offer.accountId,offer.livemode,offer.planId,offer.policyReference]);
  await client.query('INSERT INTO billing_seats(org_id,user_id,slot) VALUES ($1,$2,1)', [org,user]);
}

export async function authenticatedCheckout(user: User, body: unknown) {
  ensure(z.object({ plan: z.literal('professional') }).strict().safeParse(body).success, 'Only the configured Professional offer is supported', 400);
  const { row, offer } = await enrollment(user, true);
  return prepareCheckoutIntent({ version: 'authenticated-v1', requestId: row.intent_id,
    operatorApprovalReference: row.enrollment_reference, sellerLegalName: offer.sellerLegalName,
    merchantIdentityEvidenceReference: offer.evidenceReference, accountId: offer.accountId, livemode: offer.livemode,
    apiVersion: '2023-10-16', organizationId: row.org_id, payerUserId: row.payer_user_id,
    planId: offer.planId, planKey: offer.planKey, productId: offer.productId, priceId: offer.priceId,
    currency: offer.currency, amountCents: offer.amountCents, billingInterval: offer.billingInterval,
    seatsPurchased: offer.seatsPurchased, applicationOrigin: offer.applicationOrigin,
    recoveryWindowSeconds: offer.recoveryWindowSeconds, publicCheckoutApproved: false, portalApproved: false,
    liveApproved: false, paidFeaturePolicyApproved: false, commercialPolicyReference: offer.policyReference });
}

export async function authenticatedPortal(user: User) {
  const { row, offer } = await enrollment(user, true);
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT org_id FROM billing_enrollments WHERE org_id=$1 FOR UPDATE', [row.org_id]);
    await enrollment(user, true, client);
    const result = await client.query(`SELECT * FROM billing_bindings WHERE org_id=$1 AND payer_user_id=$2 AND account_id=$3
      AND livemode=$4 AND checkout_intent_id=$5 FOR SHARE`, [row.org_id,user.id,offer.accountId,offer.livemode,row.intent_id]);
    ensure(result.rows.length === 1, 'Verified billing ownership required');
    const binding = result.rows[0], provider = getCheckoutProvider();
    const account = await provider.account(), customer = await provider.customer(binding.customer_id);
    const sub = await provider.subscription(binding.provider_subscription_id);
    ensure(account.id === offer.accountId && account.company?.name === offer.sellerLegalName && !customer.deleted &&
      customer.id === binding.customer_id && customer.livemode === offer.livemode && customer.metadata?.organizationId === row.org_id &&
      customer.metadata?.userId === user.id && sub.id === binding.provider_subscription_id &&
      sub.livemode === offer.livemode && id(sub.customer) === binding.customer_id && sub.metadata?.organizationId === row.org_id &&
      sub.metadata?.userId === user.id, 'Canonical portal ownership mismatch');
    const config = await provider.portalConfiguration(offer.portalConfigurationId);
    ensure(config.id === offer.portalConfigurationId && config.active === true && config.livemode === offer.livemode &&
      config.features?.subscription_cancel?.enabled === true && config.features.subscription_cancel.mode === 'at_period_end' &&
      config.features?.subscription_update?.enabled === false, 'Dedicated fixed-plan portal configuration required');
    const session = await provider.createPortal({ customer: binding.customer_id, configuration: offer.portalConfigurationId,
      return_url: `${offer.applicationOrigin}/profile` });
    const url = new URL(session.url);
    ensure(session.customer === binding.customer_id && id(session.configuration) === offer.portalConfigurationId &&
      session.livemode === offer.livemode && url.protocol === 'https:' && url.hostname === 'billing.stripe.com', 'Canonical portal session mismatch');
    await client.query('COMMIT');
    return session.url;
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}

export async function replaceBillingSeats(user: User, input: unknown) {
  const parsed = z.object({ userIds: z.array(z.string().uuid()).min(1).max(100) }).strict().safeParse(input);
  ensure(parsed.success, 'Explicit seat user IDs required', 400);
  const users = parsed.data!.userIds;
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const { row, offer } = await enrollment(user, true, client);
    await client.query('SELECT org_id FROM billing_enrollments WHERE org_id=$1 FOR UPDATE', [row.org_id]);
    await enrollment(user, true, client);
    ensure(new Set(users).size === users.length && users.length <= offer.seatsPurchased && users.includes(user.id), 'Seat limit or payer seat violated');
    const members = await client.query("SELECT id FROM users WHERE org_id=$1 AND id=ANY($2::uuid[]) AND status='active' FOR SHARE", [row.org_id,users]);
    ensure(members.rows.length === users.length, 'Seats require active members of this organization');
    await client.query('DELETE FROM billing_seats WHERE org_id=$1', [row.org_id]);
    for (const [i,member] of users.entries()) await client.query('INSERT INTO billing_seats(org_id,user_id,slot) VALUES ($1,$2,$3)', [row.org_id,member,i+1]);
    await client.query('COMMIT'); return { seats: users.length, limit: offer.seatsPurchased };
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}

export async function billingSeatMembers(user: User) {
  const { row, offer } = await enrollment(user, true);
  const members = await getPool().query(`SELECT u.id,u.name,u.email,(s.user_id IS NOT NULL) AS assigned FROM users u
    LEFT JOIN billing_seats s ON s.org_id=u.org_id AND s.user_id=u.id
    WHERE u.org_id=$1 AND u.status='active' ORDER BY u.name,u.id`, [row.org_id]);
  return { members: members.rows, payerId: row.payer_user_id, limit: offer.seatsPurchased };
}

export async function requirePaidAccess(user: User) {
  const { row, offer } = await enrollment(user);
  const seats = await getPool().query(`SELECT s.user_id,s.slot FROM billing_seats s JOIN users u ON u.id=s.user_id AND u.org_id=s.org_id
    AND u.status='active' WHERE s.org_id=$1`, [row.org_id]);
  ensure(seats.rows.length <= offer.seatsPurchased && seats.rows.every((s: any) => s.slot <= offer.seatsPurchased) &&
    seats.rows.some((s: any) => s.user_id === user.id), 'A purchased seat is required', 403);
  const subscription = await readBillingSubscription(user);
  ensure(subscription.plan === offer.planKey && subscription.status === 'active', 'An active paid subscription is required', 402);
  return subscription;
}
