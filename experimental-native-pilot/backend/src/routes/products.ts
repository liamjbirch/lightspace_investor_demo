import { Router, Request, Response } from 'express';
import { db } from '../services/databaseService';
import { logger } from '../utils/logger';
import { databaseUserService } from '../services/userService';
import { getRequiredUserIdentifier } from '../utils/requestUser';
import { importPrivatePilotCatalog, PrivatePilotError, privatePilotFailure } from '../services/privatePilot';

const router = Router();

const normalizeSalesforceApiVersion = (apiVersion?: string) => {
  const raw = (apiVersion || '60.0').trim();
  return raw.startsWith('v') ? raw : `v${raw}`;
};

const cleanSalesforceInstanceUrl = (instanceUrl: string) => instanceUrl.replace(/\/+$/, '');

async function refreshSalesforceAccessToken(connection: {
  instanceUrl: string;
  refreshToken?: string;
  clientId?: string;
  clientSecret?: string;
}) {
  if (!connection.refreshToken || !connection.clientId || !connection.clientSecret) {
    throw new Error('Salesforce refresh token is not available for this connection');
  }

  const params = new URLSearchParams();
  params.append('grant_type', 'refresh_token');
  params.append('refresh_token', connection.refreshToken);
  params.append('client_id', connection.clientId);
  params.append('client_secret', connection.clientSecret);

  const response = await fetch(`${connection.instanceUrl}/services/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });

  const text = await response.text();
  const data = text ? JSON.parse(text) : null;

  if (!response.ok || !data?.access_token) {
    throw new Error(typeof data === 'string' ? data : JSON.stringify(data));
  }

  return {
    accessToken: data.access_token as string,
    instanceUrl: cleanSalesforceInstanceUrl(data.instance_url || connection.instanceUrl),
  };
}

async function salesforceRequest(instanceUrl: string, apiVersion: string, accessToken: string, path: string) {
  const response = await fetch(`${instanceUrl}/services/data/${apiVersion}${path}`, {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const text = await response.text();
  const data = text ? JSON.parse(text) : null;

  if (!response.ok) {
    throw new Error(typeof data === 'string' ? data : JSON.stringify(data));
  }

  return data;
}

async function salesforceDeleteRequest(instanceUrl: string, apiVersion: string, accessToken: string, path: string) {
  const response = await fetch(`${instanceUrl}/services/data/${apiVersion}${path}`, {
    method: 'DELETE',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (response.status === 204) {
    return;
  }

  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  throw new Error(typeof data === 'string' ? data : JSON.stringify(data));
}

async function salesforcePatchRequest(instanceUrl: string, apiVersion: string, accessToken: string, path: string, payload: Record<string, unknown>) {
  const response = await fetch(`${instanceUrl}/services/data/${apiVersion}${path}`, {
    method: 'PATCH',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (response.status === 204) {
    return;
  }

  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  throw new Error(typeof data === 'string' ? data : JSON.stringify(data));
}

async function deleteOrDeactivateSalesforceProduct(req: Request, salesforceId: string): Promise<'deleted' | 'deactivated'> {
  const userIdentifier = getRequiredUserIdentifier(req);
  const connections = await db.getIntegrationConnections(userIdentifier);
  const salesforceConnection = connections.find((item: any) =>
    item.provider_name === 'Salesforce' ||
    item.name === 'Salesforce' ||
    (item.salesforceInstanceUrl && item.refreshToken)
  );

  if (!salesforceConnection?.salesforceInstanceUrl || !salesforceConnection?.refreshToken) {
    throw new Error('Salesforce integration is not connected');
  }

  const refreshed = await refreshSalesforceAccessToken({
    instanceUrl: cleanSalesforceInstanceUrl(salesforceConnection.salesforceInstanceUrl),
    refreshToken: salesforceConnection.refreshToken,
    clientId: salesforceConnection.salesforceClientId,
    clientSecret: salesforceConnection.salesforceClientSecret,
  });

  const apiVersion = normalizeSalesforceApiVersion(salesforceConnection.apiVersion);

  try {
    await salesforceDeleteRequest(
      refreshed.instanceUrl,
      apiVersion,
      refreshed.accessToken,
      `/sobjects/Product2/${encodeURIComponent(salesforceId)}`
    );

    return 'deleted';
  } catch (deleteErr) {
    try {
      await salesforcePatchRequest(
        refreshed.instanceUrl,
        apiVersion,
        refreshed.accessToken,
        `/sobjects/Product2/${encodeURIComponent(salesforceId)}`,
        { IsActive: false }
      );

      return 'deactivated';
    } catch (patchErr) {
      logger.error('Error deleting/deactivating Salesforce product', {
        salesforceId,
        deleteErr,
        patchErr,
      });
      throw patchErr;
    }
  }
}

// Middleware to extract userId and resolve to UUID if email is provided
const getUserId = async (req: Request): Promise<string> => {
  const userIdOrEmail = getRequiredUserIdentifier(req);
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userIdOrEmail);

  if (isUuid) {
    return userIdOrEmail;
  }

  try {
    const { user } = await databaseUserService.getOrCreateUser(userIdOrEmail);
    return user.id;
  } catch (error) {
    logger.error('Error resolving authenticated user identifier to UUID', { userIdOrEmail, error });
    throw error;
  }
};

// GET /api/products - Get all products for user (with optional pagination and search)
router.get('/', async (req: Request, res: Response) => {
  try {
    const userId = await getUserId(req);
    const limit = Math.min(parseInt(String(req.query.limit ?? '500'), 10) || 500, 1000);
    const offset = Math.max(parseInt(String(req.query.offset ?? '0'), 10) || 0, 0);
    const search = req.query.search ? String(req.query.search) : undefined;
    const products = await db.getProducts(userId, { limit, offset, search });
    const total = await db.countProducts(userId, search);

    let salesforceProducts: any[] = [];
    try {
      const userIdentifier = getRequiredUserIdentifier(req);
      const connections = await db.getIntegrationConnections(userIdentifier);
      const salesforceConnection = connections.find((item: any) =>
        item.provider_name === 'Salesforce' ||
        item.name === 'Salesforce' ||
        (item.salesforceInstanceUrl && item.refreshToken)
      );

      if (salesforceConnection?.salesforceInstanceUrl && salesforceConnection?.refreshToken) {
        const refreshed = await refreshSalesforceAccessToken({
          instanceUrl: cleanSalesforceInstanceUrl(salesforceConnection.salesforceInstanceUrl),
          refreshToken: salesforceConnection.refreshToken,
          clientId: salesforceConnection.salesforceClientId,
          clientSecret: salesforceConnection.salesforceClientSecret,
        });

        const apiVersion = normalizeSalesforceApiVersion(salesforceConnection.apiVersion);
        const soql = encodeURIComponent('SELECT Id, Name, ProductCode, Family, Description, IsActive FROM Product2 WHERE IsActive = true ORDER BY Name ASC LIMIT 500');
        const sfResult = await salesforceRequest(
          refreshed.instanceUrl,
          apiVersion,
          refreshed.accessToken,
          `/query?q=${soql}`
        );

        const sfRecords = sfResult?.records || [];
        const productIds = sfRecords.map((item: any) => item.Id).filter(Boolean);
        const unitPriceByProductId = new Map<string, number>();

        if (productIds.length > 0) {
          const inClause = productIds.map((id: string) => `'${String(id).replace(/'/g, "\\'")}'`).join(',');
          const pricebookSoql = encodeURIComponent(
            `SELECT Product2Id, UnitPrice FROM PricebookEntry WHERE Product2Id IN (${inClause}) AND IsActive = true AND Pricebook2.IsStandard = true`
          );

          const pricebookResult = await salesforceRequest(
            refreshed.instanceUrl,
            apiVersion,
            refreshed.accessToken,
            `/query?q=${pricebookSoql}`
          );

          for (const entry of pricebookResult?.records || []) {
            if (!unitPriceByProductId.has(entry.Product2Id)) {
              unitPriceByProductId.set(entry.Product2Id, Number(entry.UnitPrice || 0));
            }
          }
        }

        salesforceProducts = sfRecords.map((item: any) => ({
          id: `sf-${item.Id}`,
          userId,
          sku: item.ProductCode || item.Id,
          name: item.Name || 'Unnamed Product',
          category: item.Family || 'Salesforce',
          listPrice: unitPriceByProductId.get(item.Id) || 0,
          costPrice: 0,
          stock: 0,
          active: item.IsActive !== false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          source: 'salesforce',
          externalId: item.Id,
          metadata: {
            source: 'salesforce',
            salesforceId: item.Id,
            description: item.Description || '',
          },
        }));
      }
    } catch (sfError) {
      logger.warn('Unable to load Salesforce products for catalog, returning local products only', { sfError });
    }

    const localProducts = products.map((product: any) => ({
      ...product,
      source: 'local',
      metadata: {
        ...(product.metadata || {}),
        source: 'local',
      },
    }));

    const filteredSalesforce = search
      ? salesforceProducts.filter((p: any) =>
          p.name?.toLowerCase().includes(search.toLowerCase()) ||
          p.sku?.toLowerCase().includes(search.toLowerCase())
        )
      : salesforceProducts;

    const allProducts = [...localProducts, ...filteredSalesforce];

    res.json({
      success: true,
      data: allProducts,
      count: allProducts.length,
      localCount: localProducts.length,
      salesforceCount: filteredSalesforce.length,
      total: total + salesforceProducts.length,
      limit,
      offset,
    });
  } catch (error) {
    logger.error('Error fetching products', { error });
    res.status(500).json({
      success: false,
      error: 'Failed to fetch products',
    });
  }
});

