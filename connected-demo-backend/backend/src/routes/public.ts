import { Router, Request, Response } from 'express';
import { getPool } from '../config/database';
import { logger } from '../utils/logger';
import { invokeBedrockModel } from '../services/bedrockService';

const router = Router();

type PublicUserRow = {
  id: string;
  org_id: string;
  email: string;
  name: string;
};

type PublicProductRow = {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  listPrice: number;
  costPrice: number;
  stock: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

const normalizeKey = (value: string): string => String(value || '')
  .toLowerCase()
  .trim()
  .replace(/[^a-z0-9]/g, '');

const buildAcronym = (value: string): string => String(value || '')
  .toLowerCase()
  .split(/[^a-z0-9]+/)
  .filter((token) => token.length > 0)
  .map((token) => token[0])
  .join('');

async function loadUserAndProducts(identifier: string, limit: number): Promise<{ user: PublicUserRow; products: PublicProductRow[] } | null> {
  const user = await resolveUserByIdentifier(identifier);
  if (!user) {
    return null;
  }

  const pool = getPool();
  const products = await pool.query(
    `SELECT id, sku, name, description, base_price AS "listPrice", cost_price AS "costPrice", inventory_qty AS stock, status, created_at AS "createdAt", updated_at AS "updatedAt"
     FROM products
     WHERE org_id = $1
     ORDER BY name
     LIMIT $2`,
    [user.org_id, limit],
  );

  return {
    user: user as PublicUserRow,
    products: products.rows.map((product) => ({
      id: product.id,
      sku: product.sku,
      name: product.name,
      description: product.description,
      listPrice: Number(product.listPrice || 0),
      costPrice: Number(product.costPrice || 0),
      stock: Number(product.stock || 0),
      active: product.status === 'active',
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
    })),
  };
}

function resolveProduct(label: string, products: PublicProductRow[]): PublicProductRow | null {
  const normalizedKey = normalizeKey(label);
  if (!normalizedKey) {
    return null;
  }

  const candidates = products.filter((product) => {
    const normalizedName = normalizeKey(product.name);
    const normalizedSku = normalizeKey(product.sku);
    const normalizedDescription = normalizeKey(product.description || '');
    const acronym = buildAcronym(product.name);
    return (
      normalizedName === normalizedKey ||
      normalizedSku === normalizedKey ||
      acronym === normalizedKey ||
      (normalizedDescription.length > 0 && normalizedDescription === normalizedKey) ||
      normalizedName.includes(normalizedKey) ||
      normalizedKey.includes(normalizedName)
    );
  });

  return candidates.length === 1 ? candidates[0] : null;
}

async function resolveUserByIdentifier(identifier: string) {
  const pool = getPool();
  const cleanIdentifier = String(identifier || '').trim();

  if (!cleanIdentifier) {
    return null;
  }

  if (cleanIdentifier.includes('@')) {
    const exact = await pool.query(
      `SELECT id, org_id, email, name
       FROM users
       WHERE LOWER(email) = LOWER($1)
         AND status != 'deactivated'
       LIMIT 1`,
      [cleanIdentifier],
    );

    if (exact.rows[0]) {
      return exact.rows[0];
    }
  }

  const byNameOrEmail = await pool.query(
    `SELECT id, org_id, email, name
     FROM users
     WHERE status != 'deactivated'
       AND (
         LOWER(name) = LOWER($1)
         OR LOWER(email) = LOWER($1)
         OR LOWER(name) LIKE LOWER($2)
         OR LOWER(email) LIKE LOWER($2)
       )
     ORDER BY
       CASE
         WHEN LOWER(name) = LOWER($1) OR LOWER(email) = LOWER($1) THEN 0
         ELSE 1
       END,
       created_at DESC
     LIMIT 1`,
    [cleanIdentifier, `%${cleanIdentifier}%`],
  );

  return byNameOrEmail.rows[0] || null;
}

router.get('/products', async (req: Request, res: Response): Promise<void> => {
  try {
    const identifier = String(req.query.user || req.query.email || req.query.identifier || req.query.name || '').trim();
    const limit = Math.max(1, Math.min(Number(req.query.limit) || 50, 200));

    logger.info('Public products lookup requested', {
      identifier,
      limit,
      ip: req.ip,
    });

    if (!identifier) {
      res.status(400).json({
        success: false,
        error: 'user, email, identifier, or name is required',
      });
      return;
    }

    const user = await resolveUserByIdentifier(identifier);
    if (!user) {
      res.status(404).json({
        success: false,
        error: `No user found for ${identifier}`,
      });
      return;
    }

    const pool = getPool();
    const products = await pool.query(
      `SELECT id, sku, name, description, base_price AS "listPrice", cost_price AS "costPrice", inventory_qty AS stock, status, created_at AS "createdAt", updated_at AS "updatedAt"
       FROM products
       WHERE org_id = $1
       ORDER BY name
       LIMIT $2`,
      [user.org_id, limit],
    );

    res.json({
      success: true,
      user: {
        id: user.id,
        orgId: user.org_id,
        email: user.email,
        name: user.name,
      },
      count: products.rowCount,
      data: products.rows.map((product) => ({
        id: product.id,
        sku: product.sku,
        name: product.name,
        description: product.description,
        listPrice: Number(product.listPrice || 0),
        costPrice: Number(product.costPrice || 0),
        stock: Number(product.stock || 0),
        active: product.status === 'active',
        createdAt: product.createdAt,
        updatedAt: product.updatedAt,
      })),
    });

    logger.info('Public products lookup completed', {
      identifier,
      userId: user.id,
      orgId: user.org_id,
      count: products.rowCount,
    });
  } catch (error) {
    logger.error('Public products lookup failed', {
      error: error instanceof Error ? error.message : String(error),
    });
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

router.post('/quote-preview', async (req: Request, res: Response): Promise<void> => {
  try {
    const identifier = String(req.body?.user || req.body?.email || req.body?.identifier || req.body?.name || '').trim();
    const transcript = String(req.body?.transcript || '').trim();
    const limit = Math.max(1, Math.min(Number(req.body?.limit) || 200, 200));

    logger.info('Public quote preview requested', {
      identifier,
      transcriptLength: transcript.length,
      transcriptPreview: transcript.slice(0, 160),
      limit,
      ip: req.ip,
    });

    if (!identifier) {
      res.status(400).json({ success: false, error: 'user, email, identifier, or name is required' });
      return;
    }

    if (!transcript) {
      res.status(400).json({ success: false, error: 'transcript is required' });
      return;
    }

    const bundle = await loadUserAndProducts(identifier, limit);
    if (!bundle) {
      res.status(404).json({ success: false, error: `No user found for ${identifier}` });
      return;
    }

    const { user, products } = bundle;

    logger.info('Public quote preview catalog resolved', {
      identifier,
      userId: user.id,
      orgId: user.org_id,
      productCount: products.length,
    });

    const prompt = `You are a CPQ assistant helping reproduce a quote conversation.

Conversation transcript:
${transcript}

Available catalog products:
${JSON.stringify(products.map((product) => ({
  id: product.id,
  sku: product.sku,
  name: product.name,
  description: product.description,
  listPrice: product.listPrice,
  costPrice: product.costPrice,
})), null, 2)}

Return ONLY valid JSON with this exact shape:
{
  "customerName": string | null,
  "customerEmail": string | null,
  "customerReference": string | null,
  "matchedProducts": string[],
  "lineItems": [{ "product": string, "quantity": number }],
  "hasCustomer": boolean,
  "hasCustomerName": boolean,
  "hasProducts": boolean,
  "hasQuantity": boolean,
  "readyToGenerate": boolean,
  "assistantMessage": string,
  "nextQuestion": string,
  "normalizedRequest": string
}

Rules:
- Match products semantically using name, description, and SKU.
- Keep exact catalog names in matchedProducts and lineItems.product.
- If the transcript is confirming generation and the request is complete, set readyToGenerate to true.
- If product matching is ambiguous, ask a clarifying question and keep readyToGenerate false.
- Name is required before generation.
- Do not invent products.
- No markdown, no extra text.
`;

    const response = await invokeBedrockModel([
      { role: 'user', content: prompt },
    ], 700, undefined, 0.2);

    const text = response.content
      .filter((block) => block.type === 'text')
      .map((block) => block.text)
      .join('\n\n')
      .trim();

    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      res.status(502).json({
        success: false,
        user: { id: user.id, orgId: user.org_id, email: user.email, name: user.name },
        error: 'Bedrock did not return valid JSON',
        rawText: text,
      });
      return;
    }

    const analysis = JSON.parse(jsonMatch[0]);
    const rawLineItems = Array.isArray(analysis.lineItems) ? analysis.lineItems : [];
    const lineItems = rawLineItems.map((item: any) => {
      const productLabel = String(item?.product || '').trim();
      const quantity = Math.max(1, Number(item?.quantity) || 1);
      const product = resolveProduct(productLabel, products);
      return product ? { product, quantity } : null;
    }).filter(Boolean) as Array<{ product: PublicProductRow; quantity: number }>;

    const matchedProducts = Array.isArray(analysis.matchedProducts)
      ? analysis.matchedProducts
          .map((label: string) => resolveProduct(String(label), products)?.name)
          .filter((value: string | undefined): value is string => !!value)
      : [];

    const quoteItems = lineItems.length > 0
      ? lineItems
      : matchedProducts.map((name: string) => {
          const product = products.find((entry) => entry.name === name);
          return product ? { product, quantity: 1 } : null;
        }).filter(Boolean) as Array<{ product: PublicProductRow; quantity: number }>;

    const subtotal = quoteItems.reduce((sum, item) => sum + (item.product.listPrice * item.quantity), 0);
    const taxTotal = subtotal * 0.08;
    const total = subtotal + taxTotal;

    logger.info('Public quote preview completed', {
      identifier,
      userId: user.id,
      orgId: user.org_id,
      matchedProducts,
      matchedProductsCount: matchedProducts.length,
      lineItemsCount: quoteItems.length,
      hasCustomer: !!analysis.hasCustomer,
      hasProducts: !!analysis.hasProducts,
      hasQuantity: !!analysis.hasQuantity,
      readyToGenerate: !!analysis.readyToGenerate,
      subtotal,
      total,
    });

    res.json({
      success: true,
      user: {
        id: user.id,
        orgId: user.org_id,
        email: user.email,
        name: user.name,
      },
      transcript,
      analysis: {
        customerName: analysis.customerName || null,
        customerEmail: analysis.customerEmail || null,
        customerReference: analysis.customerReference || null,
        matchedProducts,
        hasCustomer: !!analysis.hasCustomer,
        hasCustomerName: !!analysis.hasCustomerName,
        hasProducts: !!analysis.hasProducts,
        hasQuantity: !!analysis.hasQuantity,
        readyToGenerate: !!analysis.readyToGenerate,
        assistantMessage: typeof analysis.assistantMessage === 'string' ? analysis.assistantMessage : '',
        nextQuestion: typeof analysis.nextQuestion === 'string' ? analysis.nextQuestion : '',
        normalizedRequest: typeof analysis.normalizedRequest === 'string' ? analysis.normalizedRequest : '',
      },
      quotePreview: quoteItems.length > 0 ? {
        lineItems: quoteItems.map((item) => ({
          productId: item.product.id,
          productName: item.product.name,
          productSku: item.product.sku,
          quantity: item.quantity,
          unitPrice: item.product.listPrice,
          total: item.product.listPrice * item.quantity,
        })),
        totals: {
          subtotal,
          taxTotal,
          total,
        },
      } : null,
      rawBedrockText: text,
    });
  } catch (error) {
    logger.error('Public quote preview failed', {
      error: error instanceof Error ? error.message : String(error),
      identifier: String(req.body?.user || req.body?.email || req.body?.identifier || req.body?.name || '').trim(),
      transcriptLength: String(req.body?.transcript || '').trim().length,
    });
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

export default router;