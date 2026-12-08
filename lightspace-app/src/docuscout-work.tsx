import { useEffect, useState } from "react";
import { TokenPaymentFlow } from "./token-payments";
import { Link } from "react-router-dom";
import { Arrow, Badge, PageTitle, SampleNote } from "./components";
import { properties, money } from "./data";
import { useDemo } from "./state";
import type { WorkRequest } from "./marketplace-model";
import { docuScoutApi, quoteIdentity, docuscoutHosted } from "./docuscout-api";
import type { CanonicalRequest, CanonicalQuote } from "./docuscout-api";
export function DocuScoutWork({ request: local }: { request: WorkRequest }) {
  const { syncServerRequest } = useDemo();
  const [record, setRecord] = useState<CanonicalRequest | null>(null);
  const [prepared, setPrepared] = useState<CanonicalQuote | null>(null);
  const [brief, setBrief] = useState(local.brief);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const p = properties.find((p) => p.id === local.propertyId)!;
  const path = `/requests/${encodeURIComponent(local.id)}`;
  function acceptResult(r: CanonicalRequest) {
    setRecord(r);
    setBrief(r.brief);
    setPrepared(null);
    syncServerRequest(r);
  }
  async function refresh() {
    setBusy(true);
    setError("");
    try {
      const r = await docuScoutApi<CanonicalRequest>(path);
      acceptResult(r);
    } catch (e) {
      const message = (e as Error).message;
      if (/not found|unknown request/i.test(message)) {
        setRecord(null);
      } else setError(message);
    } finally {
      setBusy(false);
      setLoaded(true);
    }
  }
  const localEngine = (local as Partial<CanonicalRequest>).engine;
  useEffect(() => {
    if (localEngine) void refresh();
    else setLoaded(true);
  }, [local.id, localEngine]);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const changed = !!record && brief.trim() !== record.brief;
  const accepted = !!record?.accepted;
  const quote = record?.accepted?.quote || record?.quote;
  const valid = brief.trim().length >= 15 && brief.trim().length <= 2000;
  return (
    <div className="container work-request">
      <Link
        className="back-link"
        to={`/projects/${p.id}/requests/${local.sourceOrderId}`}
      >
        ← Source BirdEye Farm request for {p.name}
      </Link>
      <PageTitle
        eyebrow={
          docuscoutHosted
            ? "LightSpace / connected demo work"
            : "LightSpace / original DocuScout local demo"
        }
        title={
          record?.delivery?.reviewedAt
            ? "Demo work reviewed and recorded."
            : "A clear brief. An accountable record."
        }
        description={`${p.name} · Fictional Terra Water Studio planning package`}
      />
      <SampleNote>
        {docuscoutHosted
          ? "Connected demo. Your brief, quotes and deliveries are saved in your own browser session's workspace for up to seven days. Use fictional information."
          : "Local integration demo. Quotes and lifecycle records persist in an isolated DocuScout fixture database."}{" "}
        Buyer and provider roles are simulations. No messages or payments.
      </SampleNote>
      {error && (
        <div className="panel integration-error" role="alert">
          <p>{error}</p>
          <button
            className="button secondary"
            disabled={busy}
            onClick={() => void refresh()}
          >
            Refresh server record
          </button>
        </div>
      )}
      {!loaded ? (
        <p role="status">Reading the DocuScout demo record…</p>
      ) : (
        <>
          <div className="checkout-grid">
            <section className="panel form-panel">
              <Badge>
                {record
                  ? record.stage.replaceAll("_", " ")
                  : "Local brief · not submitted"}
              </Badge>
              <h2>{p.name}</h2>
              <label>
                Provider
                <select disabled value="water">
                  <option value="water">
                    Terra Water Studio · Water resilience blueprint
                  </option>
                </select>
              </label>
              <p className="fine-print">
                This connected flow uses one explicit fixture catalog package.
                Other offerings remain illustrative browser walkthroughs.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!valid || accepted) return;
                  void run(async () => {
                    acceptResult(
                      await docuScoutApi<CanonicalRequest>(
                        "/requests",
                        "POST",
                        {
                          id: local.id,
                          propertyId: local.propertyId,
                          sourceOrderId: local.sourceOrderId,
                          serviceId: "water",
                          brief: brief.trim(),
                          expectedRevision: record?.revision || 0,
                        },
                      ),
                    );
                  });
                }}
              >
                <label>
                  Requested scope
                  <textarea
                    rows={6}
                    required
                    minLength={15}
                    maxLength={2000}
                    disabled={accepted || busy}
                    value={brief}
                    onChange={(e) => setBrief(e.target.value)}
                  />
                </label>
                {!accepted && (
                  <button
                    className="button primary"
                    disabled={busy || !valid || (!!record && !changed)}
                  >
                    {record
                      ? "Prepare revised DocuScout quote"
                      : "Prepare DocuScout quote"}{" "}
                    <Arrow />
                  </button>
                )}
              </form>
              <p className="fine-print">
                Reference estimates come from the fictional catalog. They do not set a platform-token amount or exchange rate.
              </p>
            </section>
            <aside className="panel order-summary">
              <p className="eyebrow">Original DocuScout quote engine</p>
              {record?.stage === "pending_approval" ? (
                <>
                  <h2>Provider review comes first.</h2>
                  <p>
                    The prepared quote is withheld from the buyer until the
                    simulated provider issues it.
                  </p>
                  {!prepared ? (
                    <button
                      className="button secondary full"
                      disabled={busy || changed}
                      onClick={() =>
                        void run(async () => {
                          const r = await docuScoutApi<CanonicalRequest>(
                            path,
                            "GET",
                            undefined,
                            "provider",
                          );
                          if (!r.quote)
                            throw new Error("No prepared quote is available.");
                          setPrepared(r.quote);
                        })
                      }
                    >
                      Review as demo provider
                    </button>
                  ) : (
                    <div className="provider-issue">
                      <Badge>Simulated provider view</Badge>
                      <h3>Prepared quote · revision {prepared.revision}</h3>
                      <p>{prepared.provider}</p>
                      <strong>{money(prepared.total)}</strong>
                      <p className="preserve-lines">{prepared.scope}</p>
                      <p>{prepared.terms}</p>
                      <button
                        className="button primary full"
                        disabled={busy || changed}
                        onClick={() =>
                          void run(async () =>
                            acceptResult(
                              await docuScoutApi<CanonicalRequest>(
                                `${path}/issue`,
                                "POST",
                                quoteIdentity(record, prepared),
                                "provider",
                              ),
                            ),
                          )
                        }
                      >
                        Simulate provider review and issue <Arrow />
                      </button>
                    </div>
                  )}
                </>
              ) : quote ? (
                <>
                  <h2>Quote · revision {quote.revision}</h2>
                  <p>{quote.provider}</p>
                  {quote.lines.map((line, i) => (
                    <div className="quote-line" key={i}>
                      <strong>{line.description}</strong>
                      <span>
                        {line.quantity} package × {money(line.unitPrice)}
                      </span>
                    </div>
                  ))}
                  <div className="summary-total">
                    <span>Reference estimate · USD</span>
                    <strong>{money(quote.total)}</strong>
                  </div>
                  <h3>Issued scope</h3>
                  <p className="preserve-lines">{quote.scope}</p>
                  {"validUntil" in quote && (
                    <>
                      <p className="fine-print">
                        Valid until{" "}
                        {new Date(String(quote.validUntil)).toLocaleString(
                          undefined,
                          { dateStyle: "medium", timeStyle: "short" },
                        )}
                      </p>
                      <details className="quote-terms" open>
                        <summary>Deliverables, exclusions and terms</summary>
                        <h4>Included</h4>
                        <ul className="plain-list">
                          {(quote as CanonicalQuote).deliverables.map((d) => (
                            <li key={d}>{d}</li>
                          ))}
                        </ul>
                        <h4>Excluded</h4>
                        <ul className="plain-list">
                          {(quote as CanonicalQuote).exclusions.map((d) => (
                            <li key={d}>{d}</li>
                          ))}
                        </ul>
                        <h4>Terms</h4>
                        <p>{(quote as CanonicalQuote).terms}</p>
                      </details>
                      <details className="quote-record">
                        <summary>Quote record</summary>
                        <p>
                          Original version:{" "}
                          {(quote as CanonicalQuote).versionId}
                        </p>
                        <p>
                          Content reference:{" "}
                          {(quote as CanonicalQuote).contentHash}
                        </p>
                      </details>
                    </>
                  )}
                  {accepted ? (
                    <Badge tone="sage">Accepted snapshot retained</Badge>
                  ) : (
                    <button
                      className="button primary full"
                      disabled={busy || changed}
                      onClick={() =>
                        void run(async () =>
                          acceptResult(
                            await docuScoutApi<CanonicalRequest>(
                              `${path}/accept`,
                              "POST",
                              {
                                ...quoteIdentity(
                                  record!,
                                  quote as CanonicalQuote,
                                ),
                                confirm: true,
                              },
                            ),
                          ),
                        )
                      }
                    >
                      Accept issued demo quote <Arrow />
                    </button>
                  )}
                </>
              ) : (
                <>
                  <h2>Start with the project brief.</h2>
                  <p>
                    Prepare a quote, inspect it as the demo provider, and
                    explicitly issue it for buyer review.
                  </p>
                </>
              )}
              {changed && (
                <p role="status">
                  Scope changed. Prepare and issue a revised quote before
                  acceptance.
                </p>
              )}
            </aside>
          </div>
          {accepted && <TokenPaymentFlow key={JSON.stringify(record!.accepted)} request={record!} />}
          {accepted && (
            <section id="specialist-delivery" className="panel specialist-delivery">
              <p className="eyebrow">Persisted delivery and buyer review</p>
              <h2>
                {record!.delivery?.reviewedAt
                  ? "Demo delivery reviewed."
                  : record!.delivery
                    ? "A sample delivery to review."
                    : "Continue to specialist delivery."}
              </h2>
              {!record!.delivery ? (
                <>
                  <p>
                    The server will attach one fictional planning document to
                    the accepted quote. No provider work is scheduled.
                  </p>
                  <button
                    className="button primary"
                    disabled={busy}
                    onClick={() =>
                      void run(async () =>
                        acceptResult(
                          await docuScoutApi<CanonicalRequest>(
                            `${path}/deliver`,
                            "POST",
                            { propertyId: p.id, confirm: true },
                            "provider",
                          ),
                        ),
                      )
                    }
                  >
                    Simulate provider delivery <Arrow />
                  </button>
                </>
              ) : (
                <>
                  <article className="specialist-document">
                    <h3>{record!.delivery.title}</h3>
                    <p className="fine-print">USD figures in this sample document are reference estimates. They do not set a token amount or confirm settlement.</p>
                    <p className="preserve-lines">{record!.delivery.content}</p>
                    <p className="fine-print">
                      Document integrity reference:{" "}
                      {record!.delivery.contentHash.slice(0, 16)}…
                    </p>
                  </article>
                  <div className="button-row">
                    {!record!.delivery.reviewedAt && (
                      <button
                        className="button primary"
                        disabled={busy}
                        onClick={() =>
                          void run(async () =>
                            acceptResult(
                              await docuScoutApi<CanonicalRequest>(
                                `${path}/review`,
                                "POST",
                                { propertyId: p.id, confirm: true },
                              ),
                            ),
                          )
                        }
                      >
                        Review demo delivery and complete task
                      </button>
                    )}
                    <Link
                      className="button secondary"
                      to={`/projects/${p.id}?tab=Tasks`}
                    >
                      Open project progress <Arrow />
                    </Link>
                    {record!.delivery.reviewedAt && (
                      <Link
                        className="button primary"
                        to={`/marketplace?property=${p.id}`}
                      >
                        Find the next service <Arrow />
                      </Link>
                    )}
                  </div>
                </>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
