// JSON contract for the authenticated LightSpace pilot. All money is integer USD cents.
// Browser demo identifiers, prices and provider-role headers have no authority here.
export type PilotMode = "closed" | "test" | "live";
export type PilotOffer = {
  id: string;
  version: string;
  title: string;
  providerId: string;
  providerName: string;
  description: string;
  deliverables: string[];
  exclusions: string[];
  priceCents: number;
  currency: "USD";
  deliveryDays: number;
  termsVersion: string;
  termsText: string;
  refundPolicy: string;
  requiredInputs: string[];
};
export type PilotProject = {
  id: string;
  name: string;
  location: string;
  createdAt: string;
};
export type PilotRequest = {
  id: string;
  projectId: string;
  offerId: string;
  brief: string;
  revision: number;
  quoteId: string | null;
  orderId: string | null;
  createdAt: string;
};
export type PilotQuote = {
  id: string;
  requestId: string;
  requestRevision: number;
  project: PilotProject;
  offer: PilotOffer;
  seller: { legalName: string; supportEmail: string };
  brief: string;
  createdAt: string;
  validUntil: string;
  lines: {
    sku: string;
    description: string;
    quantity: number;
    unit: string;
    unitPriceCents: number;
    totalCents: number;
  }[];
  totalCents: number;
  currency: "USD";
};
export type PilotDelivery = {
  id: string;
  title: string;
  body: string;
  sources: { title: string; url: string; observedAt: string | null }[];
  deliveredAt: string;
  reviewedAt: string | null;
  reviewNote: string | null;
};
export type PilotOrder = {
  id: string;
  mode: Exclude<PilotMode, "closed">;
  projectId: string;
  requestId: string;
  quote: PilotQuote;
  acceptedAt: string;
  payment: {
    status:
      | "unpaid"
      | "processing"
      | "paid"
      | "partially_refunded"
      | "refunded"
      | "disputed";
    amountPaidCents: number;
    refundedCents: number;
    paidAt: string | null;
    receiptUrl: string | null;
  };
  fulfillment: {
    status:
      | "awaiting_payment"
      | "queued"
      | "in_progress"
      | "delivered"
      | "reviewed"
      | "held";
    startedAt: string | null;
    dueAt: string | null;
  };
  delivery: PilotDelivery | null;
  refundRequest: { reason: string; requestedAt: string } | null;
};
export type PilotConfig = {
  paymentRail?: "lightspace_native";
  settlementAvailable?: false;
  vendor?: { displayName: string };
  mode: PilotMode;
  available: boolean;
  checkoutAvailable: boolean;
  seller: string;
  supportEmail: string;
  offers: PilotOffer[];
};
