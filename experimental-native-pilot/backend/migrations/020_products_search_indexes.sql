-- Migration: 020_products_search_indexes.sql
-- Purpose: Add PostgreSQL trigram + full-text indexes for scalable product search relevance.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Trigram indexes for fuzzy/partial matching in product search.
CREATE INDEX IF NOT EXISTS idx_products_name_trgm
  ON products USING gin (LOWER(name) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_products_sku_trgm
  ON products USING gin (LOWER(sku) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_products_description_trgm
  ON products USING gin (LOWER(COALESCE(description, '')) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_product_categories_name_trgm
  ON product_categories USING gin (LOWER(name) gin_trgm_ops);

-- Full-text index for ranked lexical matches across key product fields.
CREATE INDEX IF NOT EXISTS idx_products_search_tsv
  ON products USING gin (
    to_tsvector(
      'simple',
      LOWER(COALESCE(name, '') || ' ' || COALESCE(sku, '') || ' ' || COALESCE(description, ''))
    )
  );

-- Support join/filter path used in getProducts/countProducts by org + category.
CREATE INDEX IF NOT EXISTS idx_products_org_category
  ON products (org_id, category_id);
