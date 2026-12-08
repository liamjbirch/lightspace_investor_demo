-- Migration: 010_ensure_products_inventory_qty.sql
-- Description: Ensure products.inventory_qty exists for product create/update flows

ALTER TABLE products
  ADD COLUMN IF NOT EXISTS inventory_qty INTEGER DEFAULT 0;

UPDATE products
SET inventory_qty = 0
WHERE inventory_qty IS NULL;