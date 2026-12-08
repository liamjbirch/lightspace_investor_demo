import { Request, Response, NextFunction } from 'express';
import { authenticatedBilling, BillingContractError } from '../services/billingContract';
import { requirePaidAccess } from '../services/billingAccess';

// Read-only quote history stays available. This policy is opt-in together with
// authenticated billing, and requires explicit reconciliation of older tenants.
export async function paidQuoteAccess(req: Request, res: Response, next: NextFunction) {
  if (!authenticatedBilling() || ['GET','HEAD','OPTIONS'].includes(req.method)) return next();
  try { await requirePaidAccess(req.user!); next(); }
  catch (error) { res.status(error instanceof BillingContractError ? error.status : 503)
    .json({ error: error instanceof BillingContractError ? error.message : 'Paid access verification unavailable' }); }
}
