import { Router, Request, Response } from 'express';
import { db } from '../services/databaseService';
import { logger } from '../utils/logger';
import mysql from 'mysql2/promise';
import { MongoClient } from 'mongodb';
import { Pool } from 'pg';
import { getRequiredUserIdentifier } from '../utils/requestUser';

const router = Router();

// =========================
// HELPERS
// =========================

const getUserId = (req: Request): string => {
  return getRequiredUserIdentifier(req);
};

const normalizeSalesforceApiVersion = (apiVersion?: string) => {
  const raw = (apiVersion || '60.0').trim();
  return raw.startsWith('v') ? raw : `v${raw}`;
};

const cleanSalesforceInstanceUrl = (instanceUrl: string) =>
  instanceUrl.replace(/\/+$/, '');

function accessPath(obj: any, path: string) {
  if (!path) return obj;
  const parts = path.split('.');
  let cur = obj;
  for (const part of parts) {
    if (cur == null) return undefined;
    cur = cur[part];
  }
  return cur;
}

function detectItems(data: any) {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  if (Array.isArray(data.value)) return data.value;
  if (data.d && Array.isArray(data.d.results)) return data.d.results;
  if (Array.isArray(data.items)) return data.items;
  if (Array.isArray(data.products)) return data.products;
  if (data.data && Array.isArray(data.data.items)) return data.data.items;
  if (data.data && Array.isArray(data.data.products)) return data.data.products;

  for (const k of Object.keys(data)) {
    if (Array.isArray(data[k])) return data[k];
  }
  return [];
}

function normalizeProduct(remote: any) {
  const sku = (
    remote.sku ||
    remote.SKU ||
    remote.Product ||
    remote.ProductID ||
    remote.Material ||
    remote.ID ||
    remote.id ||
    remote.product_id ||
    ''
  ).toString();

  const price =
    parseFloat(
      remote.price ||
        remote.unit_price ||
        remote.amount ||
        remote.Price ||
        remote.PriceAmount ||
        remote.NetAmount ||
        0
    ) || 0;

  const listPrice =
    parseFloat(
      remote.listPrice ||
        remote.list_price ||
        remote.retail ||
        remote.ListPrice ||
        remote.GrossAmount ||
        price
    ) || price;

  return {
    sku: sku || `sku_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name:
      remote.name ||
      remote.title ||
      remote.productName ||
      remote.ProductDescription ||
      remote.Description ||
      '',
    category:
      remote.category ||
      remote.type ||
      remote.ProductType ||
      remote.ProductCategoryID ||
      'Uncategorized',
    description:
      remote.description ||
      remote.Description ||
      remote.productDescription ||
      remote.ProductDescription ||
      '',
    listPrice,
    costPrice: 0,
    stock: parseInt(remote.stock || 0) || 0,
    active: true,
    raw: remote,
  };
}

function applyMappingToNormalized(item: any, mapping: any) {
  if (!mapping || typeof mapping !== 'object') return item;

  const m = mapping as any;
  const sku = (accessPath(item, m.sku) || item[m.sku] || item.sku || '').toString();
  const name = accessPath(item, m.name) || item[m.name] || item.name || '';
  const price =
    parseFloat(
      String(accessPath(item, m.price) || item[m.price] || item.listPrice || 0)
    ) || 0;
  const listPrice =
    parseFloat(
      String(
        accessPath(item, m.listPrice) ||
          item[m.listPrice] ||
          item.listPrice ||
          price
      )
    ) || price;
  const category =
    accessPath(item, m.category) || item[m.category] || item.category || 'Uncategorized';
  const description =
    accessPath(item, m.description) || item[m.description] || item.description || '';

  return { ...item, sku, name, price, listPrice, category, description };
}

function applyMappingToRow(row: any, mapping: any) {
  if (!mapping || typeof mapping !== 'object') return row;

  const result: any = {};
  for (const [target, source] of Object.entries(mapping)) {
    if (!source) continue;
    result[target] = accessPath(row, String(source)) ?? row[String(source)] ?? null;
  }
  return result;
}

function normalizeDatabaseProducts(rows: any[], mapping: any) {
  return rows.map((row) => {
    const mapped = applyMappingToRow(row, mapping);
    return {
      sku: (mapped.sku || '').toString(),
      name: mapped.name || mapped.sku || '',
      category: mapped.category || '',
      listPrice: parseFloat(String(mapped.listPrice ?? mapped.price ?? 0)) || 0,
      costPrice: 0,
      stock: 0,
      active: true,
      description: mapped.description || '',
      raw: row,
    };
  });
}

function normalizeDatabaseCustomers(rows: any[], mapping: any) {
  return rows.map((row) => {
    const mapped = applyMappingToRow(row, mapping);
    return {
      name: mapped.name || '',
      email: mapped.email || '',
      phone: mapped.phone || '',
      address: mapped.address || '',
      raw: row,
    };
  });
}

function quoteIdentifier(name: string) {
  return `"${String(name).replace(/"/g, '""')}"`;
}

