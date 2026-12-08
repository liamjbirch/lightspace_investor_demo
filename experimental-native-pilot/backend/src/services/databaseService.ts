import { logger } from '../utils/logger';
import crypto from 'crypto';
import { getPool } from '../config/database';

// Database models
export interface Product {
  id: string;
  userId: string;
  sku: string;
  name: string;
  category: string;
  description?: string;
  listPrice: number;
  costPrice: number;
  stock: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerTier {
  id: string;
  orgId: string;
  createdBy?: string | null;
  name: string;
  description: string;
  discountPercent: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessRule {
  id: string;
  userId: string;
  name: string;
  description: string;
  category: string;
  inputs: string[];
  outputs: string[];
  logic: string;
  enabled: boolean;
  priority: number;
  createdAt: string;
  updatedAt: string;
}

export interface EmailLabel {
  id: string;
  userId: string;
  name: string;
  color: string;
  rules: string;
  voiceInstructions?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmailAccount {
  id: string;
  userId: string;
  email: string;
  provider: 'gmail' | 'outlook';
  status: 'connected' | 'disconnected' | 'error';
  connectedAt?: string;
  accessToken?: string;
  refreshToken?: string;
}

class DatabaseService {
  private businessRules: Map<string, BusinessRule[]> = new Map();
  private emailLabels: Map<string, EmailLabel[]> = new Map();
  private emailAccounts: Map<string, EmailAccount[]> = new Map();

  // =========================
  // HELPERS
  // =========================

  private async resolveUserOrg(userIdOrEmail: string): Promise<{ userId: string; orgId: string }> {
    const pool = getPool();

    let userResult;
    if (userIdOrEmail.includes('@')) {
      userResult = await pool.query(
        'SELECT id, org_id FROM users WHERE email = $1 LIMIT 1',
        [userIdOrEmail]
      );
    } else {
      userResult = await pool.query(
        'SELECT id, org_id FROM users WHERE id = $1 LIMIT 1',
        [userIdOrEmail]
      );
    }

    if (userResult.rows.length > 0) {
      return {
        userId: userResult.rows[0].id,
        orgId: userResult.rows[0].org_id,
      };
    }

    if (!userIdOrEmail.includes('@')) {
      throw new Error('User not found');
    }

    const orgResult = await pool.query(
      'INSERT INTO organizations (name) VALUES ($1) RETURNING id',
      [`${userIdOrEmail}'s Organization`]
    );
    const orgId = orgResult.rows[0].id;

    const createdUserResult = await pool.query(
      'INSERT INTO users (org_id, email, name) VALUES ($1, $2, $3) RETURNING id, org_id',
      [orgId, userIdOrEmail, userIdOrEmail.split('@')[0]]
    );

    return {
      userId: createdUserResult.rows[0].id,
      orgId: createdUserResult.rows[0].org_id,
    };
  }

  private async resolveIntegrationProviderId(config: any): Promise<string> {
    const pool = getPool();
    const providedId = typeof config?.provider_id === 'string' ? config.provider_id : '';
    const providedName = typeof config?.name === 'string' ? config.name.trim() : '';

    if (providedId) {
      const existingById = await pool.query(
        'SELECT id FROM integration_providers WHERE id = $1 LIMIT 1',
        [providedId]
      );

      if (existingById.rows.length > 0) {
        return existingById.rows[0].id;
      }
    }

    if (providedName) {
      const existingByName = await pool.query(
        'SELECT id FROM integration_providers WHERE LOWER(name) = LOWER($1) LIMIT 1',
        [providedName]
      );

      if (existingByName.rows.length > 0) {
        return existingByName.rows[0].id;
      }
    }

    const normalizedType = String(config?.type || '').toLowerCase();
    const providerType = ['crm', 'database', 'communication'].includes(normalizedType)
      ? normalizedType.toUpperCase()
      : ['slack', 'email', 'sms', 'voice', 'whatsapp', 'teams', 'web'].includes(normalizedType)
        ? 'COMMUNICATION'
        : 'ERP';

    const providerId = providedId || crypto.randomUUID();
    const providerName = providedName || 'Custom Integration';
    const description =
      config?.description || `Auto-created provider for ${providerName}`;

    logger.warn('Integration provider missing; creating it on demand', {
      providerId,
      providerName,
      providerType,
    });

    const createdProvider = await pool.query(
      `INSERT INTO integration_providers (id, name, type, capabilities, config_schema, status, description)
       VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, 'available', $6)
       ON CONFLICT (name) DO UPDATE
       SET type = EXCLUDED.type,
           status = EXCLUDED.status,
           description = COALESCE(integration_providers.description, EXCLUDED.description)
       RETURNING id`,
      [
        providerId,
        providerName,
        providerType,
        JSON.stringify(config?.capabilities || []),
        JSON.stringify(config?.config_schema || {}),
        description,
      ]
    );

    return createdProvider.rows[0].id;
  }

  private async resolveCategoryId(
    orgId: string,
    categoryName?: string | null,
    transactionClient?: import('pg').PoolClient
  ): Promise<string | null> {
    if (!categoryName || !categoryName.trim()) return null;

    const pool = transactionClient || getPool();
    const cleanName = categoryName.trim();

    const existing = await pool.query(
      `
        SELECT id
        FROM product_categories
        WHERE org_id = $1
          AND LOWER(name) = LOWER($2)
        LIMIT 1
      `,
      [orgId, cleanName]
    );

    if (existing.rows.length > 0) {
      return existing.rows[0].id;
    }

    const created = await pool.query(
      `
        INSERT INTO product_categories (org_id, name)
        VALUES ($1, $2)
        RETURNING id
      `,
      [orgId, cleanName]
    );

    return created.rows[0].id;
  }

  private buildSearchVariants(searchTerm: string): string[] {
    const normalized = String(searchTerm || '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();

    if (!normalized) return [];

    const tokens = normalized.split(' ').filter(Boolean);
    const trimmedTokens = /^\d+(?:\.\d+)?$/.test(tokens[0] || '') ? tokens.slice(1) : tokens;
    const variants = new Set<string>([normalized]);

    const sourceTokens = trimmedTokens.length > 0 ? trimmedTokens : tokens;
    for (let start = 0; start < sourceTokens.length; start += 1) {
      const suffix = sourceTokens.slice(start).join(' ').trim();
      if (suffix.length >= 2) {
        variants.add(suffix);
      }
    }

    return [...variants];
  }

  private async queryProductsBySearchTerm(
    userId: string,
    searchTerm: string,
    limit: number,
    offset: number
  ): Promise<any[]> {
    const userWhere = userId.includes('@') ? 'u.email = $1' : 'u.id = $1';
    const params: any[] = [userId, searchTerm, limit, offset];

    const result = await getPool().query(
      `
        WITH searchable_products AS (
          SELECT
            p.id,
            p.org_id as "userId",
            p.sku,
            p.name,
            COALESCE(c.name, '') as category,
            p.description,
            p.base_price as "listPrice",
            p.cost_price as "costPrice",
            p.inventory_qty as stock,
            CASE WHEN p.status = 'active' THEN true ELSE false END as active,
            p.created_at as "createdAt",
            p.updated_at as "updatedAt",
            to_tsvector(
              'simple',
              LOWER(
                COALESCE(p.name, '') || ' ' ||
                COALESCE(p.sku, '') || ' ' ||
                COALESCE(p.description, '') || ' ' ||
                COALESCE(c.name, '')
              )
            ) AS searchable_tsv,
            GREATEST(
              similarity(LOWER(COALESCE(p.name, '')), LOWER($2)),
              similarity(LOWER(COALESCE(p.sku, '')), LOWER($2)),
              similarity(LOWER(COALESCE(p.description, '')), LOWER($2)),
              similarity(LOWER(COALESCE(c.name, '')), LOWER($2))
            ) AS trigram_rank
          FROM products p
          INNER JOIN users u ON p.org_id = u.org_id
          LEFT JOIN product_categories c ON p.category_id = c.id
          WHERE ${userWhere}
        )
        SELECT
          id,
          "userId",
          sku,
          name,
          category,
          description,
          "listPrice",
          "costPrice",
          stock,
          active,
          "createdAt",
          "updatedAt"
        FROM searchable_products
        WHERE
          searchable_tsv @@ plainto_tsquery('simple', LOWER($2))
          OR name ILIKE ('%' || $2 || '%')
          OR sku ILIKE ('%' || $2 || '%')
          OR COALESCE(description, '') ILIKE ('%' || $2 || '%')
          OR COALESCE(category, '') ILIKE ('%' || $2 || '%')
          OR trigram_rank >= 0.2
        ORDER BY
          (
            ts_rank_cd(searchable_tsv, plainto_tsquery('simple', LOWER($2))) * 2
            + trigram_rank
          ) DESC,
          name ASC
        LIMIT $3 OFFSET $4
      `,
      params
    );

    return result.rows;
  }

  // ============= PRODUCTS =============

  async createProduct(
    userIdOrEmail: string,
    productData: Omit<Product, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ): Promise<Product> {
    try {
      const { orgId } = await this.resolveUserOrg(userIdOrEmail);
      const categoryId = await this.resolveCategoryId(orgId, productData.category);

      const result = await getPool().query(
  `
    INSERT INTO products (
      org_id,
      sku,
      name,
      base_price,
      cost_price,
      status,
      inventory_qty,
      category_id,
      description
    )
    VALUES ($1, TRIM($2), $3, $4, $5, $6, $7, $8, $9)
    ON CONFLICT (org_id, LOWER(TRIM(sku)))
    WHERE sku IS NOT NULL AND TRIM(sku) <> ''
    DO UPDATE SET
      name = EXCLUDED.name,
      base_price = EXCLUDED.base_price,
      cost_price = EXCLUDED.cost_price,
      status = EXCLUDED.status,
      inventory_qty = EXCLUDED.inventory_qty,
      category_id = EXCLUDED.category_id,
      description = EXCLUDED.description,
      updated_at = NOW()
    RETURNING
      id,
      org_id as "userId",
      sku,
      name,
      description,
      base_price as "listPrice",
      cost_price as "costPrice",
      inventory_qty as stock,
      status,
      created_at as "createdAt",
      updated_at as "updatedAt",
      category_id
  `,
  [
    orgId,
    productData.sku,
    productData.name,
    productData.listPrice,
    productData.costPrice,
    productData.active ? 'active' : 'archived',
    productData.stock || 0,
    categoryId,
    productData.description || null,
  ]
);

      const dbProduct = result.rows[0];

      let categoryName = productData.category || '';
      if (dbProduct.category_id) {
        const catRes = await getPool().query(
          'SELECT name FROM product_categories WHERE id = $1',
          [dbProduct.category_id]
        );
        if (catRes.rows.length > 0) {
          categoryName = catRes.rows[0].name;
        }
      }

      const product: Product = {
        id: dbProduct.id,
        userId: userIdOrEmail,
        sku: dbProduct.sku,
        name: dbProduct.name,
        category: categoryName,
        description: dbProduct.description || '',
        listPrice: parseFloat(dbProduct.listPrice),
        costPrice: parseFloat(dbProduct.costPrice),
        stock: Number(dbProduct.stock) || 0,
        active: dbProduct.status === 'active',
        createdAt: dbProduct.createdAt,
        updatedAt: dbProduct.updatedAt,
      };

      logger.info('Product created in PostgreSQL', {
        userId: userIdOrEmail,
        productId: product.id,
        sku: product.sku,
      });

      return product;
    } catch (error) {
      logger.error('Error creating product in PostgreSQL', {
        error: error instanceof Error ? error.stack || error.message : error,
        userId: userIdOrEmail,
        productData,
      });
      throw error;
    }
  }

  async getProducts(
    userId: string,
    options: { limit?: number; offset?: number; search?: string } = {}
  ): Promise<Product[]> {
    try {
      const { limit = 500, offset = 0, search } = options;

      const searchTerm = search?.trim();

      let result;

      if (searchTerm) {
        const searchVariants = this.buildSearchVariants(searchTerm);
        const merged = new Map<string, any>();

        for (const variant of searchVariants) {
          const rows = await this.queryProductsBySearchTerm(userId, variant, limit, offset);
          for (const row of rows) {
            if (!merged.has(row.id)) {
              merged.set(row.id, row);
            }
          }

          if (merged.size >= limit) {
            break;
          }
        }

        result = { rows: [...merged.values()].slice(0, limit) };
      } else {
        const userWhere = userId.includes('@') ? 'u.email = $1' : 'u.id = $1';
        const params: any[] = [userId, limit, offset];
        result = await getPool().query(
          `
            SELECT
              p.id,
              p.org_id as "userId",
              p.sku,
              p.name,
              COALESCE(c.name, '') as category,
              p.description,
              p.base_price as "listPrice",
              p.cost_price as "costPrice",
              p.inventory_qty as stock,
              CASE WHEN p.status = 'active' THEN true ELSE false END as active,
              p.created_at as "createdAt",
              p.updated_at as "updatedAt"
            FROM products p
            INNER JOIN users u ON p.org_id = u.org_id
            LEFT JOIN product_categories c ON p.category_id = c.id
            WHERE ${userWhere}
            ORDER BY p.name ASC
            LIMIT $2 OFFSET $3
          `,
          params
        );
      }

      logger.info('Retrieved products from DB', { userId, count: result.rows.length, search, limit, offset });

      return result.rows.map((row: any) => ({
        ...row,
        description: row.description || '',
        listPrice: parseFloat(row.listPrice),
        costPrice: parseFloat(row.costPrice),
        stock: Number(row.stock) || 0,
      }));
    } catch (error) {
      logger.error('Error retrieving products from PostgreSQL', {
        error: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        userId,
      });
      throw error;
    }
  }

  async countProducts(userId: string, search?: string): Promise<number> {
    try {
      const searchTerm = search?.trim();

      if (searchTerm) {
        const searchVariants = this.buildSearchVariants(searchTerm);
        const uniqueIds = new Set<string>();

        for (const variant of searchVariants) {
          let offset = 0;
          while (true) {
            const rows = await this.queryProductsBySearchTerm(userId, variant, 1000, offset);
            if (!rows.length) break;

            for (const row of rows) {
              if (row.id) {
                uniqueIds.add(String(row.id));
              }
            }

            if (rows.length < 1000) {
              break;
            }

            offset += 1000;
          }
        }

        return uniqueIds.size;
      } else {
        const userWhere = userId.includes('@') ? 'u.email = $1' : 'u.id = $1';
        const params: any[] = [userId];
        const result = await getPool().query(
          `
            SELECT COUNT(*) as total
            FROM products p
            INNER JOIN users u ON p.org_id = u.org_id
            LEFT JOIN product_categories c ON p.category_id = c.id
            WHERE ${userWhere}
          `,
          params
        );
        return parseInt(result.rows[0].total, 10);
      }
    } catch {
      return 0;
    }
  }

  async getProductById(userId: string, productId: string): Promise<Product | null> {
    try {
      let result;

      if (userId.includes('@')) {
        result = await getPool().query(
          `
            SELECT
              p.id,
              p.org_id as "userId",
              p.sku,
              p.name,
              COALESCE(c.name, '') as category,
              p.description,
              p.base_price as "listPrice",
              p.cost_price as "costPrice",
              p.inventory_qty as stock,
              CASE WHEN p.status = 'active' THEN true ELSE false END as active,
              p.created_at as "createdAt",
              p.updated_at as "updatedAt"
            FROM products p
            INNER JOIN users u ON p.org_id = u.org_id
            LEFT JOIN product_categories c ON p.category_id = c.id
            WHERE u.email = $1 AND p.id = $2
            LIMIT 1
          `,
          [userId, productId]
        );
      } else {
        result = await getPool().query(
          `
            SELECT
              p.id,
              p.org_id as "userId",
              p.sku,
              p.name,
              COALESCE(c.name, '') as category,
              p.description,
              p.base_price as "listPrice",
              p.cost_price as "costPrice",
              p.inventory_qty as stock,
              CASE WHEN p.status = 'active' THEN true ELSE false END as active,
              p.created_at as "createdAt",
              p.updated_at as "updatedAt"
            FROM products p
            INNER JOIN users u ON p.org_id = u.org_id
            LEFT JOIN product_categories c ON p.category_id = c.id
            WHERE u.id = $1 AND p.id = $2
            LIMIT 1
          `,
          [userId, productId]
        );
      }

      if (result.rows.length === 0) {
        logger.warn('Product not found', { userId, productId });
        return null;
      }

      return {
        ...result.rows[0],
        description: result.rows[0].description || '',
        listPrice: parseFloat(result.rows[0].listPrice),
        costPrice: parseFloat(result.rows[0].costPrice),
        stock: Number(result.rows[0].stock) || 0,
      };
    } catch (error) {
      logger.error('Error retrieving product from PostgreSQL', { error, userId, productId });
      throw error;
    }
  }

  async updateProduct(
    userId: string,
    productId: string,
    updates: Partial<Omit<Product, 'id' | 'userId' | 'createdAt'>>
  ): Promise<Product | null> {
    try {
      const { orgId } = await this.resolveUserOrg(userId);
      const current = await this.getProductById(userId, productId);

      if (!current) {
        logger.warn('Product not found for update', { userId, productId });
        return null;
      }

      const categoryId =
        updates.category !== undefined
          ? await this.resolveCategoryId(orgId, updates.category)
          : await this.resolveCategoryId(orgId, current.category);

      const result = await getPool().query(
        `
          UPDATE products
          SET
            sku = $1,
            name = $2,
            base_price = $3,
            cost_price = $4,
            status = $5,
            inventory_qty = $6,
            category_id = $7,
            description = $8,
            updated_at = NOW()
          WHERE id = $9 AND org_id = $10
          RETURNING
            id,
            org_id as "userId",
            sku,
            name,
            description,
            base_price as "listPrice",
            cost_price as "costPrice",
            inventory_qty as stock,
            status,
            created_at as "createdAt",
            updated_at as "updatedAt",
            category_id
        `,
        [
          updates.sku ?? current.sku,
          updates.name ?? current.name,
          updates.listPrice ?? current.listPrice,
          updates.costPrice ?? current.costPrice,
          (updates.active ?? current.active) ? 'active' : 'archived',
          updates.stock ?? current.stock,
          categoryId,
          updates.description ?? current.description ?? null,
          productId,
          orgId,
        ]
      );

      if (result.rows.length === 0) {
        logger.warn('Product not found for update in DB', { userId, productId });
        return null;
      }

      const dbProduct = result.rows[0];

      let categoryName = updates.category ?? current.category;
      if (dbProduct.category_id) {
        const catRes = await getPool().query(
          'SELECT name FROM product_categories WHERE id = $1',
          [dbProduct.category_id]
        );
        if (catRes.rows.length > 0) {
          categoryName = catRes.rows[0].name;
        }
      }

      logger.info('Product updated in DB', { userId, productId });

      return {
        id: dbProduct.id,
        userId,
        sku: dbProduct.sku,
        name: dbProduct.name,
        category: categoryName || '',
        description: dbProduct.description || '',
        listPrice: parseFloat(dbProduct.listPrice),
        costPrice: parseFloat(dbProduct.costPrice),
        stock: Number(dbProduct.stock) || 0,
        active: dbProduct.status === 'active',
        createdAt: dbProduct.createdAt,
        updatedAt: dbProduct.updatedAt,
      };
    } catch (error) {
      logger.error('Error updating product in PostgreSQL', { error, userId, productId });
      throw error;
    }
  }

  async deleteProduct(userId: string, productId: string): Promise<boolean> {
    try {
      const { orgId } = await this.resolveUserOrg(userId);

      const result = await getPool().query(
        'DELETE FROM products WHERE id = $1 AND org_id = $2',
        [productId, orgId]
      );

      if (result.rowCount === 0) {
        logger.warn('Product not found for deletion', { userId, productId });
        return false;
      }

      logger.info('Product deleted from DB', { userId, productId });
      return true;
    } catch (error) {
      logger.error('Error deleting product', { error, userId, productId });
      throw error;
    }
  }

  async bulkDeleteProducts(userId: string, productIds: string[]): Promise<string[]> {
    try {
      const { orgId } = await this.resolveUserOrg(userId);
      const uniqueIds = Array.from(
        new Set(
          productIds.filter(
            (id): id is string => typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
          )
        )
      );

      if (uniqueIds.length === 0) {
        return [];
      }

      const result = await getPool().query(
        'DELETE FROM products WHERE org_id = $1 AND id = ANY($2::uuid[]) RETURNING id',
        [orgId, uniqueIds]
      );

      const deletedIds = result.rows.map((row) => row.id as string);

      logger.info('Bulk deleted products from DB', {
        userId,
        orgId,
        requestedCount: uniqueIds.length,
        deletedCount: deletedIds.length,
      });

      return deletedIds;
    } catch (error) {
      logger.error('Error bulk deleting products', { error, userId, productIds });
      throw error;
    }
  }

  async bulkCreateProducts(
    userId: string,
    productsData: Omit<Product, 'id' | 'userId' | 'createdAt' | 'updatedAt'>[],
    transactionClient?: import('pg').PoolClient
  ): Promise<Product[]> {
    try {
      const { orgId } = await this.resolveUserOrg(userId);
      const createdProducts: Product[] = [];

      for (const p of productsData) {
        const client = transactionClient || await getPool().connect();

        try {
          const categoryId = await this.resolveCategoryId(orgId, p.category, transactionClient);

          const result = await client.query(
  `
    INSERT INTO products (
      org_id,
      name,
      sku,
      base_price,
      cost_price,
      status,
      inventory_qty,
      category_id,
      description
    )
    VALUES ($1, $2, TRIM($3), $4, $5, $6, $7, $8, $9)
    ON CONFLICT (org_id, LOWER(TRIM(sku)))
    WHERE sku IS NOT NULL AND TRIM(sku) <> ''
    DO UPDATE SET
      name = EXCLUDED.name,
      base_price = EXCLUDED.base_price,
      cost_price = EXCLUDED.cost_price,
      status = EXCLUDED.status,
      inventory_qty = EXCLUDED.inventory_qty,
      category_id = EXCLUDED.category_id,
      description = EXCLUDED.description,
      updated_at = NOW()
    RETURNING
      id,
      org_id as "userId",
      name,
      sku,
      description,
      base_price as "listPrice",
      cost_price as "costPrice",
      inventory_qty as stock,
      status,
      created_at as "createdAt",
      updated_at as "updatedAt"
  `,
  [
    orgId,
    p.name,
    p.sku,
    p.listPrice,
    p.costPrice,
    p.active ? 'active' : 'archived',
    p.stock || 0,
    categoryId,
    p.description || null,
  ]
);

          const dbProduct = result.rows[0];

          createdProducts.push({
            id: dbProduct.id,
            userId,
            name: dbProduct.name,
            sku: dbProduct.sku,
            category: p.category || '',
            description: dbProduct.description || '',
            listPrice: parseFloat(dbProduct.listPrice),
            costPrice: parseFloat(dbProduct.costPrice),
            stock: Number(dbProduct.stock) || 0,
            active: dbProduct.status === 'active',
            createdAt: dbProduct.createdAt,
            updatedAt: dbProduct.updatedAt,
          });
        } catch (productError) {
          if (transactionClient) throw productError;
          logger.error('Error creating product in bulkCreateProducts', {
            error:
              productError instanceof Error
                ? productError.stack || productError.message
                : productError,
            userId,
            productData: p,
          });
        } finally {
          if (!transactionClient) client.release();
        }
      }

      logger.info('Bulk products created in PostgreSQL', {
        userId,
        count: createdProducts.length,
      });

      return createdProducts;
    } catch (error) {
      logger.error('Error bulk creating products', {
        error: error instanceof Error ? error.stack || error.message : error,
        userId,
        productsData,
      });
      throw error;
    }
  }

  // ============= BUSINESS RULES =============

  async getBusinessRules(userId: string): Promise<BusinessRule[]> {
    try {
      const { orgId } = await this.resolveUserOrg(userId);

      const result = await getPool().query(
        `
          SELECT
    id,
    name,
    description,
    trigger_type,
    category_id,
    priority,
    active,
    conditions,
    actions,
    created_by,
    created_at,
    updated_at
    FROM business_rules
    WHERE org_id = $1
    ORDER BY priority DESC, created_at DESC;
        `,
        [orgId]
      );

      logger.info('Retrieved business rules from DB', {
        userId,
        orgId,
        count: result.rowCount,
      });

      return result.rows.map((row: any) => ({
        id: row.id,
        userId,
        name: row.name,
        description: row.description,
        category: row.trigger_type,
        inputs: Array.isArray(row.conditions)
          ? row.conditions
          : JSON.parse(row.conditions || '[]'),
        outputs: Array.isArray(row.actions)
          ? row.actions
          : JSON.parse(row.actions || '[]'),
        logic: '',
        enabled: row.active,
        priority: row.priority,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));
    } catch (error) {
      logger.error('Error retrieving business rules from DB', { error, userId });
      throw error;
    }
  }

  async getBusinessRulesQuote(userId: string): Promise<BusinessRule[]> {
    try {
      const { orgId } = await this.resolveUserOrg(userId);

      const result = await getPool().query(
        `
          SELECT
    id,
    name,
    description,
    trigger_type,
    category_id,
    priority,
    active,
    conditions,
    actions,
    created_by,
    created_at,
    updated_at
    FROM business_rules
    WHERE org_id = $1
      AND active = true
    ORDER BY priority DESC, created_at DESC;
        `,
        [orgId]
      );

      logger.info('Retrieved business rules from DB', {
        userId,
        orgId,
        count: result.rowCount,
      });

      return result.rows.map((row: any) => ({
        id: row.id,
        userId,
        name: row.name,
        description: row.description,
        category: row.trigger_type,
        inputs: Array.isArray(row.conditions)
          ? row.conditions
          : JSON.parse(row.conditions || '[]'),
        outputs: Array.isArray(row.actions)
          ? row.actions
          : JSON.parse(row.actions || '[]'),
        logic: '',
        enabled: row.active,
        priority: row.priority,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));
    } catch (error) {
      logger.error('Error retrieving business rules from DB', { error, userId });
      throw error;
    }
  }

  async getBusinessRuleById(userId: string, ruleId: string): Promise<BusinessRule | null> {
    try {
      const { orgId } = await this.resolveUserOrg(userId);

      const result = await getPool().query(
        `
          SELECT
            id,
            name,
            description,
            trigger_type,
            category_id,
            priority,
            active,
            conditions,
            actions,
            created_by,
            created_at,
            updated_at
          FROM business_rules
          WHERE id = $1 AND org_id = $2
          LIMIT 1
        `,
        [ruleId, orgId]
      );

      if (result.rows.length === 0) {
        logger.warn('Business rule not found', { userId, ruleId });
        return null;
      }

      const row = result.rows[0];

      return {
        id: row.id,
        userId,
        name: row.name,
        description: row.description,
        category: row.trigger_type,
        inputs: Array.isArray(row.conditions)
          ? row.conditions
          : JSON.parse(row.conditions || '[]'),
        outputs: Array.isArray(row.actions)
          ? row.actions
          : JSON.parse(row.actions || '[]'),
        logic: '',
        enabled: row.active,
        priority: row.priority,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    } catch (error) {
      logger.error('Error retrieving business rule from DB', { error, userId, ruleId });
      throw error;
    }
  }

  async createBusinessRule(
    userId: string,
    ruleData: Omit<BusinessRule, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ): Promise<BusinessRule> {
    try {
      const { orgId, userId: createdBy } = await this.resolveUserOrg(userId);

      const result = await getPool().query(
        `
          INSERT INTO business_rules (
            org_id,
            name,
            description,
            category_id,
            priority,
            active,
            trigger_type,
            conditions,
            actions,
            created_by,
            created_at,
            updated_at
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW(), NOW())
          RETURNING
            id,
            name,
            description,
            category_id,
            priority,
            active,
            trigger_type,
            conditions,
            actions,
            created_by,
            created_at,
            updated_at
        `,
        [
          orgId,
          ruleData.name,
          ruleData.description || '',
          null,
          ruleData.priority ?? 0,
          ruleData.enabled ?? true,
          ruleData.category || 'on_request_received',
          JSON.stringify(ruleData.inputs || []),
          JSON.stringify(ruleData.outputs || []),
          createdBy,
        ]
      );

      const dbRule = result.rows[0];

      const rule: BusinessRule = {
        id: dbRule.id,
        userId,
        name: dbRule.name,
        description: dbRule.description,
        category: dbRule.trigger_type,
        inputs: Array.isArray(dbRule.conditions)
          ? dbRule.conditions
          : JSON.parse(dbRule.conditions || '[]'),
        outputs: Array.isArray(dbRule.actions)
          ? dbRule.actions
          : JSON.parse(dbRule.actions || '[]'),
        logic: '',
        enabled: dbRule.active,
        priority: dbRule.priority,
        createdAt: dbRule.created_at,
        updatedAt: dbRule.updated_at,
      };

      logger.info('Business rule created in PostgreSQL', {
        userId,
        ruleId: rule.id,
        name: rule.name,
      });

      return rule;
    } catch (error) {
      logger.error('Error creating business rule in PostgreSQL', { error, userId });
      throw error;
    }
  }

  async updateBusinessRule(
    userId: string,
    ruleId: string,
    updates: Partial<Omit<BusinessRule, 'id' | 'userId' | 'createdAt'>>
  ): Promise<BusinessRule | null> {
    try {
      const userResult = await getPool().query(
        'SELECT org_id, id as user_id FROM users WHERE email = $1',
        [userId]
      );

      if (userResult.rows.length === 0) {
        logger.warn('User not found for business rule update', { userId, ruleId });
        return null;
      }

      const orgId = userResult.rows[0].org_id;
      const createdBy = userResult.rows[0].user_id;

      logger.info('Updating business rule in DB', {
        userId,
        orgId,
        ruleId,
        updatePayload: {
          name: updates.name,
          description: updates.description,
          trigger_type: updates.category || 'on_request_received',
          priority: updates.priority ?? 0,
          active: updates.enabled ?? true,
          conditions: Array.isArray(updates.inputs) ? updates.inputs : [],
          actions: Array.isArray(updates.outputs) ? updates.outputs : [],
        },
      });

      const uuidRegex =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

      let finalRuleId = ruleId;
      let result;

      if (!uuidRegex.test(ruleId)) {
        finalRuleId = crypto.randomUUID();

        logger.info('Generated new UUID for template rule', {
          oldRuleId: ruleId,
          newRuleId: finalRuleId,
        });

        result = await getPool().query(
          `
            INSERT INTO business_rules (
              id,
              org_id,
              name,
              description,
              trigger_type,
              priority,
              active,
              conditions,
              actions,
              created_by,
              created_at,
              updated_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW(), NOW())
            RETURNING
              id,
              org_id,
              name,
              description,
              category_id,
              priority,
              active,
              trigger_type,
              conditions,
              actions,
              created_by,
              created_at,
              updated_at
          `,
          [
            finalRuleId,
            orgId,
            updates.name,
            updates.description !== undefined ? updates.description : '',
            updates.category || 'on_request_received',
            updates.priority ?? 0,
            updates.enabled ?? true,
            JSON.stringify(Array.isArray(updates.inputs) ? updates.inputs : []),
            JSON.stringify(Array.isArray(updates.outputs) ? updates.outputs : []),
            createdBy,
          ]
        );
      } else {
        result = await getPool().query(
          `
            UPDATE business_rules
            SET
              name = $1,
              description = $2,
              trigger_type = $3,
              priority = $4,
              active = $5,
              conditions = $6,
              actions = $7,
              updated_at = NOW()
            WHERE id = $8 AND org_id = $9
            RETURNING
              id,
              org_id,
              name,
              description,
              category_id,
              priority,
              active,
              trigger_type,
              conditions,
              actions,
              created_by,
              created_at,
              updated_at
          `,
          [
            updates.name,
            updates.description !== undefined ? updates.description : '',
            updates.category || 'on_request_received',
            updates.priority ?? 0,
            updates.enabled ?? true,
            JSON.stringify(Array.isArray(updates.inputs) ? updates.inputs : []),
            JSON.stringify(Array.isArray(updates.outputs) ? updates.outputs : []),
            finalRuleId,
            orgId,
          ]
        );
      }

      logger.info('Update business rule SQL result', {
        rowCount: result.rowCount,
      });

      if (result.rowCount === 0) {
        logger.warn('Business rule not found for update in DB', {
          userId,
          orgId,
          ruleId,
        });
        return null;
      }

      const dbRule = result.rows[0];

      const rule: BusinessRule = {
        id: dbRule.id,
        userId,
        name: dbRule.name,
        description: dbRule.description,
        category: dbRule.trigger_type,
        inputs: Array.isArray(dbRule.conditions)
          ? dbRule.conditions
          : JSON.parse(dbRule.conditions || '[]'),
        outputs: Array.isArray(dbRule.actions)
          ? dbRule.actions
          : JSON.parse(dbRule.actions || '[]'),
        logic: '',
        enabled: dbRule.active,
        priority: dbRule.priority,
        createdAt: dbRule.created_at,
        updatedAt: dbRule.updated_at,
      };

      logger.info('Business rule updated in DB', { userId, orgId, ruleId });
      return rule;
    } catch (error) {
      logger.error('Error updating business rule in DB', { error, userId, ruleId });
      throw error;
    }
  }

  async deleteBusinessRule(userId: string, ruleId: string): Promise<boolean> {
    try {
      const userResult = await getPool().query(
        'SELECT org_id FROM users WHERE email = $1',
        [userId]
      );

      if (userResult.rows.length === 0) {
        logger.warn('User not found for business rule deletion', { userId, ruleId });
        return false;
      }

      const orgId = userResult.rows[0].org_id;

      const result = await getPool().query(
        'DELETE FROM business_rules WHERE id = $1 AND org_id = $2',
        [ruleId, orgId]
      );

      if (result.rowCount === 0) {
        logger.warn('Business rule not found for deletion in DB', {
          userId,
          orgId,
          ruleId,
        });
        return false;
      }

      logger.info('Business rule deleted from DB', { userId, orgId, ruleId });
      return true;
    } catch (error) {
      logger.error('Error deleting business rule from DB', { error, userId, ruleId });
      throw error;
    }
  }

    // ============= CUSTOMER TIERS =============

  async getCustomerTiers(userId: string): Promise<CustomerTier[]> {
    try {
      const { orgId } = await this.resolveUserOrg(userId);

      const result = await getPool().query(
        `
          SELECT
            id,
            org_id,
            created_by,
            name,
            description,
            discount_percent,
            active,
            created_at,
            updated_at
          FROM customer_tiers
          WHERE org_id = $1
          ORDER BY active DESC, discount_percent ASC, name ASC
        `,
        [orgId]
      );

      return result.rows.map((row: any) => ({
        id: row.id,
        orgId: row.org_id,
        createdBy: row.created_by,
        name: row.name,
        description: row.description || '',
        discountPercent: Number(row.discount_percent) || 0,
        active: row.active === true,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));
    } catch (error) {
      logger.error('Error retrieving customer tiers from DB', { error, userId });
      throw error;
    }
  }

  async createCustomerTier(
    userId: string,
    tierData: Omit<CustomerTier, 'id' | 'orgId' | 'createdAt' | 'updatedAt'>
  ): Promise<CustomerTier> {
    try {
      const { orgId, userId: createdBy } = await this.resolveUserOrg(userId);

      const result = await getPool().query(
        `
          INSERT INTO customer_tiers (
            org_id,
            created_by,
            name,
            description,
            discount_percent,
            active,
            created_at,
            updated_at
          )
          VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())
          RETURNING
            id,
            org_id,
            created_by,
            name,
            description,
            discount_percent,
            active,
            created_at,
            updated_at
        `,
        [
          orgId,
          createdBy,
          tierData.name,
          tierData.description || '',
          tierData.discountPercent ?? 0,
          tierData.active !== false,
        ]
      );

      const row = result.rows[0];

      return {
        id: row.id,
        orgId: row.org_id,
        createdBy: row.created_by,
        name: row.name,
        description: row.description || '',
        discountPercent: Number(row.discount_percent) || 0,
        active: row.active === true,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    } catch (error) {
      logger.error('Error creating customer tier in DB', { error, userId, tierData });
      throw error;
    }
  }

  async updateCustomerTier(
    userId: string,
    tierId: string,
    updates: Partial<CustomerTier>
  ): Promise<CustomerTier | null> {
    try {
      const { orgId } = await this.resolveUserOrg(userId);

      const result = await getPool().query(
        `
          UPDATE customer_tiers
          SET
            name = COALESCE($1, name),
            description = COALESCE($2, description),
            discount_percent = COALESCE($3, discount_percent),
            active = COALESCE($4, active),
            updated_at = NOW()
          WHERE id = $5
            AND org_id = $6
          RETURNING
            id,
            org_id,
            created_by,
            name,
            description,
            discount_percent,
            active,
            created_at,
            updated_at
        `,
        [
          updates.name ?? null,
          updates.description ?? null,
          updates.discountPercent ?? null,
          updates.active ?? null,
          tierId,
          orgId,
        ]
      );

      if (result.rows.length === 0) return null;

      const row = result.rows[0];

      return {
        id: row.id,
        orgId: row.org_id,
        createdBy: row.created_by,
        name: row.name,
        description: row.description || '',
        discountPercent: Number(row.discount_percent) || 0,
        active: row.active === true,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    } catch (error) {
      logger.error('Error updating customer tier in DB', { error, userId, tierId });
      throw error;
    }
  }

  async deleteCustomerTier(userId: string, tierId: string): Promise<boolean> {
    try {
      const { orgId } = await this.resolveUserOrg(userId);

      const result = await getPool().query(
        `
          DELETE FROM customer_tiers
          WHERE id = $1
            AND org_id = $2
        `,
        [tierId, orgId]
      );

      return (result.rowCount || 0) > 0;
    } catch (error) {
      logger.error('Error deleting customer tier from DB', { error, userId, tierId });
      throw error;
    }
  }

  // ============= EMAIL LABELS =============

  async getEmailLabels(userId: string): Promise<EmailLabel[]> {
    try {
      const userLabels = this.emailLabels.get(userId) || [];
      logger.info('Retrieved email labels', { userId, count: userLabels.length });
      return userLabels;
    } catch (error) {
      logger.error('Error retrieving email labels', { error, userId });
      throw error;
    }
  }

  async createEmailLabel(
    userId: string,
    labelData: Omit<EmailLabel, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ): Promise<EmailLabel> {
    try {
      const label: EmailLabel = {
        ...labelData,
        id: `label_${Date.now()}_${Math.random().toString(36).substring(7)}`,
        userId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const userLabels = this.emailLabels.get(userId) || [];
      userLabels.push(label);
      this.emailLabels.set(userId, userLabels);

      logger.info('Email label created', {
        userId,
        labelId: label.id,
        name: label.name,
      });

      return label;
    } catch (error) {
      logger.error('Error creating email label', { error, userId });
      throw error;
    }
  }

  async updateEmailLabel(
    userId: string,
    labelId: string,
    updates: Partial<Omit<EmailLabel, 'id' | 'userId' | 'createdAt'>>
  ): Promise<EmailLabel | null> {
    try {
      const userLabels = this.emailLabels.get(userId) || [];
      const labelIndex = userLabels.findIndex(l => l.id === labelId);

      if (labelIndex === -1) {
        logger.warn('Email label not found for update', { userId, labelId });
        return null;
      }

      const updatedLabel: EmailLabel = {
        ...userLabels[labelIndex],
        ...updates,
        updatedAt: new Date().toISOString(),
      };

      userLabels[labelIndex] = updatedLabel;
      this.emailLabels.set(userId, userLabels);

      logger.info('Email label updated', { userId, labelId });
      return updatedLabel;
    } catch (error) {
      logger.error('Error updating email label', { error, userId, labelId });
      throw error;
    }
  }

  async deleteEmailLabel(userId: string, labelId: string): Promise<boolean> {
    try {
      const userLabels = this.emailLabels.get(userId) || [];
      const filteredLabels = userLabels.filter(l => l.id !== labelId);

      if (filteredLabels.length === userLabels.length) {
        logger.warn('Email label not found for deletion', { userId, labelId });
        return false;
      }

      this.emailLabels.set(userId, filteredLabels);
      logger.info('Email label deleted', { userId, labelId });
      return true;
    } catch (error) {
      logger.error('Error deleting email label', { error, userId, labelId });
      throw error;
    }
  }

  // ============= EMAIL ACCOUNTS =============

  async getEmailAccounts(userId: string): Promise<EmailAccount[]> {
    try {
      const userAccounts = this.emailAccounts.get(userId) || [];
      logger.info('Retrieved email accounts', { userId, count: userAccounts.length });
      return userAccounts;
    } catch (error) {
      logger.error('Error retrieving email accounts', { error, userId });
      throw error;
    }
  }

  async createEmailAccount(
    userId: string,
    accountData: Omit<EmailAccount, 'id' | 'userId'>
  ): Promise<EmailAccount> {
    try {
      const account: EmailAccount = {
        ...accountData,
        id: `account_${Date.now()}_${Math.random().toString(36).substring(7)}`,
        userId,
      };

      const userAccounts = this.emailAccounts.get(userId) || [];
      userAccounts.push(account);
      this.emailAccounts.set(userId, userAccounts);

      logger.info('Email account created', {
        userId,
        accountId: account.id,
        email: account.email,
      });

      return account;
    } catch (error) {
      logger.error('Error creating email account', { error, userId });
      throw error;
    }
  }

  async updateEmailAccount(
    userId: string,
    accountId: string,
    updates: Partial<Omit<EmailAccount, 'id' | 'userId'>>
  ): Promise<EmailAccount | null> {
    try {
      const userAccounts = this.emailAccounts.get(userId) || [];
      const accountIndex = userAccounts.findIndex(a => a.id === accountId);

      if (accountIndex === -1) {
        logger.warn('Email account not found for update', { userId, accountId });
        return null;
      }

      const updatedAccount: EmailAccount = {
        ...userAccounts[accountIndex],
        ...updates,
      };

      userAccounts[accountIndex] = updatedAccount;
      this.emailAccounts.set(userId, userAccounts);

      logger.info('Email account updated', { userId, accountId });
      return updatedAccount;
    } catch (error) {
      logger.error('Error updating email account', { error, userId, accountId });
      throw error;
    }
  }

  async deleteEmailAccount(userId: string, accountId: string): Promise<boolean> {
    try {
      const userAccounts = this.emailAccounts.get(userId) || [];
      const filteredAccounts = userAccounts.filter(a => a.id !== accountId);

      if (filteredAccounts.length === userAccounts.length) {
        logger.warn('Email account not found for deletion', { userId, accountId });
        return false;
      }

      this.emailAccounts.set(userId, filteredAccounts);
      logger.info('Email account deleted', { userId, accountId });
      return true;
    } catch (error) {
      logger.error('Error deleting email account', { error, userId, accountId });
      throw error;
    }
  }

  // ============= INTEGRATIONS =============

  async getIntegrations(userId: string): Promise<any[]> {
    try {
      const userResult = await getPool().query(
        'SELECT org_id FROM users WHERE email = $1',
        [userId]
      );

      if (userResult.rows.length === 0) {
        logger.info('No org found for user, returning empty integrations', { userId });
        return [];
      }

      const orgId = userResult.rows[0].org_id;

      const result = await getPool().query(
        `SELECT * FROM integration_providers ORDER BY created_at DESC`
      );

      logger.info('Retrieved integrations from DB', {
        userId,
        orgId,
        count: result.rowCount,
      });

      return result.rows;
    } catch (error) {
      logger.error('Error retrieving integrations from DB', { error, userId });
      throw error;
    }
  }

  async saveIntegration(userId: string, config: any): Promise<any> {
    try {
      logger.info('Saving integration config', { userId, config });

      const userResult = await getPool().query(
        'SELECT org_id FROM users WHERE email = $1 OR id::text = $1',
        [userId]
      );

      if (userResult.rows.length === 0) {
        throw new Error('User not found for integration save');
      }

      const orgId = userResult.rows[0].org_id;
      const resolvedProviderId = await this.resolveIntegrationProviderId(config);
      // Save all custom fields in settings (JSONB)
      const settings = {
        name: config.name,
        url: config.url,
        authType: config.authType,
        apiKey: config.apiKey,
        headers: config.headers,
        samplePath: config.samplePath,
        mapping: config.mapping,
        sapProduct: config.sapProduct,
        sapOdataVersion: config.sapOdataVersion,
        sapEntitySet: config.sapEntitySet,
        sapEnvironment: config.sapEnvironment,
        sapAuthType: config.sapAuthType,
        sapClient: config.sapClient,
        sapUsername: config.sapUsername,
        sapPassword: config.sapPassword,
        sapBaseUrl: config.sapBaseUrl,
        sapServicePath: config.sapServicePath,
        sapTokenUrl: config.sapTokenUrl,
        sapOauthClientId: config.sapOauthClientId,
        sapOauthClientSecret: config.sapOauthClientSecret,
        sapVerifyTls: config.sapVerifyTls,
        sapTimeoutMs: config.sapTimeoutMs,
        syncStatus: config.syncStatus,
        syncProgress: config.syncProgress,
        syncMessage: config.syncMessage,
        syncUpdatedAt: config.syncUpdatedAt,
        salesforceInstanceUrl: config.salesforceInstanceUrl,
        salesforceClientId: config.salesforceClientId,
        salesforceClientSecret: config.salesforceClientSecret,
        accessToken: config.accessToken,
        refreshToken: config.refreshToken,
        apiVersion: config.apiVersion,
        slackBotToken: config.slackBotToken,
        slackSigningSecret: config.slackSigningSecret,
        slackAppToken: config.slackAppToken,
        slackTeamId: config.slackTeamId,
        slackTeamName: config.slackTeamName,
        slackWorkspaceUrl: config.slackWorkspaceUrl,
        slackChannelId: config.slackChannelId,
        slackCommandName: config.slackCommandName,
        slackDefaultUserEmail: config.slackDefaultUserEmail,
        microsoftAppId: config.microsoftAppId || config.teamsMicrosoftAppId,
        microsoftAppPassword: config.microsoftAppPassword || config.teamsMicrosoftAppPassword,
        tenantId: config.tenantId || config.teamsTenantId,
        defaultUserEmail: config.defaultUserEmail || config.teamsDefaultUserEmail,
        teamName: config.teamName || config.teamsTeamName,
        teamsMicrosoftAppId: config.teamsMicrosoftAppId || config.microsoftAppId,
        teamsMicrosoftAppPassword: config.teamsMicrosoftAppPassword || config.microsoftAppPassword,
        teamsTenantId: config.teamsTenantId || config.tenantId,
        teamsDefaultUserEmail: config.teamsDefaultUserEmail || config.defaultUserEmail,
        teamsTeamName: config.teamsTeamName || config.teamName,
        // Database integrations
        integrationType: config.integrationType,
        dbType: config.dbType,
        host: config.host,
        port: config.port,
        database: config.database,
        user: config.user,
        password: config.password,
        ssl: config.ssl,
        connectionString: config.connectionString,

        selectedTable: config.selectedTable,
        selectedCollection: config.selectedCollection,
        selectedSchema: config.selectedSchema,

        tableName: config.selectedTable || config.tableName,
        collectionName: config.selectedCollection || config.collectionName,

        columns: config.columns,
        fields: config.fields
        // ...add any other custom field here
      };
      let existingConnectionId: string | null = null;
      const requestedConnectionId = typeof config?.id === 'string' ? config.id.trim() : '';

      if (requestedConnectionId) {
        const existingById = await getPool().query(
          `SELECT id
           FROM integration_connections
           WHERE org_id = $1 AND id = $2
           LIMIT 1`,
          [orgId, requestedConnectionId]
        );
        existingConnectionId = existingById.rows[0]?.id || null;
      }

      let mergedSettings = settings;
      if (existingConnectionId) {
        const existingConnection = await getPool().query(
          `SELECT settings
           FROM integration_connections
           WHERE id = $1
           LIMIT 1`,
          [existingConnectionId]
        );

        const existingSettingsRaw = existingConnection.rows[0]?.settings;
        const existingSettings =
          typeof existingSettingsRaw === 'string'
            ? JSON.parse(existingSettingsRaw)
            : (existingSettingsRaw || {});

        // Preserve previous secrets/tokens if Salesforce does not return them on reconnect.
        mergedSettings = {
          ...existingSettings,
          ...settings,
          salesforceClientSecret: config.salesforceClientSecret || existingSettings.salesforceClientSecret,
          refreshToken: config.refreshToken || existingSettings.refreshToken,
        };
      }

      const result = existingConnectionId
        ? await getPool().query(
            `UPDATE integration_connections
             SET provider_id = $2,
                 status = $3,
                 settings = $4,
                 connected_at = NOW()
             WHERE id = $1
             RETURNING *`,
            [
              existingConnectionId,
              resolvedProviderId,
              config.status || 'connected',
              JSON.stringify(mergedSettings)
            ]
          )
        : await getPool().query(
            `INSERT INTO integration_connections (org_id, provider_id, status, settings, connected_at)
             VALUES ($1, $2, $3, $4, NOW())
             RETURNING *`,
            [
              orgId,
              resolvedProviderId,
              config.status || 'connected',
              JSON.stringify(settings)
            ]
          );
      const integration = result.rows[0];
      logger.info('Integration saved in DB', { userId, orgId, id: integration.id, provider_id: integration.provider_id || resolvedProviderId });
      return integration;
    } catch (error) {
      logger.error('Error saving integration in DB', {
        error: error instanceof Error ? error.stack || error.message : error,
        userId,
        config
      });
      throw error;
    }
  }

  async getIntegrationConnections(userId: string): Promise<any[]> {
    try {
      const userResult = await getPool().query(
        'SELECT org_id FROM users WHERE email = $1 OR id::text = $1',
        [userId]
      );

      if (userResult.rows.length === 0) {
        logger.info('No org found for user, returning empty integration connections', {
          userId,
        });
        return [];
      }

      const orgId = userResult.rows[0].org_id;

      const result = await getPool().query(
        `
          SELECT
            ic.*,
            ip.name as provider_name,
            ip.type as provider_type
          FROM integration_connections ic
          LEFT JOIN integration_providers ip ON ic.provider_id = ip.id
          WHERE ic.org_id = $1
          ORDER BY ic.connected_at DESC
        `,
        [orgId]
      );

      logger.info('Retrieved user integration connections from DB', {
        userId,
        orgId,
        count: result.rowCount,
      });

      return result.rows.map((row: any) => {
        let parsedSettings = {};

        if (row.settings) {
          if (typeof row.settings === 'string') {
            try {
              parsedSettings = JSON.parse(row.settings);
            } catch (err) {
              logger.error('Error parsing settings JSON for integration connection', {
                rowId: row.id,
                settings: row.settings,
                error: err,
              });
            }
          } else if (typeof row.settings === 'object') {
            parsedSettings = row.settings;
          }
        }

        return {
          ...row,
          ...parsedSettings,
        };
      });
    } catch (error) {
      logger.error('Error retrieving user integration connections from DB', {
        error,
        userId,
      });
      throw error;
    }
  }
  async deleteIntegrationConnection(userId: string, connectionId: string): Promise<number> {
    try {
      const userResult = await getPool().query(
        'SELECT org_id FROM users WHERE email = $1 OR id::text = $1',
        [userId]
      );
      if (userResult.rows.length === 0) {
        logger.info('No org found for user, cannot delete integration connection', { userId, connectionId });
        return 0;
      }

      const orgId = userResult.rows[0].org_id;
      const selectedResult = await getPool().query(
        `SELECT id, provider_id
        FROM integration_connections
        WHERE id = $1 AND org_id = $2
        LIMIT 1`,
        [connectionId, orgId]
      );

      if (selectedResult.rows.length === 0) {
        logger.info('Integration connection not found for deletion', { userId, orgId, connectionId });
        return 0;
      }

      const providerId = selectedResult.rows[0].provider_id;
      const result = providerId
        ? await getPool().query(
            `DELETE FROM integration_connections
            WHERE org_id = $1 AND provider_id = $2
            RETURNING id`,
            [orgId, providerId]
          )
        : await getPool().query(
            `DELETE FROM integration_connections
            WHERE id = $1 AND org_id = $2
            RETURNING id`,
            [connectionId, orgId]
          );

      logger.info('Delete integration connection result', {
        userId,
        orgId,
        connectionId,
        providerId,
        deletedCount: result.rowCount || 0,
      });

      return result.rowCount || 0;
    } catch (error) {
      logger.error('Error deleting integration connection', { error, userId, connectionId });
      throw error;
    }
  }
}
// Export singleton instance
export const db = new DatabaseService();