// GET /api/products/:id - Get single product
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const userId = await getUserId(req);
    const { id } = req.params;
    const product = await db.getProductById(userId, id);

    if (!product) {
      return res.status(404).json({
        success: false,
        error: 'Product not found',
      });
    }

    res.json({
      success: true,
      data: product,
    });
  } catch (error) {
    logger.error('Error fetching product', { error });
    res.status(500).json({
      success: false,
      error: 'Failed to fetch product',
    });
  }
});

// POST /api/products - Create new product
router.post('/', async (req: Request, res: Response) => {
  try {
    const imported = await importPrivatePilotCatalog(res, [req.body]);
    if (imported) return res.status(201).json({ success: true, data: imported[0], message: 'Product created successfully' });
    const userId = await getUserId(req);
    const { sku, name, category, listPrice, costPrice, stock, active, description } = req.body;

    // Validate required fields
    if (!sku || !name || listPrice === undefined || costPrice === undefined) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: sku, name, listPrice, costPrice',
      });
    }

    const product = await db.createProduct(userId, {
  sku,
  name,
  category: category || '',
  listPrice: parseFloat(listPrice),
  costPrice: parseFloat(costPrice),
  stock: parseInt(stock) || 0,
  active: active !== false,
  description: description || '',
});

    res.status(201).json({
      success: true,
      data: product,
      message: 'Product created successfully',
    });
  } catch (error) {
    if (error instanceof PrivatePilotError) return privatePilotFailure(res, error);
    const errorMessage = error instanceof Error ? error.message : String(error);
    const errorStack = error instanceof Error ? error.stack : undefined;
    logger.error('Error creating product', { 
      errorMessage, 
      errorStack,
      errorType: error instanceof Error ? error.constructor.name : typeof error,
    });
    // Duplicate SKU → 409 Conflict instead of 500
    if (errorMessage.toLowerCase().includes('already exists')) {
      return res.status(409).json({
        success: false,
        error: errorMessage,
      });
    }
    res.status(500).json({
      success: false,
      error: 'Failed to create product',
      details: errorMessage,
    });
  }
});