function quoteIdentifierByProvider(provider: string, name: string) {
  if (provider === 'mysql') {
    return `\`${String(name).replace(/`/g, '``')}\``;
  }

  return `"${String(name).replace(/"/g, '""')}"`;
}

function getPgPool(config: {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  ssl?: boolean;
}) {
  return new Pool({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    database: config.database,
    ssl: config.ssl ? { rejectUnauthorized: false } : false,
    max: 2,
    idleTimeoutMillis: 5000,
  });
}

// =========================
// SALESFORCE HELPERS
// =========================

async function resolveSalesforceConnection(req: Request) {
  const directInstanceUrl = (req.headers['x-salesforce-instance-url'] ||
    req.body?.instanceUrl ||
    req.query.instanceUrl) as string | undefined;

  const directAccessToken = (req.headers['x-salesforce-access-token'] ||
    req.body?.accessToken ||
    req.query.accessToken) as string | undefined;

  const directApiVersion = (req.body?.apiVersion ||
    req.query.apiVersion) as string | undefined;

  const userId = getUserId(req);

  let dbConnection: any = null;
  try {
    const connections = await db.getIntegrationConnections(userId);
    dbConnection =
      connections.find(
        (item: any) =>
          item.provider_name === 'Salesforce' ||
          item.name === 'Salesforce' ||
          (item.salesforceInstanceUrl && item.accessToken)
      ) || null;
  } catch {
    // silent
  }

  if (directInstanceUrl && directAccessToken) {
    return {
      instanceUrl: cleanSalesforceInstanceUrl(directInstanceUrl),
      accessToken: directAccessToken,
      apiVersion: normalizeSalesforceApiVersion(directApiVersion),
      refreshToken: dbConnection?.refreshToken,
      clientId: dbConnection?.salesforceClientId,
      clientSecret: dbConnection?.salesforceClientSecret,
    };
  }

  if (!dbConnection?.salesforceInstanceUrl || !dbConnection?.accessToken) {
    throw new Error(
      'No saved Salesforce connection found. Go to Integrations and connect Salesforce first.'
    );
  }

  return {
    instanceUrl: cleanSalesforceInstanceUrl(dbConnection.salesforceInstanceUrl),
    accessToken: dbConnection.accessToken,
    refreshToken: dbConnection.refreshToken,
    clientId: dbConnection.salesforceClientId,
    clientSecret: dbConnection.salesforceClientSecret,
    apiVersion: normalizeSalesforceApiVersion(dbConnection.apiVersion),
  };
}

async function refreshSalesforceAccessToken(connection: {
  instanceUrl: string;
  refreshToken?: string;
  clientId?: string;
  clientSecret?: string;
}) {
  if (!connection.refreshToken || !connection.clientId || !connection.clientSecret) {
    throw new Error(
      'Your Salesforce session expired and no refresh token is available. ' +
        'To enable automatic refresh, in Salesforce -> App Manager -> Connected App -> Edit -> OAuth Scopes -> add "Refresh token, offline access (refresh_token, offline_access)". ' +
        'Meanwhile, go to Integrations, reconnect, and try again immediately.'
    );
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
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!response.ok || !data?.access_token) {
    throw new Error(typeof data === 'string' ? data : JSON.stringify(data));
  }

  return {
    accessToken: data.access_token as string,
    instanceUrl: cleanSalesforceInstanceUrl(data.instance_url || connection.instanceUrl),
  };
}

const isInvalidSalesforceSessionError = (error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.includes('INVALID_SESSION_ID') ||
    message.includes('This session is not valid for use with the REST API')
  );
};

