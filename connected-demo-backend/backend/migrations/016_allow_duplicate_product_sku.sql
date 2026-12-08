-- Allow duplicate product SKUs per organization.
-- This removes the UNIQUE(org_id, sku) constraint created in 001_initial_schema.

DO $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE rel.relname = 'products'
      AND nsp.nspname = 'public'
      AND con.contype = 'u'
      AND EXISTS (
        SELECT 1
        FROM unnest(con.conkey) WITH ORDINALITY AS cols(attnum, ord)
        JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = cols.attnum
        GROUP BY con.conname
        HAVING string_agg(a.attname::text, ',' ORDER BY cols.ord) = 'org_id,sku'
      )
  LOOP
    EXECUTE format('ALTER TABLE public.products DROP CONSTRAINT IF EXISTS %I', rec.conname);
  END LOOP;
END $$;
