BEGIN;

-- 1. Normaliza SKUs existentes
UPDATE products
SET sku = TRIM(sku)
WHERE sku IS NOT NULL;

-- 2. Elimina duplicados dejando el más reciente
--    Duplicado = mismo org_id + mismo sku ignorando mayúsculas/minúsculas/espacios
WITH duplicated_products AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY org_id, LOWER(TRIM(sku))
      ORDER BY updated_at DESC NULLS LAST, created_at DESC NULLS LAST, id DESC
    ) AS rn
  FROM products
  WHERE sku IS NOT NULL
    AND TRIM(sku) <> ''
)
DELETE FROM products p
USING duplicated_products d
WHERE p.id = d.id
  AND d.rn > 1;

-- 3. Crea índice único para evitar futuros duplicados
CREATE UNIQUE INDEX IF NOT EXISTS products_org_sku_unique
ON products (org_id, LOWER(TRIM(sku)))
WHERE sku IS NOT NULL
  AND TRIM(sku) <> '';

COMMIT;