async function salesforceRequest(
  instanceUrl: string,
  apiVersion: string,
  accessToken: string,
  path: string,
  init?: RequestInit
) {
  const response = await fetch(`${instanceUrl}/services/data/${apiVersion}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers || {}),
    },
  });

  const text = await response.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!response.ok) {
    throw new Error(typeof data === 'string' ? data : JSON.stringify(data));
  }

  return data;
}

// =========================
// CONNECTIONS
// =========================

router.get('/connections', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const items = await db.getIntegrationConnections(userId);
    return res.json({ ok: true, data: items });
  } catch (err: any) {
    logger.error('List integration connections error', { error: err });
    return res.status(500).json({ ok: false, error: err.message || 'internal_error' });
  }
});

router.delete('/connections/:id', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const connectionId = String(req.params.id || '').trim();

    if (!connectionId) {
      return res.status(400).json({ ok: false, error: 'connection_id_required' });
    }

    const deletedCount = await db.deleteIntegrationConnection(userId, connectionId);
    if (!deletedCount) {
      return res.status(404).json({ ok: false, error: 'connection_not_found' });
    }

    return res.json({ ok: true, deleted: true, deletedCount, id: connectionId });
  } catch (err: any) {
    logger.error('Delete integration connection error', { error: err });
    return res.status(500).json({ ok: false, error: err.message || 'internal_error' });
  }
});

// =========================
// SALESFORCE OAUTH
// =========================

router.post('/salesforce/oauth/callback', async (req: Request, res: Response) => {
  let responded = false;
  try {
    const { code, clientId, clientSecret, codeVerifier, instanceUrl, redirectUri } =
      req.body;

    if (!code || !clientId || !clientSecret || !codeVerifier || !instanceUrl || !redirectUri) {
      if (!responded) {
        responded = true;
        return res.status(400).json({
          ok: false,
          error: 'Missing required parameters',
          received: { code, clientId, clientSecret, codeVerifier, instanceUrl, redirectUri },
        });
      }
      return;
    }

    const tokenUrl = `${instanceUrl}/services/oauth2/token`;
    const params = new URLSearchParams();
    params.append('grant_type', 'authorization_code');
    params.append('code', code);
    params.append('client_id', clientId);
    params.append('client_secret', clientSecret);
    params.append('code_verifier', codeVerifier);
    params.append('redirect_uri', redirectUri);

    const resp = await fetch(tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });

    if (!resp.ok) {
      if (!responded) {
        responded = true;
        const text = await resp.text();
        logger.error('Salesforce OAuth callback failed', { status: resp.status, text });
        return res.status(502).json({
          ok: false,
          error: 'Salesforce OAuth callback error',
          status: resp.status,
          rawBody: text,
        });
      }
      return;
    }

    const data: any = await resp.json();

    if (data && data.access_token) {
      if (!responded) {
        responded = true;
        const instanceUrlFromToken = data.instance_url || instanceUrl;
        const apiVersion = '60.0';
        return res.json({
          ok: true,
          accessToken: data.access_token,
          refreshToken: data.refresh_token,
          instanceUrl: instanceUrlFromToken,
          apiVersion,
          data,
        });
      }
      return;
    }

    if (!responded) {
      responded = true;
      return res
        .status(502)
        .json({ ok: false, error: 'No access token returned', rawBody: data });
    }
    return;
  } catch (err: any) {
    if (!responded) {
      responded = true;
      logger.error('Salesforce OAuth callback error', { error: err });
      return res.status(500).json({ ok: false, error: err.message || 'internal_error' });
    }
    return;
  }
});

router.post('/salesforce/oauth', async (req: Request, res: Response) => {
  try {
    const { clientId, clientSecret, instanceUrl, username, password, securityToken } =
      req.body;

    if (!clientId || !clientSecret || !instanceUrl || !username || !password) {
      return res
        .status(400)
        .json({ ok: false, error: 'Missing Salesforce credentials' });
    }

    const tokenUrl = `${instanceUrl}/services/oauth2/token`;
    const params = new URLSearchParams();
    params.append('grant_type', 'password');
    params.append('client_id', clientId);
    params.append('client_secret', clientSecret);
    params.append('username', username);
    params.append('password', securityToken ? password + securityToken : password);

    const resp = await fetch(tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });

    if (!resp.ok) {
      const text = await resp.text();
      logger.error('Salesforce OAuth failed', { status: resp.status, text });
      return res.status(502).json({
        ok: false,
        error: 'Salesforce OAuth error',
        status: resp.status,
        rawBody: text,
      });
    }

    const data: any = await resp.json();
    const accessToken =
      typeof data === 'object' && data !== null && 'access_token' in data
        ? (data as any).access_token
        : undefined;

    if (accessToken) {
      return res.json({ ok: true, accessToken });
    }

    return res
      .status(502)
      .json({ ok: false, error: 'No access token returned', rawBody: data });
  } catch (err: any) {
    logger.error('Salesforce OAuth error', { error: err });
    return res.status(500).json({ ok: false, error: err.message || 'internal_error' });
  }
});

router.get('/salesforce/objects', async (req: Request, res: Response) => {
  try {
    const instanceUrl =
      (req.headers['x-salesforce-instance-url'] || req.query.instanceUrl) as string;
    const accessToken =
      (req.headers['x-salesforce-access-token'] || req.query.accessToken) as string;

    if (!instanceUrl || !accessToken) {
      return res.status(400).json({
        ok: false,
        error: 'Missing Salesforce instanceUrl or accessToken',
      });
    }

    const apiVersion = 'v54.0';
    const url = `${instanceUrl}/services/data/${apiVersion}/sobjects`;

    const fetchResp = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
    });

    if (!fetchResp.ok) {
      const text = await fetchResp.text();
      logger.error('Salesforce sobjects fetch failed', { status: fetchResp.status, text });
      return res.status(502).json({
        ok: false,
        error: 'Salesforce API error',
        status: fetchResp.status,
        rawBody: text,
      });
    }

    const data: any = await fetchResp.json();
    const sobjects =
      typeof data === 'object' && data !== null && 'sobjects' in data
        ? (data as any).sobjects
        : undefined;

    const objects = Array.isArray(sobjects) ? sobjects.map((obj: any) => obj.name) : [];
    return res.json({ ok: true, objects });
  } catch (err: any) {
    logger.error('Salesforce objects fetch error', { error: err });
    return res.status(500).json({ ok: false, error: err.message || 'internal_error' });
  }
});

router.get('/salesforce/customers', async (req: Request, res: Response) => {
  try {
    const connection = await resolveSalesforceConnection(req);
    let { instanceUrl, accessToken, apiVersion } = connection;

    const rawType = String(req.query.type || 'both').toLowerCase();
    const type =
      rawType === 'accounts' || rawType === 'contacts' || rawType === 'both'
        ? rawType
        : 'both';

    const requestedLimit = Number(req.query.limit || 100);
    const limit = Number.isFinite(requestedLimit)
      ? Math.max(1, Math.min(200, Math.floor(requestedLimit)))
      : 100;

    const fetchCustomers = async () => {
      const customers: Array<{
        id: string;
        externalId: string;
        source: 'salesforce';
        type: 'account' | 'contact';
        name: string;
        email?: string;
        phone?: string;
        company?: string;
        title?: string;
      }> = [];

      if (type === 'accounts' || type === 'both') {
        const accountsSoql = encodeURIComponent(
          `SELECT Id, Name, Phone, Website, BillingCity, BillingState FROM Account ORDER BY LastModifiedDate DESC LIMIT ${limit}`
        );

        const accountResult = await salesforceRequest(
          instanceUrl,
          apiVersion,
          accessToken,
          `/query?q=${accountsSoql}`,
          { method: 'GET' }
        );

        for (const item of accountResult?.records || []) {
          customers.push({
            id: `sf-account-${item.Id}`,
            externalId: item.Id,
            source: 'salesforce',
            type: 'account',
            name: item.Name || 'Unnamed Account',
            phone: item.Phone || undefined,
            company: item.Name || undefined,
          });
        }
      }

      if (type === 'contacts' || type === 'both') {
        const contactsSoql = encodeURIComponent(
          `SELECT Id, FirstName, LastName, Email, Phone, Title, Account.Name FROM Contact ORDER BY LastModifiedDate DESC LIMIT ${limit}`
        );

        const contactResult = await salesforceRequest(
          instanceUrl,
          apiVersion,
          accessToken,
          `/query?q=${contactsSoql}`,
          { method: 'GET' }
        );

        for (const item of contactResult?.records || []) {
          const fullName = [item.FirstName, item.LastName].filter(Boolean).join(' ').trim();
          customers.push({
            id: `sf-contact-${item.Id}`,
            externalId: item.Id,
            source: 'salesforce',
            type: 'contact',
            name: fullName || item.Email || 'Unnamed Contact',
            email: item.Email || undefined,
            phone: item.Phone || undefined,
            company: item.Account?.Name || undefined,
            title: item.Title || undefined,
          });
        }
      }

      return customers;
    };

    try {
      const customers = await fetchCustomers();
      return res.json({ ok: true, type, count: customers.length, customers });
    } catch (error) {
      if (
        isInvalidSalesforceSessionError(error) &&
        connection.refreshToken &&
        connection.clientId &&
        connection.clientSecret
      ) {
        logger.warn(
          'Salesforce customers fetch received invalid session, refreshing token'
        );
        const refreshed = await refreshSalesforceAccessToken(connection);
        instanceUrl = refreshed.instanceUrl;
        accessToken = refreshed.accessToken;
        const customers = await fetchCustomers();
        return res.json({
          ok: true,
          type,
          count: customers.length,
          customers,
          refreshed: true,
        });
      }
      throw error;
    }
  } catch (err: any) {
    logger.error('Salesforce customers fetch error', { error: err });
    return res.status(500).json({ ok: false, error: err.message || 'internal_error' });
  }
});

// =========================
// DATABASE TEST ROUTES
// =========================

router.post('/mysql/test', async (req: Request, res: Response) => {
  const { host, port, user, password, database } = req.body;

  try {
    const connection = await mysql.createConnection({
      host,
      port,
      user,
      password,
      database,
    });

    const [tables] = await connection.query('SHOW TABLES');
    await connection.end();

    let tableNames: string[] = [];
    if (Array.isArray(tables)) {
      tableNames = tables.map((row: any) => String(Object.values(row)[0]));
    }

    return res.json({ ok: true, tables: tableNames });
  } catch (error: any) {
    return res.status(400).json({ ok: false, error: error.message });
  }
});

router.post('/postgres/test', async (req: Request, res: Response) => {
  const { host, port, user, password, database, ssl } = req.body;
  const pool = getPgPool({ host, port, user, password, database, ssl });

  try {
    const result = await pool.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
      ORDER BY table_name
    `);

    return res.json({
      ok: true,
      tables: result.rows.map((r: any) => r.table_name),
    });
  } catch (error: any) {
    return res.status(400).json({ ok: false, error: error.message });
  } finally {
    await pool.end().catch(() => undefined);
  }
});

