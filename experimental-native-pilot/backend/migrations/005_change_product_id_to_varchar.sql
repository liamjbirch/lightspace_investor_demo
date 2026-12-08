-- Migration: 005_change_product_id_to_varchar.sql
-- Description: Allow custom product IDs by changing product_id to VARCHAR
-- Idempotent: checks column type before altering

DO $$
DECLARE
  products_id_type TEXT;
  line_item_id_type TEXT;
BEGIN
  SELECT data_type INTO products_id_type
  FROM information_schema.columns
  WHERE table_name = 'products' AND column_name = 'id';

  SELECT data_type INTO line_item_id_type
  FROM information_schema.columns
  WHERE table_name = 'quote_line_items' AND column_name = 'product_id';

  IF line_item_id_type = 'uuid' AND products_id_type IS NOT NULL AND products_id_type <> 'uuid' THEN
    ALTER TABLE quote_line_items
      DROP CONSTRAINT IF EXISTS quote_line_items_product_id_fkey;

    ALTER TABLE quote_line_items
      ALTER COLUMN product_id TYPE VARCHAR(255)
      USING product_id::text;

    COMMENT ON COLUMN quote_line_items.product_id IS 'Product identifier - can be UUID or custom string';
  END IF;
END $$;