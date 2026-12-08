import { createHash } from 'node:crypto';
export class NativePaymentError extends Error {
    constructor(public status: number, message: string) { super(message); }
}
export function requireValue(value: unknown, message: string, status = 409): asserts value {
    if (!value)
        throw new NativePaymentError(status, message);
}
export function canonical(value: any): string {
    if (Array.isArray(value))
        return '[' + value.map(canonical).join(',') + ']';
    if (value && typeof value === 'object')
        return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
    return JSON.stringify(value);
}
export const digest = (value: any) => createHash('sha256').update(canonical(value)).digest('hex');
export const bytesDigest = (value: string) => createHash('sha256').update(value).digest('hex');
export { termsDigest, validateTerms, inspectSandboxReceipt } from './platformContract';
export type { ScopeBinding, NativeTerms, CanonicalPayment, CanonicalRefund, CanonicalSettlement } from './platformContract';
import type { NativeOperatorAdapter } from './platformContract';
export type Actor = {
    id: string;
    organizationId?: string;
};
// Local lifecycle extension. Discovery and refund action still need the actual operator's contract.
export interface NativePaymentProvider extends NativeOperatorAdapter {
    provenance: 'local-fixture';
    operatorId: string;
    operatorAccountId: string;
    lifecycleReferences(intentId: string): Promise<{
        settlementReference: string;
        refundReferences: string[];
    }>;
    verifyNotification(raw: Buffer, signature: string): Promise<{
        eventId: string;
        orderId: string;
        intentId: string;
    }>;
    requestRefund(intentId: string, requestId: string): Promise<void>;
}
// No provider implementation or environment flag can currently open production payments.
export function productionProvider(): undefined { return undefined; }
export type CustomerCopyQuote = {
    quoteNumber: string;
    customerName: string;
    customerEmail?: string;
    status: 'draft' | 'pending_approval' | 'approved' | 'rejected' | 'sent' | 'expired';
    currency: string;
    createdAt: Date;
    subtotal: number;
    discountTotal: number;
    taxTotal: number;
    feesTotal: number;
    total: number;
    validUntil?: Date;
    terms?: string;
    items: {
        productName: string;
        productSku?: string;
        quantity: number;
        unitPrice: number;
        discount: number;
        total: number;
    }[];
};