router.post('/mongodb/test', async (req: Request, res: Response) => {
  const { host, port, user, password, database } = req.body;
  const auth =
    user && password
      ? `${encodeURIComponent(user)}:${encodeURIComponent(password)}@`
      : '';
  const uri = `mongodb://${auth}${host}:${port}`;

  try {
    const client = new MongoClient(uri);
    await client.connect();
    const mongoDb = client.db(database);
    const collections = await mongoDb.listCollections().toArray();
    await client.close();

    return res.json({
      ok: true,
      collections: collections.map((c: any) => c.name),
    });
  } catch (error: any) {
    return res.status(400).json({ ok: false, error: error.message });
  }
});

// =========================
// DATABASE SCHEMA ROUTES
// =========================

router.post('/mysql/schema', async (req: Request, res: Response) => {
  const { host, port, user, password, database, table } = req.body;

  if (!table) {
    return res.status(400).json({ ok: false, error: 'table_required' });
  }

  try {
    const connection = await mysql.createConnection({
      host,
      port,
      user,
      password,
      database,
    });

    const [rows] = await connection.query(
      `
      SELECT COLUMN_NAME as name, DATA_TYPE as type
      FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
      ORDER BY ORDINAL_POSITION
      `,
      [database, table]
    );

    await connection.end();
    return res.json({ ok: true, table, columns: rows });
  } catch (error: any) {
    return res.status(400).json({ ok: false, error: error.message });
  }
});

