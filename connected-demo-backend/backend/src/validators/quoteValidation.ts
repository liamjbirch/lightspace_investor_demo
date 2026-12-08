/**
 * Quote Input Validation with Zod
 *
 * Comprehensive input validation for quote creation and updates
 * SOC2 CC7.1: Input validation to prevent injection attacks
 */

import { z } from 'zod';

/**
 * Quote line item validation schema
 */
export const QuoteLineItemSchema = z.object({
  // Allow UUID for local products and safe external IDs (e.g., Salesforce) for AI quotes.
  // Downstream persistence still normalizes non-UUID values before DB insert.
  productId: z.union([
    z.string().uuid(),
    z.string()
      .min(1, 'Product ID cannot be empty')
      .max(255, 'Product ID cannot exceed 255 characters')
      .regex(/^[a-zA-Z0-9:_-]+$/, 'Product ID contains invalid characters'),
  ]).optional().nullable(),
  name: z.string()
    .min(1, 'Product name is required')
    .max(255, 'Product name cannot exceed 255 characters')
    .trim(),
  sku: z.string()
    .max(100, 'SKU cannot exceed 100 characters')
    .optional()
    .nullable(),
  quantity: z.number()
    .positive('Quantity must be positive')
    .max(1000000, 'Quantity cannot exceed 1,000,000')
    .finite('Quantity must be a finite number'),
  unitPrice: z.number()
    .nonnegative('Unit price cannot be negative')
    .max(10000000, 'Unit price cannot exceed $10,000,000')
    .finite('Unit price must be a finite number'),
  costBasis: z.number()
    .nonnegative('Cost basis cannot be negative')
    .max(10000000, 'Cost basis cannot exceed $10,000,000')
    .finite('Cost basis must be a finite number')
    .optional()
    .nullable(),
  lineDiscountTotal: z.number()
    .nonnegative('Line discount cannot be negative')
    .max(10000000, 'Line discount cannot exceed $10,000,000')
    .finite('Line discount must be a finite number'),
  lineTaxTotal: z.number()
    .nonnegative('Line tax cannot be negative')
    .max(10000000, 'Line tax cannot exceed $10,000,000')
    .finite('Line tax must be a finite number'),
  lineTotal: z.number()
    .max(10000000, 'Line total cannot exceed $10,000,000')
    .finite('Line total must be a finite number'),
  configuration: z.record(z.any()).optional().nullable(),
});

/**
 * Quote creation validation schema
 */
export const CreateQuoteSchema = z.object({
  quoteNumber: z.string()
    .min(1, 'Quote number is required')
    .max(100, 'Quote number cannot exceed 100 characters')
    .trim()
    .regex(/^[a-zA-Z0-9-_]+$/, 'Quote number can only contain alphanumeric characters, hyphens, and underscores'),
  customerId: z.string()
    .min(1, 'Customer ID is required')
    .max(255, 'Customer ID cannot exceed 255 characters')
    .trim(),
  customerName: z.string()
    .min(1, 'Customer name is required')
    .max(255, 'Customer name cannot exceed 255 characters')
    .trim(),
  customerEmail: z.string()
    .email('Invalid email address')
    .max(255, 'Email cannot exceed 255 characters')
    .optional()
    .or(z.literal('')),
  status: z.enum(['draft', 'pending_approval', 'approved', 'rejected', 'sent', 'fulfilled', 'expired'])
    .default('draft')
    .optional(),
  subtotal: z.number()
    .nonnegative('Subtotal cannot be negative')
    .max(100000000, 'Subtotal cannot exceed $100,000,000')
    .finite('Subtotal must be a finite number'),
  discountTotal: z.number()
    .nonnegative('Discount total cannot be negative')
    .max(100000000, 'Discount total cannot exceed $100,000,000')
    .finite('Discount total must be a finite number'),
  taxTotal: z.number()
    .nonnegative('Tax total cannot be negative')
    .max(100000000, 'Tax total cannot exceed $100,000,000')
    .finite('Tax total must be a finite number'),
  feesTotal: z.number()
    .nonnegative('Fees total cannot be negative')
    .max(100000000, 'Fees total cannot exceed $100,000,000')
    .finite('Fees total must be a finite number'),
  total: z.number()
    .nonnegative('Total cannot be negative')
    .max(100000000, 'Total cannot exceed $100,000,000')
    .finite('Total must be a finite number'),
  marginPercent: z.number()
    .min(-100, 'Margin percent cannot be less than -100%')
    .max(100, 'Margin percent cannot exceed 100%')
    .finite('Margin percent must be a finite number')
    .optional(),
  currency: z.string()
    .length(3, 'Currency must be a 3-letter code')
    .regex(/^[A-Z]{3}$/, 'Currency must be uppercase letters only')
    .default('USD')
    .optional(),
  lineItems: z.array(QuoteLineItemSchema)
    .min(1, 'Quote must have at least one line item')
    .max(1000, 'Quote cannot have more than 1000 line items'),
  metadata: z.record(z.any()).optional(),
});

/**
 * Quote status update validation schema
 */
export const UpdateQuoteStatusSchema = z.object({
  status: z.enum([
    'draft',
    'pending_approval',
    'approved',
    'rejected',
    'sent',
    'fulfilled',
    'expired',
  ], {
    errorMap: () => ({
      message: 'Invalid status. Must be one of: draft, pending_approval, approved, rejected, sent, fulfilled, expired',
    }),
  }),
});

/**
 * Quote query parameters validation schema
 */
export const QuoteQuerySchema = z.object({
  limit: z.string()
    .transform((val) => parseInt(val, 10))
    .pipe(z.number().min(1).max(1000))
    .default('100')
    .optional(),
  offset: z.string()
    .transform((val) => parseInt(val, 10))
    .pipe(z.number().min(0))
    .default('0')
    .optional(),
  status: z.enum([
    'draft',
    'pending_approval',
    'approved',
    'rejected',
    'sent',
    'fulfilled',
    'expired',
  ])
    .optional(),
  customerId: z.string()
    .max(255)
    .optional(),
});

/**
 * UUID parameter validation
 */
export const UUIDParamSchema = z.object({
  id: z.string()
    .uuid('Invalid quote ID format. Must be a valid UUID'),
});

/**
 * Helper function to validate and sanitize quote input
 * Returns validated data or throws ZodError with detailed validation errors
 */
export function validateQuoteInput(data: unknown) {
  return CreateQuoteSchema.parse(data);
}

/**
 * Helper function to validate status update
 */
export function validateStatusUpdate(data: unknown) {
  return UpdateQuoteStatusSchema.parse(data);
}

/**
 * Helper function to validate query parameters
 */
export function validateQuoteQuery(data: unknown) {
  return QuoteQuerySchema.parse(data);
}

/**
 * Helper function to validate UUID parameter
 */
export function validateUUIDParam(data: unknown) {
  return UUIDParamSchema.parse(data);
}

/**
 * Type exports for TypeScript
 */
export type QuoteLineItemInput = z.infer<typeof QuoteLineItemSchema>;
export type CreateQuoteInput = z.infer<typeof CreateQuoteSchema>;
export type UpdateQuoteStatusInput = z.infer<typeof UpdateQuoteStatusSchema>;
export type QuoteQueryParams = z.infer<typeof QuoteQuerySchema>;
export type UUIDParam = z.infer<typeof UUIDParamSchema>;
