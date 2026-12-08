import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { getPool } from '../config/database';
import { db } from './databaseService';

// An opt-in restriction on the original app, never a payment-provider enable flag.
export class PrivatePilotError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
function requirePilot(value: unknown, message: string, status = 403): asserts value {
  if (!value) throw new PrivatePilotError(status, message);
}
export function privatePilotConfiguration() {
  const id = process.env.DOCUSCOUT_PRIVATE_PILOT_ENROLLMENT_ID;
  if ([id, process.env.DOCUSCOUT_PRIVATE_PILOT_CURRENCY,
    process.env.DOCUSCOUT_PRIVATE_PILOT_CATALOG_AUTHORIZATION].every(value => value === undefined)) return null;
  return z.object({
    id: z.string().uuid(), currency: z.string().regex(/^[A-Z]{3}$/),
    catalogAuthorization: z.string().trim().min(1).max(500),
  }).parse({ id, currency: process.env.DOCUSCOUT_PRIVATE_PILOT_CURRENCY,
    catalogAuthorization: process.env.DOCUSCOUT_PRIVATE_PILOT_CATALOG_AUTHORIZATION });
}

export function privatePilotFailure(res: Response, error: unknown) {
  res.status(error instanceof PrivatePilotError ? error.status : 503).json({
    error: error instanceof PrivatePilotError ? error.message : 'Private pilot verification unavailable',
  });
}

// Express matches literal routes without case sensitivity by default.
const policyPath = (req: Request) => req.path.toLowerCase().replace(/\/+$/, '') || '/';

// Applied before every original API route, including public signup and integrations.
export function privatePilotSurface(req: Request, res: Response, next: NextFunction) {
  try {
    if (!privatePilotConfiguration()) return next();
    const path = policyPath(req);
    const allowed = path === '/health' ||
      /^\/auth\/(login|refresh|logout|me|change-password)$/.test(path) ||
      path === '/user/me' || /^\/(products|quotes|lightspace-native)(\/|$)/.test(path);
    requirePilot(allowed, 'This private pilot is available only to its assigned participants');
    next();
  } catch (error) { privatePilotFailure(res, error); }
}

export async function privatePilotParticipant(req: Request, res: Response, next: NextFunction) {
  try {
    const config = privatePilotConfiguration();
    if (!config) return next();
    const path = policyPath(req);
    const result = await getPool().query(`SELECT e.*, u.id AS actor_id FROM native_payments.enrollments e
      JOIN users p ON p.id=e.provider_user_id AND p.org_id=e.seller_org_id AND p.status='active'
      JOIN users b ON b.id=e.buyer_user_id AND b.org_id=e.buyer_org_id AND b.status='active'
      JOIN organizations s ON s.id=e.seller_org_id AND s.status='active'
      JOIN organizations t ON t.id=e.buyer_org_id AND t.status='active'
      JOIN customers c ON c.id=e.customer_id AND c.org_id=e.seller_org_id
      JOIN users u ON u.id IN (e.provider_user_id,e.buyer_user_id)
      WHERE e.id=$1 AND e.active=true AND u.id=$2 AND u.org_id=$3 AND LOWER(u.email)=LOWER($4)`,
    [config.id, req.user?.id, req.user?.organizationId, req.user?.email]);
    requirePilot(result.rowCount === 1, 'Private pilot participant unavailable');
    const enrollment = result.rows[0];
    if (/^\/(products|quotes)(\/|$)/.test(path)) {
      requirePilot(req.user?.id === enrollment.provider_user_id, 'Only the assigned provider can prepare the catalog and quote');
      requirePilot(path !== '/quotes/test', 'Test quotes are unavailable in the private pilot');
      if (req.method === 'POST' && path === '/quotes') {
        requirePilot(req.body.customerId === enrollment.customer_id, 'Use the enrolled customer', 400);
        requirePilot(Array.isArray(req.body.lineItems) && req.body.lineItems.length >= 1 && req.body.lineItems.length <= 10,
          'The pilot allows one to ten quote lines', 400);
        requirePilot((req.body.currency || 'USD') === config.currency, 'Use the enrolled pilot currency', 400);
        const ids = req.body.lineItems.map((line: { productId?: string }) => line.productId);
        const catalog = await getPool().query('SELECT id::text AS id FROM products WHERE org_id=$1 AND id::text=ANY($2::text[])',
          [enrollment.seller_org_id, ids]);
        requirePilot(ids.every((id: unknown) => typeof id === 'string' && catalog.rows.some(p => p.id === id)),
          'Quote lines must use the enrolled catalog', 400);
      }
      if (/^\/products(\/|$)/.test(path)) {
        requirePilot(['GET', 'HEAD'].includes(req.method) ||
          (req.method === 'POST' && /^\/products(?:\/bulk)?$/.test(path)),
        'Use the reviewed catalog import to update pilot products');
      }
    }
    if (req.method === 'POST' && /^\/lightspace-native\/orders\/[^/]+\/(issue|correction-proposal)$/.test(path)) {
      const quote = await getPool().query(`SELECT v.currency FROM quotes q JOIN quote_versions v ON v.id=q.current_version_id
        WHERE q.id::text=$1 AND q.org_id=$2 AND q.customer_id=$3`,
      [req.body.quoteId, enrollment.seller_org_id, enrollment.customer_id]);
      requirePilot(quote.rowCount === 1 && quote.rows[0].currency === config.currency, 'Use the enrolled pilot quote and currency', 400);
    }
    res.locals.privatePilot = { ...config, enrollment, userId: req.user!.id };
    next();
  } catch (error) { privatePilotFailure(res, error); }
}