router.post('/postgres/schema', async (req: Request, res: Response) => {
  const { host, port, user, password, database, table, ssl } = req.body;

  if (!table) {
    return res.status(400).json({ ok: false, error: 'table_required' });
  }

  const pool = getPgPool({ host, port, user, password, database, ssl });

  try {
    const result = await pool.query(
      `
      SELECT column_name as name, data_type as type
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = $1
      ORDER BY ordinal_position
      `,
      [table]
    );

    return res.json({ ok: true, table, columns: result.rows });
  } catch (error: any) {
    return res.status(400).json({ ok: false, error: error.message });
  } finally {
    await pool.end().catch(() => undefined);
  }
});

router.post('/mongodb/schema', async (req: Request, res: Response) => {
  const { host, port, user, password, database, collection } = req.body;

  if (!collection) {
    return res.status(400).json({ ok: false, error: 'collection_required' });
  }

  const auth =
    user && password
      ? `${encodeURIComponent(user)}:${encodeURIComponent(password)}@`
      : '';
  const uri = `mongodb://${auth}${host}:${port}`;

  try {
    const client = new MongoClient(uri);
    await client.connect();
    const mongoDb = client.db(database);

    const docs = await mongoDb.collection(collection).find({}).limit(20).toArray();
    await client.close();

    const fieldMap = new Map<string, string>();

    for (const doc of docs) {
      Object.entries(doc).forEach(([key, value]) => {
        const inferredType =
          value === null
            ? 'null'
            : Array.isArray(value)
            ? 'array'
            : typeof value;
        if (!fieldMap.has(key)) fieldMap.set(key, inferredType);
      });
    }

    return res.json({
      ok: true,
      collection,
      columns: Array.from(fieldMap.entries()).map(([name, type]) => ({
        name,
        type,
      })),
    });
  } catch (error: any) {
    return res.status(400).json({ ok: false, error: error.message });
  }
});

// =========================
// DATABASE PREVIEW ROUTES
// =========================

router.post('/mysql/preview', async (req: Request, res: Response) => {
  const { host, port, user, password, database, table, limit = 10 } = req.body;

  if (!table) {
    return res.status(400).json({ ok: false, error: 'table_required' });
  }

  try {
    const connection = await mysql.createConnection({
      host,
      port,
      user,
      password,
      database,
    });

    const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 50);
    const sql = `SELECT * FROM ${quoteIdentifierByProvider("mysql", table)} LIMIT ${safeLimit}`;
    const [rows] = await connection.query(sql);

    await connection.end();
    return res.json({ ok: true, rows });
  } catch (error: any) {
    return res.status(400).json({ ok: false, error: error.message });
  }
});

