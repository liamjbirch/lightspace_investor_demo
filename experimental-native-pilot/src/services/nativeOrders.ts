import { getApiBaseUrl } from '../utils/env';

export interface QuoteCopy {
  quoteNumber: string; customerName: string; currency: string; status: 'approved'; createdAt: string;
  subtotal: number; discountTotal: number; taxTotal: number; feesTotal: number; total: number;
  items: { productName: string; productSku: string; quantity: number; unitPrice: number; discount: number; total: number }[];
}
export interface QuoteSnapshot { quoteId: string; versionId: string; revision: number; customerCopy: QuoteCopy }
export interface NativeTerms {
  schema: string; environment: string; termsId: string; operatorId: string; operatorAccountId: string;
  issuedAt: string; expiresAt: string; binding: Record<string, string | number>;
  asset: { networkId: string; assetId: string; decimals: number };
  payerReference: string; collectionRecipient: string; sellerRecipient: string; platformRecipient: string | null;
  buyerTotalAtomic: string; platformFeeAtomic: string; sellerNetAtomic: string;
  commercialPolicyRef: string; finalityPolicyRef: string; refundPolicyRef: string; settlementPolicyRef: string;
}
export interface NativeOrderRecord {
  id: string; brief: string; viewerRole: 'buyer' | 'provider'; scope: QuoteSnapshot | null;
  scopeHash: string | null; quoteExpiresAt: string | null; scopeAcceptedAt: string | null; scopeReviewRequired: boolean;
  terms: NativeTerms | null; termsHash: string | null; termsAcceptedAt: string | null;
  paymentState: string; fulfillmentHold: string | null; livePayment: false;
  payment: { status: string; finality: string; receivedAtomic: string; cumulativeRefundedAtomic: string; observedAt: string; evidenceRef: string; transferKey: string | null } | null;
  sellerSettlement: { status: string; sellerReceivedAtomic: string; platformReceivedAtomic: string; observedAt: string; evidenceRef: string } | null;
  refundRequestedAt: string | null; deliveredAt: string | null;
  correctionRequestClosesAt: string | null; correctionRequestAvailable: boolean; environment: string;
}
export interface NativeWorkspace {
  enrollments: { id: string; customerName: string; viewerRole: 'buyer' | 'provider' }[];
  orders: { id: string; brief: string; createdAt: string; customerName: string; viewerRole: 'buyer' | 'provider' }[];
  environment: string; livePayment: false;
}
export interface Correction {
  id: string; request: string; requestedAt: string; scopeHash: string | null; artifactHash: string | null;
  acceptedAt: string | null; deliveredAt: string | null; fulfillmentHold: string | null;
  additionalChargeAtomic: '0'; scope: { correctedQuote: QuoteSnapshot } | null;
}
async function response(path: string, body?: unknown) {
  const token = localStorage.getItem('accessToken');
  if (!token) throw new Error('Sign in again to view your order.');
  const res = await fetch(`${getApiBaseUrl()}/lightspace-native${path}`, {
    method: body === undefined ? 'GET' : 'POST', credentials: 'include', cache: 'no-store',
    headers: { Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(path.endsWith('/pdf') ? 30000 : 15000),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(res.status === 404 ? 'This order is unavailable to your account.' : data?.error || 'The order could not be verified. Please try again.');
  }
  return res;
}
export async function nativeOrderRequest<T>(orderId: string, suffix = '', body?: unknown): Promise<T> {
  return nativeRequest<T>(`/orders/${encodeURIComponent(orderId)}${suffix}`, body);
}
export async function downloadNativeQuote(orderId: string, corrected: boolean, format: 'html' | 'pdf' | 'csv' | 'json' = 'html') {
  const res = await response(`/orders/${encodeURIComponent(orderId)}${corrected ? '/correction-copy' : '/customer-copy'}${format === 'html' ? '' : '/' + format}`);
  const url = URL.createObjectURL(await res.blob()), link = document.createElement('a');
  link.href = url; link.download = `docuscout-${corrected ? 'corrected' : 'original'}-quote.${format}`;
  link.hidden = true;
  document.body.appendChild(link); link.click();
  // Keep the blob alive while the browser starts a larger PDF download.
  setTimeout(() => { link.remove(); URL.revokeObjectURL(url); }, 60000);
}

export async function nativeRequest<T>(path: string, body?: unknown): Promise<T> {
  return (await response(path, body)).json();
}
// Decimal placement only. Never coerce native integer amounts to floating point.
export function nativeAmount(atomic: string, decimals: number): string {
  if (!/^(0|[1-9][0-9]{0,77})$/.test(atomic) || !Number.isInteger(decimals) || decimals < 0 || decimals > 255) throw new Error('Invalid native amount');
  if (!decimals) return atomic;
  const digits = atomic.padStart(decimals + 1, '0');
  return `${digits.slice(0, -decimals)}.${digits.slice(-decimals)}`;
}
