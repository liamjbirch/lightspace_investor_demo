-- Migration: 011_update_trigger_type_values.sql
-- Fecha: 2026-03-13
-- Actualiza los valores permitidos para trigger_type en business_rules

BEGIN;

ALTER TABLE business_rules 
  DROP CONSTRAINT IF EXISTS business_rules_trigger_type_check;

ALTER TABLE business_rules 
  ADD CONSTRAINT business_rules_trigger_type_check 
  CHECK (trigger_type IN (
    -- Valores previos y nuevos combinados
    'on_request_received',
    'on_quote_draft_created',
    'on_line_item_add',
    'scheduled',
    'pricing',
    'discount',
    'markup',
    'floor_price',
    'approval',
    'inventory',
    'shipping',
    'tax',
    'product_config',
    'bundle',
    'customer_specific',
    'volume_tier',
    'seasonal',
    'free_shipping',
    'payment_terms',
    'subscription',
    'geography',
    'partner_tier',
    'time_based',
    'cross_sell',
    'upsell',
    'referral',
    'loyalty',
    'compliance',
    'service_level',
    -- Agregados del frontend
    'customer',
    'configuration',
    'sales',
    'block_pricing',
    'quantity_dependency',
    'quote',
    'summary_adjustment',
    'contract_pricing',
    'partner',
    'channel',
    'dependency',
    'term_discount',
    'geographic',
    'localization',
    'currency',
    'promotion',
    'campaign',
    'governance',
    'service'
  ));

COMMIT;
