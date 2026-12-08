-- Migration: 007_expand_trigger_type_values.sql
-- Description: Expand allowed trigger_type values for business_rules

ALTER TABLE business_rules
  DROP CONSTRAINT IF EXISTS business_rules_trigger_type_check;

ALTER TABLE business_rules
  ADD CONSTRAINT business_rules_trigger_type_check
  CHECK (trigger_type IN (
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
    'service_level'
  ));