router.post('/postgres/preview', async (req: Request, res: Response) => {
  const { host, port, user, password, database, table, ssl, limit = 10 } = req.body;

  if (!table) {
    return res.status(400).json({ ok: false, error: 'table_required' });
  }

  const pool = getPgPool({ host, port, user, password, database, ssl });

  try {
    const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 50);
    const sql = `SELECT * FROM ${quoteIdentifier(table)} LIMIT ${safeLimit}`;
    const result = await pool.query(sql);

    return res.json({ ok: true, rows: result.rows });
  } catch (error: any) {
    return res.status(400).json({ ok: false, error: error.message });
  } finally {
    await pool.end().catch(() => undefined);
  }
});

router.post('/mongodb/preview', async (req: Request, res: Response) => {
  const { host, port, user, password, database, collection, limit = 10 } = req.body;

  if (!collection) {
    return res.status(400).json({ ok: false, error: 'collection_required' });
  }

  const auth =
    user && password
      ? `${encodeURIComponent(user)}:${encodeURIComponent(password)}@`
      : '';
  const uri = `mongodb://${auth}${host}:${port}`;

  try {
    const client = new MongoClient(uri);
    await client.connect();
    const mongoDb = client.db(database);

    const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 50);
    const rows = await mongoDb.collection(collection).find({}).limit(safeLimit).toArray();

    await client.close();
    return res.json({ ok: true, rows });
  } catch (error: any) {
    return res.status(400).json({ ok: false, error: error.message });
  }
});

// =========================
// GENERIC HTTP API TEST
// =========================

router.post('/test', async (req: Request, res: Response) => {
  const start = Date.now();

  try {
    const { url, headers = {}, authType, apiKey, samplePath, timeoutMs = 10000 } =
      req.body;

    if (!url) {
      return res.status(400).json({ ok: false, error: 'url required' });
    }

    const fetchHeaders: any = { Accept: 'application/json', ...headers };
    if (authType === 'apiKey' && apiKey) {
      fetchHeaders.Authorization = `Bearer ${apiKey}`;
    }

    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeoutMs);

    logger.info('Integration test start', { url, timeoutMs });

    let resp: any;
    try {
      resp = await fetch(url, {
        method: 'GET',
        headers: fetchHeaders,
        signal: controller.signal,
      });
    } catch (ferr: any) {
      clearTimeout(id);
      logger.error('Fetch error during integration test', {
        url,
        errCode: ferr?.code || null,
        errName: ferr?.name || null,
        message: ferr?.message || String(ferr),
        stack: ferr?.stack ? String(ferr.stack).slice(0, 2000) : undefined,
        authProvided: !!fetchHeaders.Authorization,
      });
      return res.status(502).json({
        ok: false,
        error: 'upstream_fetch_error',
        message: ferr?.message || String(ferr),
        code: ferr?.code || null,
      });
    }

    clearTimeout(id);

    if (!resp || !resp.ok) {
      const status = resp?.status || 502;
      let bodyText = '';
      try {
        bodyText = await resp.text();
      } catch {
        bodyText = '';
      }

      logger.warn('Upstream returned non-OK', {
        status,
        bodySnippet: bodyText?.slice(0, 200),
      });

      return res.status(502).json({
        ok: false,
        error: 'upstream_error',
        status,
        rawBody: bodyText,
      });
    }

    let data: any = null;
    let rawText = '';

    try {
      data = await resp.json();
    } catch {
      try {
        rawText = await resp.text();
      } catch {
        rawText = '';
      }

      logger.warn('Upstream returned non-JSON', { url, snippet: rawText?.slice(0, 300) });
      return res.json({ ok: false, error: 'upstream_non_json', rawBody: rawText });
    }

    const items = samplePath ? accessPath(data, samplePath) : detectItems(data);
    const arr = Array.isArray(items) ? items : [];
    const sample = arr.slice(0, 5).map(normalizeProduct);

    logger.info('Integration test finished', {
      url,
      tookMs: Date.now() - start,
      sampleCount: sample.length,
    });

    return res.json({ ok: true, count: arr.length, sample });
  } catch (err: any) {
    logger.error('Integration test error', { error: err });
    return res.status(500).json({ ok: false, error: err.message || 'internal_error' });
  }
});

// =========================
// GENERIC HTTP API SYNC
// =========================

