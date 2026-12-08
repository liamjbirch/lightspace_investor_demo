import type { WorkRequest, DemoQuote } from "./marketplace-model";
export const docuscoutHosted = import.meta.env.MODE === "docuscout-hosted";
export const docuscoutEnabled =
  docuscoutHosted ||
  (import.meta.env.MODE === "docuscout" &&
    window.location.hostname === "127.0.0.1");
export const DOCUSCOUT_BASE = docuscoutHosted ? "" : "http://127.0.0.1:4318";
export type DemoSession = {
  sessionId: string;
  expiresAt: string;
  mode: "demo";
};
let hostedSession: DemoSession | null = null;
let bootstrapPromise: Promise<DemoSession> | null = null;
export function currentDemoSession() {
  return hostedSession;
}
export function bootstrapDemoSession(): Promise<DemoSession> {
  if (bootstrapPromise) return bootstrapPromise;
  bootstrapPromise = fetch("/api/lightspace/session", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ demo: true }),
  })
    .then(async (response) => {
      const data = await response.json();
      if (!response.ok)
        throw new Error(
          data.error || "The connected demo is temporarily unavailable.",
        );
      if (
        data.mode !== "demo" ||
        typeof data.sessionId !== "string" ||
        !data.sessionId ||
        typeof data.expiresAt !== "string"
      )
        throw new Error("The demo returned an invalid session.");
      hostedSession = data;
      return data as DemoSession;
    })
    .catch((error) => {
      bootstrapPromise = null;
      throw error;
    });
  return bootstrapPromise;
}
export function expireDemoSession() {
  hostedSession = null;
  bootstrapPromise = null;
  window.dispatchEvent(new Event("lightspace-session-expired"));
}
export async function resetHostedDemo() {
  await docuScoutApi("/session/reset", "POST", { confirm: true });
  try {
    if (hostedSession)
      localStorage.removeItem(
        `lightspace-hosted-demo-v1:${hostedSession.sessionId}`,
      );
  } catch {
    /* Server session was already reset. */
  }
  hostedSession = null;
  bootstrapPromise = null;
  window.location.assign("/");
}
export type CanonicalQuote = DemoQuote & {
  versionId: string;
  contentHash: string;
  validUntil: string;
  terms: string;
  deliverables: string[];
  exclusions: string[];
};
export type CanonicalRequest = WorkRequest & {
  engine: "docuscout-demo";
  mode: "demo";
  revision: number;
  stage: "pending_approval" | "issued" | "accepted" | "delivered" | "reviewed";
  quote?: CanonicalQuote;
  paymentStatus: "not_connected";
  collectedCents: 0;
  delivery?: {
    id: string;
    deliveredAt: string;
    reviewedAt?: string;
    title: string;
    content: string;
    contentHash: string;
  };
};
export async function docuScoutApi<T>(
  path: string,
  method = "GET",
  body?: unknown,
  role: "buyer" | "provider" = "buyer",
): Promise<T> {
  if (!docuscoutEnabled)
    throw new Error("This action requires the connected demo.");
  if (docuscoutHosted && !hostedSession)
    throw new Error("Open a demo session before continuing.");
  if (docuscoutHosted && role === "provider") {
    if (method === "GET") {
      path += "/simulate-provider-review";
      method = "POST";
      body = { confirm: true };
    } else {
      path = path
        .replace(/\/issue$/, "/simulate-issue")
        .replace(/\/deliver$/, "/simulate-delivery");
      body = { ...(body as object), confirm: true };
    }
  }
  const response = await fetch(`${DOCUSCOUT_BASE}/api/lightspace${path}`, {
    method,
    credentials: docuscoutHosted ? "same-origin" : "omit",
    headers: docuscoutHosted
      ? {
          "Content-Type": "application/json",
          "X-LightSpace-Session": hostedSession!.sessionId,
        }
      : {
          "Content-Type": "application/json",
          "X-DocuScout-Demo": "lightspace-v1",
          "X-Demo-Role": role,
        },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(
      "The demo server could not complete this request. Please retry.",
    );
  }
  if (docuscoutHosted && response.status === 401) expireDemoSession();
  if (!response.ok)
    throw new Error(data.error || `Request failed (${response.status}).`);
  return data as T;
}
export function quoteIdentity(r: CanonicalRequest, q: CanonicalQuote) {
  return {
    propertyId: r.propertyId,
    quoteId: q.id,
    revision: q.revision,
    versionId: q.versionId,
    contentHash: q.contentHash,
  };
}