const decimal = z.preprocess(x => typeof x === 'string' && x.trim() ? Number(x) : x,
  z.number().finite().nonnegative().max(10000000));
const product = z.object({
  sku: z.string().trim().min(1).max(100), name: z.string().trim().min(1).max(255),
  category: z.string().trim().max(255).default(''), description: z.string().max(4000).default(''),
  listPrice: decimal, costPrice: decimal,
  stock: z.preprocess(x => x === undefined ? 0 : Number(x), z.number().int().nonnegative().max(1000000000)),
  active: z.boolean().default(true),
});

// The original persistence service is reused with a caller-owned transaction.
// The organization lock serializes imports, so two valid batches cannot exceed 50.
export async function importPrivatePilotCatalog(res: Response, input: unknown) {
  const pilot = res.locals.privatePilot;
  if (!privatePilotConfiguration()) return undefined;
  requirePilot(pilot && pilot.userId === pilot.enrollment.provider_user_id, 'Private catalog enrollment unavailable');
  const parsed = z.array(product).min(1).max(50).safeParse(input);
  requirePilot(parsed.success, 'Import one to fifty products with a SKU, name and valid prices', 400);
  const products = parsed.data.map(p => ({ sku: p.sku!, name: p.name!, category: p.category!,
    description: p.description!, listPrice: p.listPrice!, costPrice: p.costPrice!, stock: p.stock!, active: p.active! }));
  const skus = products.map(p => p.sku.toLowerCase());
  requirePilot(new Set(skus).size === skus.length, 'Each imported SKU must be unique', 400);
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM organizations WHERE id=$1 FOR UPDATE NOWAIT', [pilot.enrollment.seller_org_id]);
    // Recheck identity and enrollment under locks before the first write.
    const active = await client.query(`SELECT e.id FROM native_payments.enrollments e
      JOIN users u ON u.id=e.provider_user_id AND u.org_id=e.seller_org_id AND u.status='active'
      WHERE e.id=$1 AND e.active=true AND e.provider_user_id=$2 AND e.seller_org_id=$3 FOR SHARE OF e,u`,
    [pilot.id, pilot.userId, pilot.enrollment.seller_org_id]);
    requirePilot(active.rowCount === 1, 'Private catalog enrollment changed');
    const current = await client.query('SELECT LOWER(TRIM(sku)) AS sku FROM products WHERE org_id=$1', [pilot.enrollment.seller_org_id]);
    requirePilot(new Set([...current.rows.map(p => p.sku), ...skus]).size <= 50,
      'The pilot catalog is limited to fifty SKUs', 409);
    const saved = await db.bulkCreateProducts(pilot.userId, products, client);
    requirePilot(saved.length === products.length, 'The catalog import was not completed', 503);
    const count = await client.query('SELECT count(*)::int AS count FROM products WHERE org_id=$1', [pilot.enrollment.seller_org_id]);
    requirePilot(count.rows[0].count <= 50, 'The pilot catalog is limited to fifty SKUs', 409);
    await client.query('COMMIT');
    return saved;
  } catch (error) {
    await client.query('ROLLBACK');
    if ((error as { code?: string }).code === '55P03') throw new PrivatePilotError(409, 'Another catalog import is in progress; retry this batch');
    throw error;
  } finally { client.release(); }
}
