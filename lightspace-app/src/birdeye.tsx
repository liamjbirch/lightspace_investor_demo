import { TokenPaymentFlow } from "./token-payments";
import { PassportRequest, PASSPORT_ID } from "./passport";
import { docuscoutEnabled } from "./docuscout-api";
import { DocuScoutWork } from "./docuscout-work";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { Check, FileText, MapPin } from "lucide-react";
import { properties, services, money } from "./data";
import type { Property } from "./data";
import {
  Arrow,
  Badge,
  Empty,
  LandArtwork,
  PageTitle,
  SampleNote,
} from "./components";
import { useDemo } from "./state";
import { landActions } from "./marketplace-model";
import type { WorkRequest } from "./marketplace-model";

export function BirdEyeFeature({ property }: { property: Property }) {
  return (
    <section className="bird-feature">
      <LandArtwork />
      <div className="bird-feature-copy">
        <p className="eyebrow">Start here · BirdEye Farm</p>
        <h2>
          Know your land.
          <br />
          <em>Choose your next move.</em>
        </h2>
        <p>
          A first look at the evidence, the gaps and the questions to ask next.
          Keep every step in {property.name}’s workspace.
        </p>
        <div className="button-row">
          <Link
            className="button primary"
            to={`/services/land-review?property=${property.id}`}
          >
            Explore BirdEye Farm · $99 concept <Arrow />
          </Link>
          <Link
            className="text-link"
            to={`/services/land-review/sample?property=${property.id}`}
          >
            View sample report
          </Link>
        </div>
        <p className="fine-print">
          Proposed offering. Sample price and timing. No live analysis.
        </p>
      </div>
    </section>
  );
}
export function BirdEyeReport({ property }: { property: Property }) {
  return (
    <div className="land-report">
      <div>
        <LandArtwork />
        <p className="fine-print">
          Illustrative landscape and boundary. This image does not depict or
          assess {property.name}.
        </p>
        <p className="eyebrow">Evidence comes first</p>
        <h2>A useful starting point.</h2>
        <p>
          Before comparing land over time, establish what the evidence can
          support.
        </p>
        <dl className="evidence-grid">
          {[
            ["Property", property.name],
            ["Image source", "LightSpace concept illustration"],
            ["Acquisition date", "Unknown · no satellite scene supplied"],
            ["Cloud cover / resolution", "Unknown · no verified source data"],
            ["Boundary / coverage", "Illustrative · not surveyed"],
            ["Assessment status", "Sample only · no analysis performed"],
          ].map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="report-actions">
        {[
          [
            "Establish a baseline",
            "Confirm the boundary, permitted access and usable imagery before comparing dates.",
          ],
          [
            "Investigate changes",
            "Record observed differences only when dated source evidence exists. Turn uncertainty into questions for a site visit.",
          ],
          [
            "Agree the next action",
            "Ask a suitable local expert to scope the work. Nothing in this sample authorizes work or estimates quantities.",
          ],
        ].map(([title, text], i) => (
          <article className="panel" key={title}>
            <p className="eyebrow">0{i + 1}</p>
            <h3>{title}</h3>
            <p>{text}</p>
          </article>
        ))}
        <Link className="button secondary" to={`/services/land-review/evidence?property=${property.id}`}>Explore the original BirdEye Farm example <Arrow /></Link>
        <SampleNote>
          This sample is not a survey, title check, ecological certification or
          investment recommendation.
        </SampleNote>
      </div>
    </div>
  );
}
export function BirdEyeSample() {
  const [params] = useSearchParams();
  const { state } = useDemo();
  const p =
    properties.find(
      (p) => p.id === (params.get("property") || state.activePropertyId),
    ) || properties[0];
  return (
    <div className="container">
      <Link className="back-link" to={`/services/land-review?property=${p.id}`}>
        ← BirdEye Farm offering
      </Link>
      <PageTitle
        eyebrow="BirdEye Farm / example output"
        title="Questions worth checking."
        description={`${p.name} · Fictional project. Illustrative report.`}
      />
      <BirdEyeReport property={p} />
      <div className="button-row report-bottom">
        <Link className="button secondary" to={`/marketplace?property=${p.id}`}>
          Back to marketplace
        </Link>
        <Link
          className="button primary"
          to={`/checkout/land-review?property=${p.id}`}
        >
          Start a demo order <Arrow />
        </Link>
      </div>
    </div>
  );
}
export function RequestDetail() {
  const { id, requestId } = useParams();
  const { state, receiveDelivery, addDeliveryTasks, startWorkRequest } =
    useDemo();
  const navigate = useNavigate();
  const o = state.orders.find((o) => o.id === requestId && o.propertyId === id);
  const p = properties.find((p) => p.id === o?.propertyId);
  const s = services.find((s) => s.id === o?.serviceId);
  if ((!o || !p || !s) && docuscoutEnabled) {
    const linked = state.workRequests.find(
      (r) => r.sourceOrderId === requestId && r.propertyId === id,
    );
    const linkedProperty = properties.find((p) => p.id === linked?.propertyId);
    if (linked && linkedProperty)
      return (
        <div className="container">
          <Link
            className="back-link"
            to={`/work-requests/${encodeURIComponent(linked.id)}`}
          >
            ← Linked DocuScout work request
          </Link>
          <PageTitle
            eyebrow="BirdEye Farm / linked source context"
            title="Keep the evidence limits attached."
            description={`${linkedProperty.name} · Source request ${linked.sourceOrderId}`}
          />
          <SampleNote>
            The original browser-local brief is not available in this browser.
            The server retains its source request reference and property. This
            is the same illustrative report template, not a recovered original
            assessment.
          </SampleNote>
          <BirdEyeReport property={linkedProperty} />
        </div>
      );
  }
  if (!o || !p || !s)
    return (
      <div className="container">
        <Empty
          title="This request is not in this browser."
          description="It may have been reset. Create a new demo request from the marketplace."
          to="/marketplace"
          label="Browse services"
        />
      </div>
    );
  if (o.serviceId === PASSPORT_ID)
    return <PassportRequest order={o} property={p} />;
  const bird = o.serviceId === "land-review" && o.kind === "order";
  return (
    <div className="container request-page">
      <Link className="back-link" to={`/projects/${p.id}`}>
        ← {p.name} workspace
      </Link>
      <PageTitle
        eyebrow={`${s.provider} / demo request`}
        title={s.name}
        description={`${p.name} · ${p.location}`}
      >
        <Badge tone="sage">
          {o.tasksAddedAt
            ? "Actions in project"
            : o.deliveredAt
              ? "Sample ready"
              : "Demo brief created"}
        </Badge>
      </PageTitle>
      <div className="request-progress" aria-label="Demo request progress">
        {["Brief saved", "Sample delivery", "Project actions"].map(
          (label, i) => (
            <div
              className={
                i === 0 ||
                (i === 1 && o.deliveredAt) ||
                (i === 2 && o.tasksAddedAt)
                  ? "complete"
                  : ""
              }
              key={label}
            >
              <span>{i + 1}</span>
              {label}
            </div>
          ),
        )}
      </div>
      <div className="request-summary panel">
        <div>
          <p className="eyebrow">Your saved brief</p>
          <p className="preserve-lines">{o.brief}</p>
        </div>
        <dl className="definition-list">
          <div>
            <dt>Demo reference</dt>
            <dd>{o.id.slice(0, 8)}</dd>
          </div>
          <div>
            <dt>Price concept</dt>
            <dd>{money(s.price)} · USD reference estimate</dd>
          </div>
          <div>
            <dt>Provider activity</dt>
            <dd>None · demo simulation</dd>
          </div>
        </dl>
      </div>
      {bird && !o.deliveredAt && (
        <section className="delivery-prompt panel">
          <FileText size={32} />
          <h2>See what comes back.</h2>
          <p>
            Continue the walkthrough by adding a sample report to this request.
            No analysis runs and no provider receives your brief.
          </p>
          <button
            className="button primary"
            onClick={() => receiveDelivery(o.id)}
          >
            Simulate sample delivery <Arrow />
          </button>
        </section>
      )}
      {bird && o.deliveredAt && (
        <section className="section compact">
          <PageTitle
            eyebrow="Demo delivery / ready to review"
            title="From evidence to a next step."
            description={`Attached to ${p.name}. Saved ${new Date(o.deliveredAt).toLocaleDateString()}.`}
          />
          <BirdEyeReport property={p} />
          <div className="delivery-next panel">
            <div>
              <p className="eyebrow">Keep the work moving</p>
              <h2>Make the next step explicit.</h2>
              <ul className="plain-list">
                {landActions.map((t) => (
                  <li key={t.key}>{t.title}</li>
                ))}
              </ul>
            </div>
            <div className="delivery-buttons">
              {o.tasksAddedAt ? (
                <Link
                  className="button secondary full"
                  to={`/projects/${p.id}?tab=Tasks`}
                >
                  <Check size={17} /> View 3 added demo tasks
                </Link>
              ) : (
                <button
                  className="button primary full"
                  onClick={() => addDeliveryTasks(o.id)}
                >
                  Add 3 demo tasks to project <Arrow />
                </button>
              )}
              <button
                className={`button ${o.tasksAddedAt ? "primary" : "secondary"} full`}
                onClick={() => {
                  const workId = startWorkRequest(o.id);
                  if (workId)
                    navigate(`/work-requests/${encodeURIComponent(workId)}`);
                }}
              >
                Request follow-up work <Arrow />
              </button>
              <p className="fine-print">
                Choose a provider, edit the brief, and review a sample quote
                before creating a demo work order.
              </p>
            </div>
          </div>
        </section>
      )}
      {!bird && (
        <SampleNote>
          Your local brief is ready. Provider review and delivery are not
          connected. The BirdEye Farm demo order includes the sample delivery
          walkthrough.
        </SampleNote>
      )}
      <div className="button-row report-bottom">
        <Link className="button secondary" to={`/marketplace?property=${p.id}`}>
          Browse more expertise
        </Link>
        <Link className="text-link" to={`/services/${s.id}?property=${p.id}`}>
          View offering <Arrow />
        </Link>
      </div>
    </div>
  );
}
export function WorkRequestPage() {
  const { id } = useParams();
  const { state } = useDemo();
  const r = state.workRequests.find((r) => r.id === id);
  if (!r)
    return (
      <div className="container">
        <Empty
          title="This work request is not in this browser."
          description="Start from a BirdEye Farm sample delivery to preserve the property context."
          to="/projects"
          label="Open projects"
        />
      </div>
    );
  return docuscoutEnabled ? (
    <DocuScoutWork key={r.id} request={r} />
  ) : (
    <WorkRequestEditor key={r.id} request={r} />
  );
}
function WorkRequestEditor({ request: r }: { request: WorkRequest }) {
  const {
    saveQuote,
    acceptWorkQuote,
    setState,
    simulateWorkDelivery,
    reviewSpecialistDelivery,
  } = useDemo();
  const serviceId = r.serviceId;
  const brief = r.brief;
  function edit(values: Partial<Pick<WorkRequest, "brief" | "serviceId">>) {
    setState((s) => ({
      ...s,
      workRequests: s.workRequests.map((item) =>
        item.id === r.id && !item.accepted ? { ...item, ...values } : item,
      ),
    }));
  }
  function setServiceId(serviceId: string) {
    edit({ serviceId });
  }
  function setBrief(brief: string) {
    edit({ brief });
  }
  const p = properties.find((p) => p.id === r.propertyId)!;
  const s = services.find((s) => s.id === serviceId)!;
  const quote = r.accepted?.quote || r.quote;
  const edited =
    !!quote && (serviceId !== quote.serviceId || brief.trim() !== quote.scope);
  const accepted = !!r.accepted;
  const valid = brief.trim().length >= 15 && brief.trim().length <= 2000;
  return (
    <div className="container work-request">
      <Link
        className="back-link"
        to={`/projects/${p.id}/requests/${r.sourceOrderId}`}
      >
        ← BirdEye Farm delivery for {p.name}
      </Link>
      <PageTitle
        eyebrow="LightSpace marketplace / follow-up work"
        title={
          accepted
            ? "A clear scope. A shared commitment."
            : "Turn a question into scoped work."
        }
        description={`${p.name} · ${accepted ? "Demo work order saved" : "Choose an illustrative provider and review a sample quote."}`}
      />
      {accepted && <TokenPaymentFlow key={JSON.stringify(r.accepted)} request={r} />}
      {accepted && (
        <section id="specialist-delivery" className="panel specialist-delivery">
          <div>
            <p className="eyebrow">From agreed scope to reviewed work</p>
            <h2>
              {r.delivery?.reviewedAt
                ? "Demo delivery reviewed."
                : r.delivery
                  ? "A sample delivery, ready to review."
                  : "See the specialist delivery."}
            </h2>
            <Badge tone="sage">
              {r.delivery?.reviewedAt
                ? "Review complete · simulation"
                : r.delivery
                  ? "Sample ready · review needed"
                  : "Accepted demo scope · unscheduled"}
            </Badge>
            {!r.delivery ? (
              <>
                <p>
                  Continue the walkthrough with an illustrative{" "}
                  {s.name.toLowerCase()} deliverable. This does not schedule or
                  perform any provider work.
                </p>
                <button
                  className="button primary"
                  onClick={() => simulateWorkDelivery(r.id)}
                >
                  Simulate specialist delivery <Arrow />
                </button>
              </>
            ) : (
              <>
                <article className="specialist-document">
                  <p className="eyebrow">
                    Example planning brief / {quote!.provider}
                  </p>
                  <h3>{p.name}</h3>
                  <p>
                    <strong>Agreed scope · revision {quote!.revision}</strong>
                  </p>
                  <p className="preserve-lines">{quote!.scope}</p>
                  <h4>Included in this illustrative handoff</h4>
                  <ul className="check-list">
                    {s.deliverables.map((d) => (
                      <li key={d}>
                        <Check size={16} />
                        {d}
                      </li>
                    ))}
                  </ul>
                  <p>
                    <strong>Next decision:</strong> confirm missing site
                    evidence and agree responsibility for the next phase. No
                    site measurements, technical feasibility or actual project
                    outcome has been verified.
                  </p>
                  <Link
                    className="text-link"
                    to={`/projects/${p.id}/requests/${r.sourceOrderId}`}
                  >
                    Return to source BirdEye Farm delivery <Arrow />
                  </Link>
                </article>
                <div className="button-row">
                  {!r.delivery.reviewedAt && (
                    <button
                      className="button primary"
                      onClick={() => reviewSpecialistDelivery(r.id)}
                    >
                      Mark demo delivery reviewed <Check size={17} />
                    </button>
                  )}
                  <Link
                    className={`button ${r.delivery.reviewedAt ? "primary" : "secondary"}`}
                    to={`/projects/${p.id}?tab=Tasks`}
                  >
                    View project progress <Arrow />
                  </Link>
                  {r.delivery.reviewedAt && (
                    <Link
                      className="button secondary"
                      to={`/marketplace?property=${p.id}`}
                    >
                      Find the next service <Arrow />
                    </Link>
                  )}
                </div>
                <p className="fine-print">
                  Sample added locally{" "}
                  {new Date(r.delivery.deliveredAt).toLocaleDateString()}.{" "}
                  {r.delivery.reviewedAt
                    ? "Reviewed in this browser. No payment taken."
                    : "Review changes only this demo project. No provider is notified."}
                </p>
              </>
            )}
          </div>
        </section>
      )}
      <div className="checkout-grid">
        <section className="panel form-panel">
          <p className="eyebrow">Property stays attached</p>
          <h2>{p.name}</h2>
          <p className="muted">
            <MapPin size={14} /> {p.location}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!valid || accepted || s.price === null) return;
              saveQuote(r.id, serviceId, brief.trim(), {
                id: crypto.randomUUID(),
                revision: (r.quote?.revision || 0) + 1,
                serviceId,
                provider: s.provider,
                scope: brief.trim(),
                currency: "USD",
                lines: [
                  { description: s.name, quantity: 1, unitPrice: s.price },
                ],
                total: s.price,
                createdAt: new Date().toISOString(),
              });
            }}
          >
            <label>
              Choose a demo provider
              <select
                value={serviceId}
                disabled={accepted}
                onChange={(e) => setServiceId(e.target.value)}
              >
                {services
                  .filter((s) => s.id !== "land-review" && s.price !== null)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.provider} · {s.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Requested scope
              <textarea
                rows={6}
                minLength={15}
                maxLength={2000}
                required
                disabled={accepted}
                value={brief}
                onChange={(e) => setBrief(e.target.value)}
              />
            </label>
            <SampleNote>
              BirdEye Farm supplies context only. No measurements, quantities,
              provider availability or approval are inferred from the sample.
            </SampleNote>
            {!accepted && (
              <button
                className="button primary"
                type="submit"
                disabled={!valid || (!!quote && !edited)}
              >
                {quote ? "Create revised demo quote" : "Generate demo quote"}{" "}
                <Arrow />
              </button>
            )}
          </form>
        </section>
        <aside className="panel order-summary">
          <p className="eyebrow">
            {accepted ? "Accepted demo quote" : "Review before accepting"}
          </p>
          <h2>
            {quote
              ? `Quote · revision ${quote.revision}`
              : "Your scope, priced clearly."}
          </h2>
          {quote ? (
            <>
              <p>{quote.provider}</p>
              {quote.lines.map((line, i) => (
                <div className="quote-line" key={i}>
                  <strong>{line.description}</strong>
                  <span>
                    {line.quantity} fixed-scope package ×{" "}
                    {money(line.unitPrice)}
                  </span>
                </div>
              ))}
              <div className="summary-total">
                <span>Reference estimate · USD</span>
                <strong>{money(quote.total)}</strong>
              </div>
              <p className="fine-print">
                Fictional catalog rate. No tax, payment or platform fee is
                charged. Quantity is an explicit single package, not calculated
                from imagery.
              </p>
              <h3>Quoted scope</h3>
              <p className="preserve-lines">{quote.scope}</p>
              {accepted ? (
                <>
                  <Badge tone="sage">Demo work order created</Badge>
                  <p>
                    Scope, provider, property and price are frozen in this local
                    work order.
                  </p>
                  <Link
                    className="button primary full"
                    to={`/projects/${p.id}?tab=Tasks`}
                  >
                    Open project work item <Arrow />
                  </Link>
                </>
              ) : (
                <>
                  <button
                    className="button primary full"
                    disabled={edited}
                    onClick={() => acceptWorkQuote(r.id, quote.id)}
                  >
                    Accept demo quote <Arrow />
                  </button>
                  {edited && (
                    <p role="status">
                      Your brief changed. Create a revised quote before
                      accepting.
                    </p>
                  )}
                </>
              )}
            </>
          ) : (
            <p>
              Select a provider and edit the brief. The sample quote will use
              that provider’s catalog price.
            </p>
          )}
          <p className="fine-print">
            This walkthrough uses a browser-local quote and work-order model. No
            shared account, vendor message, booking or funds transfer.
          </p>
        </aside>
      </div>
    </div>
  );
}
