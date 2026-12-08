import { useEffect, useState } from "react";
import { Flower } from "../components";
import {
  pilotApi,
  PilotApiError,
  cents,
  safeWebUrl,
} from "./api";
import type {
  PilotConfig,
  PilotOffer,
  PilotProject,
  PilotRequest,
  PilotQuote,
  PilotOrder,
} from "./contract";

type Workspace = { id: string; name: string; email: string; role: string };
const demoUrl =
  "https://lightspace-walkthrough-20261112.heartypier64.chatgpt.site";
let verification: { token: string; promise: Promise<unknown> } | null = null;
function orderFromHash() {
  return window.location.hash.match(/^#\/orders\/([a-f0-9-]{36})/)?.[1] || "";
}
export default function Pilot() {
  const [config, setConfig] = useState<PilotConfig | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [projects, setProjects] = useState<PilotProject[]>([]);
  const [requests, setRequests] = useState<PilotRequest[]>([]);
  const [orders, setOrders] = useState<PilotOrder[]>([]);
  const [providerOrders, setProviderOrders] = useState<PilotOrder[] | null>(
    null,
  );
  const [selectedOrder, setSelectedOrder] = useState(orderFromHash);
  const [selectedRequest, setSelectedRequest] = useState<PilotRequest | null>(
    null,
  );
  const [quote, setQuote] = useState<PilotQuote | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState("buyer");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [projectName, setProjectName] = useState("");
  const [location, setLocation] = useState("");
  const [projectId, setProjectId] = useState("");
  const [offerId, setOfferId] = useState("");
  const [brief, setBrief] = useState("");
  const [scope, setScope] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [projectKey, setProjectKey] = useState(() => crypto.randomUUID());
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  function clearWork() {
    setProjects([]);
    setRequests([]);
    setOrders([]);
    setProviderOrders(null);
    setQuote(null);
    setSelectedRequest(null);
    setSelectedOrder("");
    setProjectId("");
    setProjectName("");
    setLocation("");
    setBrief("");
    setScope("");
    setAcceptedTerms(false);
    setProjectKey(crypto.randomUUID());
    setRequestKey(crypto.randomUUID());
    setName("");
    setEmail("");
  }
  async function refresh() {
    const [cfg, session] = await Promise.all([
      pilotApi<PilotConfig>("/api/marketplace/config"),
      pilotApi<{ workspace: Workspace | null }>("/api/session"),
    ]);
    setConfig({ ...cfg, available: false, checkoutAvailable: false, mode: "closed" });
    setWorkspace(session.workspace);
    if (!session.workspace) {
      clearWork();
      return;
    }
    const [p, r, o] = await Promise.all([
      pilotApi<{ projects: PilotProject[] }>("/api/marketplace/projects"),
      pilotApi<{ requests: PilotRequest[] }>("/api/marketplace/requests"),
      pilotApi<{ orders: PilotOrder[] }>("/api/marketplace/orders"),
    ]);
    setProjects(p.projects);
    setRequests(r.requests);
    setOrders(o.orders);
    if (selectedRequest) {
      const latest = r.requests.find((x) => x.id === selectedRequest.id);
      setSelectedRequest(latest || null);
      if (latest?.quoteId && !latest.orderId)
        setQuote(
          (
            await pilotApi<{ quote: PilotQuote }>(
              `/api/marketplace/quotes/${latest.quoteId}`,
            )
          ).quote,
        );
      else setQuote(null);
      if (latest?.revision !== selectedRequest.revision)
        setAcceptedTerms(false);
    }
    setProjectId((id) =>
      p.projects.some((x) => x.id === id) ? id : p.projects[0]?.id || "",
    );
    setOfferId((id) =>
      cfg.offers.some((x) => x.id === id) ? id : cfg.offers[0]?.id || "",
    );
  }
  function showError(e: unknown) {
    setError((e as Error).message);
    if (e instanceof PilotApiError && e.status === 401) {
      setWorkspace(null);
      clearWork();
    }
  }
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (e) {
      showError(e);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    let active = true;
    async function boot() {
      try {
        const token = new URLSearchParams(window.location.hash.slice(1)).get(
          "verify",
        );
        if (token) {
          setNotice("");
          setError("");
          window.history.replaceState(null, "", window.location.pathname);
          if (verification?.token !== token)
            verification = { token, promise: pilotApi("/api/auth/verify", { token }) };
        }
        if (verification) await verification.promise;
        if (active) await refresh();

      } catch (e) {
        if (active) showError(e);
      } finally {
        if (active) setLoading(false);
      }
    }
    void boot();
    const hash = () => {
      setSelectedOrder(orderFromHash());
      setTab("buyer");
      if (new URLSearchParams(window.location.hash.slice(1)).has("verify")) {
        clearWork();
        setWorkspace(null);
        setLoading(true);
        setError("");
        void boot();
      }
    };
    window.addEventListener("hashchange", hash);
    return () => {
      active = false;
      window.removeEventListener("hashchange", hash);
    };
  }, []);
  async function openRequest(request: PilotRequest) {
    setSelectedRequest(request);
    setScope(request.brief);
    setQuote(null);
    setAcceptedTerms(false);
    if (request.orderId) {
      window.location.hash = `/orders/${request.orderId}`;
      setSelectedOrder(request.orderId);
      return;
    }
    if (request.quoteId)
      setQuote(
        (
          await pilotApi<{ quote: PilotQuote }>(
            `/api/marketplace/quotes/${request.quoteId}`,
          )
        ).quote,
      );
  }
  function updateOrder(order: PilotOrder) {
    setOrders((items) => [order, ...items.filter((o) => o.id !== order.id)]);
    setProviderOrders(
      (items) => items?.map((o) => (o.id === order.id ? order : o)) || null,
    );
  }
  const order = orders.find((o) => o.id === selectedOrder);
  const offer = config?.offers.find((o) => o.id === offerId);
  const changed = !!selectedRequest && scope.trim() !== selectedRequest.brief;
  return (
    <>
      <div className="demo-banner">
        <span>
          {config?.mode === "live"
            ? "LightSpace native services"
            : config?.mode === "test"
              ? "Illustrative platform-token payments · No transfer"
              : "LightSpace pilot · Preparing to open"}
        </span>
        <a href={demoUrl}>Explore the demo world</a>
      </div>
      <header className="header pilot-header">
        <a className="brand" href="/lightspace/">
          <Flower />
          <span>
            LIGHTSPACE<small>PLACE. EVIDENCE. ACTION.</small>
          </span>
        </a>
        {workspace && (
          <div className="button-row">
            <button
              className="text-link"
              onClick={() => {
                setSelectedOrder("");
                setTab("buyer");
                window.location.hash = "";
              }}
            >
              My projects
            </button>
            <button
              className="text-link"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const result = await pilotApi<{ orders: PilotOrder[] }>(
                    "/api/marketplace/provider/orders",
                  );
                  setProviderOrders(result.orders);
                  setTab("provider");
                })
              }
            >
              Provider work
            </button>
            <button
              className="text-link"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await pilotApi("/api/logout", {});
                  setWorkspace(null);
                  clearWork();
                })
              }
            >
              Sign out
            </button>
          </div>
        )}
      </header>
      <main className="container pilot-main">
        <div className="page-title">
          <div>
            <p className="eyebrow">LightSpace / scoped services</p>
            <h1>Turn a property brief into delivered work.</h1>
            <p>
              Keep the project, agreed scope and delivery in one place. Platform-specific crypto is the payment direction.
            </p>
          </div>
        </div>
        {error && (
          <div className="panel integration-error" role="alert">
            <p>{error}</p>
            <button
              className="button secondary"
              disabled={busy}
              onClick={() => void run(refresh)}
            >
              Refresh current records
            </button>
          </div>
        )}
        {notice && (
          <p role="status" className="panel">
            {notice}
          </p>
        )}
        {loading ? (
          <p role="status">Loading the pilot workspace…</p>
        ) : !config ? (
          <p>The pilot is unavailable. Please retry.</p>
        ) : (
          <>
            {(!config.available || config.mode === "closed") && (
              <section className="panel">
                <p className="eyebrow">{config.vendor?.displayName || "Bidgrove"} / native LightSpace vendor</p>
                <h2>Bidgrove Quote Pack</h2>
                <p>
                  Turn your price list and project quantities into a checked, traceable quote pack. Inspect the itemized quote, customer-safe CSV, printable scope and source-row trace in the fictional sample.
                </p>
                <a className="button primary" href="https://lightspace-docuscout-demo.fly.dev/services/bidgrove-quote-pack">Preview quote pack</a>
                <div className="platform-payment-note"><h3>Platform-specific crypto</h3><p>Platform-token amount: <strong>To be defined</strong>. No wallet, transfer or settlement is connected. Reference estimates do not set a token exchange rate.</p></div>
                <p>New orders remain closed. The sample’s work subtotal is separate from Bidgrove’s service fee, which has not been set.</p>
                <a className="button secondary" href="https://lightspace-docuscout-demo.fly.dev/payments">
                  Explore the illustrative payment flow
                </a>
              </section>
            )}
            {config.mode === "test" && (
              <p className="intelligence-banner">
                Demo mode. All quotes and fulfillment here are for
                acceptance testing.
              </p>
            )}
            {!workspace ? (
              config.available && (
                <section className="panel form-panel pilot-signin">
                  <h2>Sign in to your project workspace.</h2>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void run(async () => {
                        await pilotApi("/api/auth/start", {
                          email,
                          name,
                          experience: "lightspace",
                        });
                        setNotice(
                          "Check your email for the sign-in link. It returns you to this LightSpace workspace.",
                        );
                      });
                    }}
                  >
                    <label>
                      Your name or team
                      <input
                        required
                        maxLength={100}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                    </label>
                    <label>
                      Email
                      <input
                        required
                        type="email"
                        maxLength={254}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </label>
                    <button className="button primary" disabled={busy}>
                      Email me a sign-in link
                    </button>
                  </form>
                </section>
              )
            ) : tab === "provider" ? (
              <section>
                <h2>Assigned provider work</h2>
                <p>
                  Only work assigned to your signed-in account appears here.
                </p>
                {!providerOrders?.length && <p>No assigned orders.</p>}
                {providerOrders?.map((o) => (
                  <ProviderWork
                    key={o.id}
                    order={o}
                    busy={busy}
                    run={run}
                    update={updateOrder}
                  />
                ))}
              </section>
            ) : order ? (
              <OrderView
                key={order.id}
                order={order}
                config={config}
                busy={busy}
                run={run}
                update={updateOrder}
              />
            ) : (
              <>
                {selectedOrder && (
                  <p role="status">
                    This order is unavailable in this signed-in workspace.
                    Refresh your records or choose an order below.
                  </p>
                )}
                <div className="pilot-overview">
                  <section className="panel">
                    <p className="eyebrow">01 / Your property</p>
                    <h2>Create a project.</h2>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void run(async () => {
                          const result = await pilotApi<{
                            project: PilotProject;
                          }>("/api/marketplace/projects", {
                            idempotencyKey: projectKey,
                            name: projectName,
                            location,
                          });
                          setProjectId(result.project.id);
                          setProjectKey(crypto.randomUUID());
                          setProjectName("");
                          setLocation("");
                          await refresh();
                        });
                      }}
                    >
                      <label>
                        Project name
                        <input
                          required
                          maxLength={160}
                          value={projectName}
                          onChange={(e) => setProjectName(e.target.value)}
                        />
                      </label>
                      <label>
                        Location
                        <input
                          required
                          maxLength={300}
                          value={location}
                          onChange={(e) => setLocation(e.target.value)}
                        />
                      </label>
                      <button
                        className="button secondary"
                        disabled={busy || !config.available}
                      >
                        Create project
                      </button>
                    </form>
                  </section>
                  <section className="panel">
                    <p className="eyebrow">02 / Scope the work</p>
                    <h2>Request an approved service.</h2>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void run(async () => {
                          const result = await pilotApi<{
                            request: PilotRequest;
                          }>("/api/marketplace/requests", {
                            idempotencyKey: requestKey,
                            projectId,
                            offerId,
                            brief,
                          });
                          setRequestKey(crypto.randomUUID());
                          await refresh();
                          await openRequest(result.request);
                        });
                      }}
                    >
                      <label>
                        Project
                        <select
                          required
                          value={projectId}
                          onChange={(e) => setProjectId(e.target.value)}
                        >
                          <option value="">Choose a project</option>
                          {projects.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} · {p.location}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Service
                        <select
                          required
                          value={offerId}
                          onChange={(e) => setOfferId(e.target.value)}
                        >
                          <option value="">Choose a service</option>
                          {config.offers.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.title} · {cents(o.priceCents)}
                            </option>
                          ))}
                        </select>
                      </label>
                      {offer && <OfferSummary offer={offer} />}
                      <label>
                        Project brief
                        <textarea
                          required
                          minLength={15}
                          maxLength={4000}
                          rows={5}
                          value={brief}
                          onChange={(e) => setBrief(e.target.value)}
                        />
                      </label>
                      <button
                        className="button primary"
                        disabled={
                          busy || !config.available || !projectId || !offerId
                        }
                      >
                        Save request
                      </button>
                    </form>
                  </section>
                </div>
                {selectedRequest && !selectedRequest.orderId && (
                  <section className="panel pilot-quote">
                    <p className="eyebrow">03 / Review before you commit</p>
                    <h2>Your requested scope</h2>
                    <label>
                      Scope
                      <textarea
                        rows={5}
                        minLength={15}
                        maxLength={4000}
                        value={scope}
                        onChange={(e) => {
                          setScope(e.target.value);
                          setAcceptedTerms(false);
                        }}
                      />
                    </label>
                    <button
                      className="button secondary"
                      disabled={true}
                      onClick={() =>
                        void run(async () => {
                          let r = selectedRequest;
                          if (changed) {
                            r = (
                              await pilotApi<{ request: PilotRequest }>(
                                `/api/marketplace/requests/${r.id}/revise`,
                                { expectedRevision: r.revision, brief: scope },
                              )
                            ).request;
                            setSelectedRequest(r);
                            setQuote(null);
                          }
                          const q = (
                            await pilotApi<{ quote: PilotQuote }>(
                              `/api/marketplace/requests/${r.id}/quote`,
                              { expectedRevision: r.revision },
                            )
                          ).quote;
                          setQuote(q);
                          setAcceptedTerms(false);
                          await refresh();
                        })
                      }
                    >
                      {changed
                        ? "Save revision and request quote"
                        : "Request current quote"}
                    </button>
                    {quote && (
                      <>
                        <h2>Quote for {quote.project.name}</h2>
                        <p>
                          {quote.seller.legalName} · {quote.offer.providerName}
                        </p>
                        <p className="preserve-lines">{quote.brief}</p>
                        <OfferSummary offer={quote.offer} />
                        <div className="quote-lines">
                          {quote.lines.map((line, i) => (
                            <div className="quote-line" key={i}>
                              <span>
                                {line.description} · {line.quantity} {line.unit}
                              </span>
                              <strong>{cents(line.totalCents)}</strong>
                            </div>
                          ))}
                        </div>
                        <div className="summary-total">
                          <span>Quote total · USD</span>
                          <strong>{cents(quote.totalCents)}</strong>
                        </div>
                        <p>
                          Valid until{" "}
                          {new Date(quote.validUntil).toLocaleString()}.
                        </p>
                        <details open className="quote-terms">
                          <summary>Terms and refund policy</summary>
                          <p className="preserve-lines">
                            {quote.offer.termsText}
                          </p>
                          <p>{quote.offer.refundPolicy}</p>
                          <p className="fine-print">
                            Terms version: {quote.offer.termsVersion}
                          </p>
                        </details>
                        <label className="checkbox-label">
                          <input
                            type="checkbox"
                            checked={acceptedTerms}
                            onChange={(e) => setAcceptedTerms(e.target.checked)}
                            disabled={changed}
                          />
                          <span>
                            I accept this scope, price, delivery terms and
                            refund policy. Payment is a separate step.
                          </span>
                        </label>
                        {changed && (
                          <p role="status">
                            Your scope changed. Request a revised quote before
                            accepting.
                          </p>
                        )}
                        <button
                          className="button primary"
                          disabled={
                            !config.available ||
                            busy ||
                            changed ||
                            !acceptedTerms ||
                            Date.now() > Date.parse(quote.validUntil)
                          }
                          onClick={() =>
                            void run(async () => {
                              const result = await pilotApi<{
                                order: PilotOrder;
                              }>(`/api/marketplace/quotes/${quote.id}/accept`, {
                                requestRevision: quote.requestRevision,
                                termsVersion: quote.offer.termsVersion,
                                confirm: true,
                              });
                              updateOrder(result.order);
                              setSelectedOrder(result.order.id);
                              window.location.hash = `/orders/${result.order.id}`;
                            })
                          }
                        >
                          Accept scope and continue
                        </button>
                      </>
                    )}
                  </section>
                )}
                <section className="section">
                  <h2>Your requests</h2>
                  <div className="pilot-records">
                    {requests.map((r) => (
                      <button
                        className="panel"
                        key={r.id}
                        disabled={busy}
                        onClick={() => void run(() => openRequest(r))}
                      >
                        <strong>
                          {projects.find((p) => p.id === r.projectId)?.name ||
                            "Project"}
                        </strong>
                        <span>
                          Revision {r.revision} ·{" "}
                          {r.orderId
                            ? "Scope accepted"
                            : r.quoteId
                              ? "Quote available"
                              : "Brief saved"}
                        </span>
                        <p>{r.brief}</p>
                      </button>
                    ))}
                  </div>
                </section>
                <section className="section">
                  <h2>Your orders</h2>
                  <div className="pilot-records">
                    {orders.map((o) => (
                      <button
                        className="panel"
                        key={o.id}
                        onClick={() => {
                          setSelectedOrder(o.id);
                          window.location.hash = `/orders/${o.id}`;
                        }}
                      >
                        <strong>{o.quote.project.name}</strong>
                        <span>{o.quote.offer.title}</span>
                        <p>
                          Payment: {o.payment.status.replaceAll("_", " ")} ·
                          Work: {o.fulfillment.status.replaceAll("_", " ")}
                        </p>
                      </button>
                    ))}
                  </div>
                </section>
              </>
            )}
          </>
        )}
      </main>
      <footer>
        <span>LightSpace · Place. Evidence. Action.</span>
        {config?.seller && (
          <p>
            Seller: {config.seller}
            {config.supportEmail && (
              <>
                {" "}
                ·{" "}
                <a href={`mailto:${config.supportEmail}`}>
                  {config.supportEmail}
                </a>
              </>
            )}
          </p>
        )}
        <a href={demoUrl}>Return to the demo world</a>
      </footer>
    </>
  );
}
function OfferSummary({ offer }: { offer: PilotOffer }) {
  return (
    <div className="pilot-offer">
      <h3>{offer.title}</h3>
      <p>{offer.description}</p>
      <p>
        {cents(offer.priceCents)} · {offer.deliveryDays} day delivery terms
      </p>
      <details>
        <summary>Inputs, deliverables and exclusions</summary>
        <h4>Required inputs</h4>
        <ul>
          {offer.requiredInputs.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <h4>Included</h4>
        <ul>
          {offer.deliverables.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <h4>Excluded</h4>
        <ul>
          {offer.exclusions.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}
type Actions = {
  busy: boolean;
  run: (action: () => Promise<void>) => Promise<void>;
  update: (order: PilotOrder) => void;
};
function OrderView({
  order: o,
  run,
  update,
}: { order: PilotOrder; config: PilotConfig } & Actions) {
  const [reviewed, setReviewed] = useState(false);
  return (
    <section className="panel pilot-order">
      <p className="eyebrow">Accepted work / {o.quote.project.name}</p>
      <h2>{o.quote.offer.title}</h2>
      <p>
        {o.quote.seller.legalName} · {o.quote.offer.providerName}
      </p>
      <div className="pilot-status">
        <span>
          Scope accepted
          <br />
          <strong>{cents(o.quote.totalCents)}</strong>
        </span>
        <span>
          Payment
          <br />
          <strong>{o.payment.status.replaceAll("_", " ")}</strong>
        </span>
        <span>
          Delivery
          <br />
          <strong>{o.fulfillment.status.replaceAll("_", " ")}</strong>
        </span>
      </div>
      <p className="preserve-lines">{o.quote.brief}</p>
      <details>
        <summary>Accepted scope and terms</summary>
        <OfferSummary offer={o.quote.offer} />
        <p className="preserve-lines">{o.quote.offer.termsText}</p>
        <p>{o.quote.offer.refundPolicy}</p>
        <p>
          Accepted {new Date(o.acceptedAt).toLocaleString()} · terms{" "}
          {o.quote.offer.termsVersion}
        </p>
      </details>
      <div className="platform-payment-note">
        <p className="eyebrow">LightSpace native platform crypto</p>
        <h3>Platform-token amount to be defined.</h3>
        <p>This historical scope record does not authorize payment. Reference estimates are not token prices. Native settlement is not connected.</p>
        <a className="button secondary" href="https://lightspace-docuscout-demo.fly.dev/payments">Explore the illustrative payment flow</a>
      </div>
      {o.fulfillment.dueAt && (
        <p>Delivery due: {new Date(o.fulfillment.dueAt).toLocaleString()}</p>
      )}
      {o.delivery && (
        <article className="specialist-document">
          <h2>{o.delivery.title}</h2>
          <p className="preserve-lines">{o.delivery.body}</p>
          {o.delivery.sources.length > 0 && (
            <>
              <h3>Delivery sources</h3>
              <ul>
                {o.delivery.sources.map((s, i) => (
                  <li key={i}>
                    {safeWebUrl(s.url) ? (
                      <a
                        href={safeWebUrl(s.url)!}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {s.title}
                      </a>
                    ) : (
                      s.title
                    )}
                    {s.observedAt && ` · ${s.observedAt}`}
                  </li>
                ))}
              </ul>
            </>
          )}
          {o.delivery.reviewedAt ? (
            <p>Reviewed {new Date(o.delivery.reviewedAt).toLocaleString()}</p>
          ) : (
            <>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={reviewed}
                  onChange={(e) => setReviewed(e.target.checked)}
                />
                <span>
                  I have reviewed this delivery against the accepted scope.
                </span>
              </label>
              <button
                className="button primary"
                disabled={true}
                onClick={() =>
                  void run(async () =>
                    update(
                      (
                        await pilotApi<{ order: PilotOrder }>(
                          `/api/marketplace/orders/${o.id}/review`,
                          { deliveryId: o.delivery!.id, confirm: true },
                        )
                      ).order,
                    ),
                  )
                }
              >
                Record delivery review
              </button>
            </>
          )}
        </article>
      )}
      {o.refundRequest && <p>Historical refund request: {o.refundRequest.reason}. This is not evidence of token settlement or refund.</p>}
      <p className="fine-print">New native settlement, fulfillment and refund actions remain closed.</p>
    </section>
  );
}
function ProviderWork({
  order: o,
  busy,
  run,
  update,
}: { order: PilotOrder } & Actions) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [sourceTitle, setSourceTitle] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceDate, setSourceDate] = useState("");
  const [deliveryId] = useState(() => crypto.randomUUID());
  return (
    <article className="panel pilot-provider">
      <h3>
        {o.quote.project.name} · {o.quote.offer.title}
      </h3>
      <p>
        Payment: {o.payment.status} · Work:{" "}
        {o.fulfillment.status.replaceAll("_", " ")}
      </p>
      <p className="preserve-lines">{o.quote.brief}</p>
      <OfferSummary offer={o.quote.offer} />
      {o.payment.status !== "paid" ? (
        <p>Fulfillment is held until the server verifies payment.</p>
      ) : o.delivery ? (
        <>
          <h4>{o.delivery.title}</h4>
          <p className="preserve-lines">{o.delivery.body}</p>
          <p>
            {o.delivery.reviewedAt
              ? "Buyer review recorded"
              : "Awaiting buyer review"}
          </p>
        </>
      ) : (
        <>
          <button
            className="button secondary"
            disabled={true}
            onClick={() =>
              void run(async () =>
                update(
                  (
                    await pilotApi<{ order: PilotOrder }>(
                      `/api/marketplace/provider/orders/${o.id}/start`,
                      {},
                    )
                  ).order,
                ),
              )
            }
          >
            Start assigned work
          </button>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () =>
                update(
                  (
                    await pilotApi<{ order: PilotOrder }>(
                      `/api/marketplace/provider/orders/${o.id}/deliver`,
                      {
                        id: deliveryId,
                        title,
                        body,
                        sources: sourceUrl
                          ? [
                              {
                                title: sourceTitle,
                                url: sourceUrl,
                                observedAt: sourceDate || null,
                              },
                            ]
                          : [],
                      },
                    )
                  ).order,
                ),
              );
            }}
          >
            <label>
              Delivery title
              <input
                required
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label>
              Delivered work
              <textarea
                required
                minLength={30}
                maxLength={20000}
                rows={8}
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
            </label>
            <label>
              Source title
              <input
                required={!!sourceUrl}
                maxLength={160}
                value={sourceTitle}
                onChange={(e) => setSourceTitle(e.target.value)}
              />
            </label>
            <label>
              Source URL (optional)
              <input
                type="url"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
              />
            </label>
            <label>
              Observation date (optional)
              <input
                type="date"
                value={sourceDate}
                onChange={(e) => setSourceDate(e.target.value)}
              />
            </label>
            <button className="button primary" disabled={busy}>
              Submit completed delivery
            </button>
          </form>
        </>
      )}
    </article>
  );
}