router.post('/sync', async (req: Request, res: Response) => {
  const start = Date.now();

  try {
    const userId = getUserId(req);
    const {
      url,
      headers = {},
      authType,
      apiKey,
      samplePath,
      timeoutMs = 20000,
      mapping,
    } = req.body;

    if (!url) {
      return res.status(400).json({ ok: false, error: 'url required' });
    }

    const fetchHeaders: any = { Accept: 'application/json', ...headers };
    if (authType === 'apiKey' && apiKey) {
      fetchHeaders.Authorization = `Bearer ${apiKey}`;
    }

    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeoutMs);

    logger.info('Integration sync start', { url });

    let resp: any;
    try {
      resp = await fetch(url, {
        method: 'GET',
        headers: fetchHeaders,
        signal: controller.signal,
      });
    } catch (ferr: any) {
      clearTimeout(id);
      logger.error('Fetch error during integration sync', {
        url,
        errCode: ferr?.code || null,
        errName: ferr?.name || null,
        message: ferr?.message || String(ferr),
        stack: ferr?.stack ? String(ferr.stack).slice(0, 2000) : undefined,
        authProvided: !!fetchHeaders.Authorization,
      });
      return res.status(502).json({
        ok: false,
        error: 'upstream_fetch_error',
        message: ferr?.message || String(ferr),
        code: ferr?.code || null,
      });
    }

    clearTimeout(id);

    if (!resp || !resp.ok) {
      const status = resp?.status || 502;
      let bodyText = '';
      try {
        bodyText = await resp.text();
      } catch {
        bodyText = '';
      }

      logger.warn('Upstream returned non-OK during sync', {
        status,
        bodySnippet: bodyText?.slice(0, 200),
      });

      return res.status(502).json({
        ok: false,
        error: 'upstream_error',
        status,
        rawBody: bodyText,
      });
    }

    let data: any = null;
    try {
      data = await resp.json();
    } catch {
      const rawText = await resp.text().catch(() => '');
      logger.warn('Upstream returned non-JSON during sync', {
        url,
        snippet: rawText?.slice(0, 300),
      });
      return res.json({ ok: false, error: 'upstream_non_json', rawBody: rawText });
    }

    const items = samplePath ? accessPath(data, samplePath) : detectItems(data);
    const arr = Array.isArray(items) ? items : [];
    let normalized = arr.map(normalizeProduct);

    if (mapping) {
      normalized = normalized.map((it) => applyMappingToNormalized(it, mapping));
      logger.info('Applied client mapping during sync', {
        url,
        mappingKeys: Object.keys(mapping || {}),
      });
    }

    const existing = await db.getProducts(userId);
    const existingSKUs = new Set(existing.map((p) => p.sku.toString().toLowerCase()));
    const toCreate = normalized.filter(
      (p) => p.sku && !existingSKUs.has(p.sku.toString().toLowerCase())
    );

    if (toCreate.length === 0) {
      logger.info('Integration sync finished - nothing to import', {
        url,
        tookMs: Date.now() - start,
      });
      return res.json({ ok: true, count: normalized.length, imported: 0, products: [] });
    }

    const createPayload = toCreate.map((p) => ({
      sku: p.sku,
      name: p.name || p.sku,
      category: p.category || '',
      listPrice: p.listPrice || 0,
      costPrice: p.costPrice || 0,
      stock: p.stock || 0,
      active: true,
      description: p.description || '',
    }));

    const created = await db.bulkCreateProducts(userId, createPayload as any);

    logger.info('Integration sync finished', {
      url,
      tookMs: Date.now() - start,
      imported: created.length,
    });

    return res.json({
      ok: true,
      count: normalized.length,
      imported: created.length,
      products: created,
    });
  } catch (err: any) {
    logger.error('Integration sync error', { error: err });
    return res.status(500).json({ ok: false, error: err.message || 'internal_error' });
  }
});

// =========================
// DATABASE SYNC
// =========================

router.post('/database/test', async (req: Request, res: Response) => {
  try {
    const { provider } = req.body;

    if (provider === 'mysql') {
      const { host, port, user, password, database } = req.body.connection || req.body;
      const connection = await mysql.createConnection({ host, port, user, password, database });
      await connection.ping();
      await connection.end();
      return res.json({ ok: true });
    }

    if (provider === 'postgresql' || provider === 'postgres') {
      const { host, port, user, password, database, ssl } =
        req.body.connection || req.body;
      const pool = getPgPool({ host, port, user, password, database, ssl });
      await pool.query('SELECT 1');
      await pool.end();
      return res.json({ ok: true });
    }

    if (provider === 'mongodb') {
      const { host, port, user, password, database } = req.body.connection || req.body;
      const auth =
        user && password
          ? `${encodeURIComponent(user)}:${encodeURIComponent(password)}@`
          : '';
      const uri = `mongodb://${auth}${host}:${port}`;
      const client = new MongoClient(uri);
      await client.connect();
      await client.db(database).command({ ping: 1 });
      await client.close();
      return res.json({ ok: true });
    }

    return res.status(400).json({ ok: false, error: 'unsupported_provider' });
  } catch (err: any) {
    logger.error('Database integration test error', { error: err });
    return res.status(400).json({ ok: false, error: err.message || 'database_test_failed' });
  }
});

