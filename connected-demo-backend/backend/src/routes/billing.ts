/** Original billing boundary plus durable, explicitly bound TEST fulfillment. */
import { Router, Request, Response } from 'express';
import Stripe from 'stripe';
import { authenticate } from '../middleware/auth';
import { logger } from '../utils/logger';
import { BillingContractError, readBillingSubscription } from '../services/billingFulfillment';
import { fulfillPreparedCheckoutEvent } from '../services/billingCheckoutIntents';
import { BILLING_API_VERSION } from '../services/billingProvider';
import { authenticatedBilling } from '../services/billingContract';
import { billingOffer } from '../services/billingConfiguration';
import { authenticatedCheckout, authenticatedPortal, replaceBillingSeats, requirePaidAccess, billingSeatMembers, enrollment } from '../services/billingAccess';

const router = Router();
export const billingWebhookRouter = Router();
const stripe = process.env.STRIPE_SECRET_KEY
  ? new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: BILLING_API_VERSION }) : null;

router.use(authenticate);
router.use((_req, res, next) => {
  if (!stripe) return res.status(503).json({ error: 'Billing is not configured' });
  next();
});

// The original endpoints created a new customer every time and located portal
// customers by email. No original seller/payer/plan binding exists to authorize
// those writes. Keep activation closed until that separate contract is accepted.
router.use((req, res, next) => {
  if (!authenticatedBilling() || !['POST','PUT','PATCH','DELETE'].includes(req.method)) return next();
  try {
    // Also protect cookie authentication from cross-origin purchase/portal actions.
    if (req.headers.origin !== billingOffer().applicationOrigin) return res.status(403).json({ error: 'Billing origin mismatch' });
    next();
  } catch (error) { res.status(error instanceof BillingContractError ? error.status : 503).json({ error: 'Billing is unavailable' }); }
});
router.post('/create-checkout-session', async (req, res) => {
  try {
    if (!authenticatedBilling()) throw new BillingContractError(503, 'Checkout requires verified billing ownership');
    const result = await authenticatedCheckout(req.user!, req.body);
    res.json({ success: true, url: result.checkoutUrl, state: result.state });
  } catch (error) { res.status(error instanceof BillingContractError ? error.status : 503)
    .json({ error: error instanceof BillingContractError ? error.message : 'Checkout is unavailable; retry the same purchase' }); }
});
router.post('/create-portal-session', async (req, res) => {
  try {
    if (!authenticatedBilling()) throw new BillingContractError(503, 'Portal requires verified billing ownership');
    res.json({ success: true, url: await authenticatedPortal(req.user!) });
  } catch (error) { res.status(error instanceof BillingContractError ? error.status : 503)
    .json({ error: error instanceof BillingContractError ? error.message : 'Billing portal is unavailable' }); }
});
router.put('/seats', async (req, res) => {
  try { res.json({ success: true, ...await replaceBillingSeats(req.user!, req.body) }); }
  catch (error) { res.status(error instanceof BillingContractError ? error.status : 503)
    .json({ error: error instanceof BillingContractError ? error.message : 'Seat management unavailable' }); }
});
router.get('/access', async (req, res) => {
  try { res.json({ success: true, ...await requirePaidAccess(req.user!) }); }
  catch (error) { res.status(error instanceof BillingContractError ? error.status : 503)
    .json({ error: error instanceof BillingContractError ? error.message : 'Paid access unavailable' }); }
});
router.get('/seats', async (req, res) => {
  try { res.json({ success: true, ...await billingSeatMembers(req.user!) }); }
  catch (error) { res.status(error instanceof BillingContractError ? error.status : 503).json({ error: 'Billing seat management unavailable' }); }
});
router.get('/offer', async (req, res) => {
  try {
    const { row, offer } = await enrollment(req.user!);
    const binding = await import('../config/database').then(m => m.getPool().query(
      'SELECT id FROM billing_bindings WHERE org_id=$1 AND account_id=$2 AND livemode=$3', [row.org_id,offer.accountId,offer.livemode]));
    res.json({ success: true, offer: { plan: offer.planKey, amountCents: offer.amountCents, currency: offer.currency,
      seats: offer.seatsPurchased, seller: offer.sellerLegalName, testMode: !offer.livemode,
      canManage: row.payer_user_id === req.user!.id, hasPurchase: binding.rows.length === 1 } });
  } catch (error) { res.status(error instanceof BillingContractError ? error.status : 503).json({ error: 'Billing offer unavailable' }); }
});
router.get('/subscription', async (req: Request, res: Response) => {
  try {
    res.json({ success: true, subscription: await readBillingSubscription(req.user!) });
  } catch (error) {
    res.status(error instanceof BillingContractError ? error.status : 503)
      .json({ error: error instanceof BillingContractError ? error.message : 'Billing state is unavailable' });
  }
});

billingWebhookRouter.post('/webhook', async (req: Request & { rawBody?: string }, res: Response) => {
  if (!stripe) return res.status(503).json({ error: 'Billing is not configured' });
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) return res.status(500).send('Webhook secret not configured');
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(req.rawBody, req.headers['stripe-signature'] as string, webhookSecret);
  } catch (error) {
    return res.status(400).send(`Webhook Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
  try {
    const result = await fulfillPreparedCheckoutEvent(event);
    return res.json({ received: true, ...result });
  } catch (error) {
    logger.error('Billing fulfillment failed', { type: event.type,
      status: error instanceof BillingContractError ? error.status : 503 });
    // A failed write/read is retriable. Never acknowledge a lost entitlement.
    return res.status(error instanceof BillingContractError ? error.status : 503)
      .json({ error: error instanceof BillingContractError ? error.message : 'Billing fulfillment unavailable' });
  }
});
export default router;