// PUT /api/products/:id - Update product
router.put('/:id', async (req: Request, res: Response) => {
  try {
    const userId = await getUserId(req);
    const { id } = req.params;
    const updates = req.body;

    // Convert numeric fields if present
    if (updates.listPrice !== undefined) {
      updates.listPrice = parseFloat(updates.listPrice);
    }
    if (updates.costPrice !== undefined) {
      updates.costPrice = parseFloat(updates.costPrice);
    }
    if (updates.stock !== undefined) {
      updates.stock = parseInt(updates.stock);
    }

    const product = await db.updateProduct(userId, id, updates);

    if (!product) {
      return res.status(404).json({
        success: false,
        error: 'Product not found',
      });
    }

    res.json({
      success: true,
      data: product,
      message: 'Product updated successfully',
    });
  } catch (error) {
    logger.error('Error updating product', { error });
    res.status(500).json({
      success: false,
      error: 'Failed to update product',
    });
  }
});

// DELETE /api/products/:id - Delete product
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const userId = await getUserId(req);
    const { id } = req.params;

    // Salesforce products are virtual in catalog (id = sf-<Product2Id>) and
    // must be deleted/deactivated via Salesforce API, not local DB.
    if (id.startsWith('sf-')) {
      const salesforceId = id.slice(3);
      if (!salesforceId) {
        return res.status(400).json({
          success: false,
          error: 'Invalid Salesforce product id',
        });
      }

      const action = await deleteOrDeactivateSalesforceProduct(req, salesforceId);

      return res.json({
        success: true,
        message: action === 'deleted'
          ? 'Salesforce product deleted successfully'
          : 'Salesforce product deactivated successfully',
      });
    }

    const success = await db.deleteProduct(userId, id);

    if (!success) {
      return res.status(404).json({
        success: false,
        error: 'Product not found',
      });
    }

    res.json({
      success: true,
      message: 'Product deleted successfully',
    });
  } catch (error) {
    logger.error('Error deleting product', { error });
    res.status(500).json({
      success: false,
      error: 'Failed to delete product',
    });
  }
});