router.post('/database/sync', async (req: Request, res: Response) => {
  const start = Date.now();

  try {
    const userId = getUserId(req);
    const {
      provider,
      connection,
      entityType = 'product',
      selectedTable,
      selectedCollection,
      mapping,
    } = req.body;

    if (!provider) {
      return res.status(400).json({ ok: false, error: 'provider_required' });
    }

    let rows: any[] = [];

    if (provider === 'mysql') {
      if (!selectedTable) {
        return res.status(400).json({ ok: false, error: 'selectedTable_required' });
      }

      const conn = await mysql.createConnection(connection);
      const sql = `SELECT * FROM ${quoteIdentifierByProvider(provider, selectedTable)} LIMIT 1000`;
      const [result] = await conn.query(sql);
      rows = Array.isArray(result) ? result : [];
      await conn.end();
    } else if (provider === 'postgresql' || provider === 'postgres') {
      if (!selectedTable) {
        return res.status(400).json({ ok: false, error: 'selectedTable_required' });
      }

      const pool = getPgPool(connection);
      const sql = `SELECT * FROM ${quoteIdentifier(selectedTable)} LIMIT 1000`;
      const result = await pool.query(sql);
      rows = result.rows || [];
      await pool.end().catch(() => undefined);
    } else if (provider === 'mongodb') {
      if (!selectedCollection) {
        return res.status(400).json({ ok: false, error: 'selectedCollection_required' });
      }

      const auth =
        connection?.user && connection?.password
          ? `${encodeURIComponent(connection.user)}:${encodeURIComponent(connection.password)}@`
          : '';
      const uri = `mongodb://${auth}${connection.host}:${connection.port}`;
      const client = new MongoClient(uri);
      await client.connect();

      const mongoDb = client.db(connection.database);
      rows = await mongoDb.collection(selectedCollection).find({}).limit(1000).toArray();

      await client.close();
    } else {
      return res.status(400).json({ ok: false, error: 'unsupported_provider' });
    }

    if (entityType === 'client') {
      const customers = normalizeDatabaseCustomers(rows, mapping);
      logger.info('Database client sync preview completed', {
        provider,
        count: customers.length,
        tookMs: Date.now() - start,
      });

      return res.json({
        ok: true,
        count: customers.length,
        imported: 0,
        entityType: 'client',
        customers,
        message:
          'Client sync normalization completed. Persistence for customers must be implemented in databaseService.',
      });
    }

    const normalized = normalizeDatabaseProducts(rows, mapping);
    const existing = await db.getProducts(userId);
    const existingSKUs = new Set(existing.map((p) => p.sku.toString().toLowerCase()));

    const toCreate = normalized.filter(
      (p) => p.sku && !existingSKUs.has(p.sku.toString().toLowerCase())
    );

    if (toCreate.length === 0) {
      logger.info('Database sync finished - nothing to import', {
        provider,
        tookMs: Date.now() - start,
      });
      return res.json({
        ok: true,
        count: normalized.length,
        imported: 0,
        entityType: 'product',
        products: [],
      });
    }

    const createPayload = toCreate.map((p) => ({
      sku: p.sku,
      name: p.name || p.sku,
      category: p.category || '',
      listPrice: p.listPrice || 0,
      costPrice: p.costPrice || 0,
      stock: p.stock || 0,
      active: true,
      description: p.description || '',
    }));

    const created = await db.bulkCreateProducts(userId, createPayload as any);

    logger.info('Database sync finished', {
      provider,
      tookMs: Date.now() - start,
      imported: created.length,
    });

    return res.json({
      ok: true,
      count: normalized.length,
      imported: created.length,
      entityType: 'product',
      products: created,
    });
  } catch (err: any) {
    logger.error('Database sync error', { error: err });
    return res.status(500).json({ ok: false, error: err.message || 'internal_error' });
  }
});

// =========================
// SAVE / LIST INTEGRATIONS
// =========================

router.post('/', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const config = req.body;

    const isApiIntegration = Boolean(config?.url);
    const isDatabaseIntegration = config?.type === 'database' || Boolean(config?.provider);

    if (!config || !config.name || (!isApiIntegration && !isDatabaseIntegration)) {
      return res.status(400).json({ ok: false, error: 'invalid_config' });
    }

    const saved = await db.saveIntegration(userId, config);
    return res.status(201).json({ ok: true, data: saved });
  } catch (err: any) {
    logger.error('Save integration error', { error: err });
    return res.status(500).json({ ok: false, error: err.message || 'internal_error' });
  }
});

router.get('/', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const items = await db.getIntegrations(userId);
    return res.json({ ok: true, data: items });
  } catch (err: any) {
    logger.error('List integrations error', { error: err });
    return res.status(500).json({ ok: false, error: err.message || 'internal_error' });
  }
});

export default router;