// POST /api/products/bulk-delete - Bulk delete products safely in one request
router.post('/bulk-delete', async (req: Request, res: Response) => {
  try {
    const userId = await getUserId(req);
    const productIds: string[] = Array.isArray(req.body?.productIds)
      ? req.body.productIds
          .map((id: unknown) => String(id ?? '').trim())
          .filter((id): id is string => Boolean(id))
      : [];

    if (productIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'productIds must be a non-empty array',
      });
    }

    const uniqueIds = Array.from(new Set(productIds));
    const localIds = uniqueIds.filter((id) => !id.startsWith('sf-'));
    const salesforceIds = uniqueIds.filter((id) => id.startsWith('sf-'));

    const deletedIds: string[] = [];
    const failedIds: string[] = [];

    if (localIds.length > 0) {
      const localDeletedIds = await db.bulkDeleteProducts(userId, localIds);
      deletedIds.push(...localDeletedIds);

      const deletedLocalSet = new Set(localDeletedIds);
      failedIds.push(...localIds.filter((id) => !deletedLocalSet.has(id)));
    }

    for (const id of salesforceIds) {
      const salesforceId = id.slice(3);
      if (!salesforceId) {
        failedIds.push(id);
        continue;
      }

      try {
        await deleteOrDeactivateSalesforceProduct(req, salesforceId);
        deletedIds.push(id);
      } catch (error) {
        logger.error('Bulk delete failed for Salesforce product', { id, error });
        failedIds.push(id);
      }
    }

    return res.json({
      success: true,
      deletedIds,
      failedIds,
      deletedCount: deletedIds.length,
      message: failedIds.length === 0
        ? `${deletedIds.length} product(s) deleted successfully`
        : `Deleted ${deletedIds.length} product(s). ${failedIds.length} could not be deleted.`,
    });
  } catch (error) {
    logger.error('Error bulk deleting products', { error });
    res.status(500).json({
      success: false,
      error: 'Failed to bulk delete products',
    });
  }
});

// POST /api/products/bulk - Bulk create products
router.post('/bulk', async (req: Request, res: Response) => {
  try {
    const imported = await importPrivatePilotCatalog(res, req.body.products);
    if (imported) return res.status(201).json({ success: true, data: imported, count: imported.length,
      message: `${imported.length} products created successfully` });
    const userId = await getUserId(req);
    const { products } = req.body;

    if (!Array.isArray(products) || products.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'products must be a non-empty array',
      });
    }

    // Validate and transform products
    const validProducts = products.map((p: any) => ({
  sku: p.sku,
  name: p.name,
  category: p.category || '',
  description: p.description || p.Description || '',
  listPrice: parseFloat(p.listPrice || p['List Price'] || 0),
  costPrice: parseFloat(p.costPrice || p['Cost Price'] || 0),
  stock: parseInt(p.stock || p.Stock || 0),
  active: p.active !== false,
}));

    // Validate all products have required fields
    for (const p of validProducts) {
      if (!p.sku || !p.name) {
        return res.status(400).json({
          success: false,
          error: 'All products must have sku and name',
        });
      }
    }

    const createdProducts = await db.bulkCreateProducts(userId, validProducts);

    res.status(201).json({
      success: true,
      data: createdProducts,
      count: createdProducts.length,
      message: `${createdProducts.length} products created successfully`,
    });
  } catch (error) {
    if (error instanceof PrivatePilotError) return privatePilotFailure(res, error);
    logger.error('Error bulk creating products', { error });
    res.status(500).json({
      success: false,
      error: 'Failed to bulk create products',
    });
  }
});

export default router;
