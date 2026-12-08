import { PlatformPaymentNote } from "./token-payments";
import { isPreviewService } from "./vendor-offers";
import { docuscoutHosted } from "./docuscout-api";
import { useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  Check,
  CheckCircle2,
  FileText,
  Leaf,
  Plus,
  Download,
  ChevronRight,
  LoaderCircle,
  MapPin,
  Users,
} from "lucide-react";
import { properties, services, imagePath, money } from "./data";
import {
  Arrow,
  Badge,
  PageTitle,
  SectionTitle,
  SampleNote,
  Empty,
  Modal,
} from "./components";
import { useDemo } from "./state";
import type { Listing } from "./state";
export function Checkout() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { state, setState, addOrder } = useDemo();
  const s = services.find((x) => x.id === id);
  const propertyId = params.get("property") || state.activePropertyId;
  const draftKey = `${id}:${propertyId}:${params.get("kind") || "order"}`;
  const draft = state.drafts[draftKey];
  const brief =
    draft?.brief ??
    "We would like a practical first assessment, with clear priorities and a phased plan for our regenerative property.";
  const timing = draft?.timing ?? "Within the next month";
  function setBrief(value: string) {
    setState((s) => ({
      ...s,
      drafts: { ...s.drafts, [draftKey]: { brief: value, timing } },
    }));
  }
  function setTiming(value: string) {
    setState((s) => ({
      ...s,
      drafts: { ...s.drafts, [draftKey]: { brief, timing: value } },
    }));
  }
  function setPropertyId(value: string) {
    setParams((prev) => {
      const n = new URLSearchParams(prev);
      n.set("property", value);
      return n;
    });
  }
  const [consent, setConsent] = useState(false);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [checkoutId] = useState(() => crypto.randomUUID());
  const navigate = useNavigate();
  const inquiry =
    params.get("kind") === "inquiry" || s?.id === "pipesxyz-property-passport";
  const p = properties.find((p) => p.id === propertyId) || properties[0];
  if (isPreviewService(id || "")) return <Empty title="This offer is a preview." description="LightSpace orders are not open. You can inspect the original sample output without creating a request or payment." to={`/services/${id}?property=${p.id}`} label="View the offer preview" />;
  if (!s)
    return (
      <Empty
        title="Choose a service first"
        description="Your demo starts with a clearly scoped offering."
        to="/marketplace"
        label="Browse marketplace"
      />
    );
  async function submit() {
    if (!s || busy) return;
    setBusy(true);
    setSubmitError("");
    try {
      const orderId = await addOrder(
        {
          serviceId: s.id,
          propertyId: p.id,
          brief: `${brief}\nPreferred timing: ${timing}`,
          kind: inquiry ? "inquiry" : "order",
        },
        checkoutId,
      );
      navigate(`/confirmation/${orderId}`);
    } catch (e) {
      setSubmitError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="container checkout">
      {submitError && (
        <div className="panel integration-error" role="alert">
          {submitError}
        </div>
      )}
      <Link className="back-link" to={`/services/${s.id}?property=${p.id}`}>
        ← Back to service
      </Link>
      <PageTitle
        eyebrow={
          inquiry ? "Make the first connection" : "Bring your project forward"
        }
        title={
          inquiry
            ? "A good introduction starts here."
            : "A clear brief. A shared beginning."
        }
      />
      <div className="checkout-steps">
        <span className={!review ? "active" : ""}>
          01 <b>Your brief</b>
        </span>
        <ChevronRight size={16} />
        <span className={review ? "active" : ""}>
          02 <b>Review</b>
        </span>
        <ChevronRight size={16} />
        <span>
          03 <b>Project workspace</b>
        </span>
      </div>
      <div className="checkout-grid">
        <section className="panel form-panel">
          {!review ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setReview(true);
              }}
            >
              <h2>
                {inquiry ? "Draft your introduction" : "Tell us about the work"}
              </h2>
              <p className="muted">
                Use the sample brief or make it your own. Please use fictional
                information.
              </p>
              <label>
                Project
                <select
                  value={p.id}
                  onChange={(e) => setPropertyId(e.target.value)}
                >
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                What would you like to achieve?
                <textarea
                  minLength={15}
                  maxLength={2000}
                  required
                  rows={5}
                  value={brief}
                  onChange={(e) => setBrief(e.target.value)}
                />
                <small>
                  A few sentences about the goal, constraints and desired
                  outcome.
                </small>
              </label>
              <label>
                Preferred timing
                <select
                  value={timing}
                  onChange={(e) => setTiming(e.target.value)}
                >
                  <option>Within the next month</option>
                  <option>In 1 to 3 months</option>
                  <option>Still exploring</option>
                </select>
              </label>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  required
                />
                <span>
                  {docuscoutHosted && s.id === "land-review" && !inquiry
                    ? "I understand this is a demo. My fictional brief is saved in my own demo workspace for up to seven days. No provider is contacted."
                    : "I understand this is a demo. My brief stays in this browser and no provider is contacted."}
                </span>
              </label>
              <button className="button primary" type="submit">
                Review demo {inquiry ? "inquiry" : "order"} <Arrow />
              </button>
            </form>
          ) : (
            <>
              <p className="eyebrow">Ready for a review</p>
              <h2>{inquiry ? "Your introduction brief" : "Your demo order"}</h2>
              <dl className="definition-list">
                <div>
                  <dt>Project</dt>
                  <dd>{p.name}</dd>
                </div>
                <div>
                  <dt>Provider</dt>
                  <dd>{s.provider}</dd>
                </div>
                <div>
                  <dt>Timing</dt>
                  <dd>{timing}</dd>
                </div>
              </dl>
              <h3 className="small-heading">Your goal</h3>
              <p className="preserve-lines">{brief}</p>
              <SampleNote>
                {inquiry
                  ? "This creates a demo inquiry. Nothing is sent to the provider."
                  : "This creates a demo order. No payment is collected, funds held or service booked."}
              </SampleNote>
              <div className="button-row">
                <button
                  className="button secondary"
                  disabled={busy}
                  onClick={() => setReview(false)}
                >
                  Edit brief
                </button>
                <button
                  className="button primary"
                  disabled={busy}
                  onClick={submit}
                >
                  {busy ? (
                    <>
                      <LoaderCircle size={17} className="spin" />
                      Creating demo...
                    </>
                  ) : (
                    <>
                      Create demo {inquiry ? "inquiry" : "order"} <Arrow />
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </section>
        <aside className="panel order-summary">
          <p className="eyebrow">Your next step</p>
          <span className={`provider-avatar ${s.color}`}>{s.initials}</span>
          <h3>{s.name}</h3>
          <p>{s.provider}</p>
          <div className="summary-row">
            <span>Reference estimate · USD</span>
            <strong>{money(s.price)}</strong>
          </div>
          <div className="summary-row">
            <span>Estimated duration</span>
            <strong>{s.duration}</strong>
          </div>
          <div className="summary-total">
            <span>Platform-token amount</span>
            <strong>To be defined</strong>
          </div>
          <PlatformPaymentNote />
          <h4>Scope at a glance</h4>
          <ul className="check-list">
            {s.deliverables.map((d) => (
              <li key={d}>
                <Check size={15} />
                {d}
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}
export function Confirmation() {
  const { id } = useParams();
  const { state } = useDemo();
  const order = state.orders.find((o) => o.id === id);
  const s = services.find((s) => s.id === order?.serviceId);
  const p = properties.find((p) => p.id === order?.propertyId);
  if (!order || !s || !p)
    return (
      <div className="container">
        <Empty
          title="This demo has been reset."
          description="This confirmation is no longer in this browser. Start another walkthrough whenever you’re ready."
          to="/marketplace"
          label="Find a service"
        />
      </div>
    );
  return (
    <div className="container confirmation">
      <div className="confirmation-icon">
        <Check size={34} />
      </div>
      <p className="eyebrow">A next step, made tangible</p>
      <h1>
        {order.kind === "inquiry"
          ? "Your demo inquiry is ready."
          : "Your demo project is moving."}
      </h1>
      <p className="lede">
        {s.name} is now part of {p.name}’s workspace.
      </p>
      <Badge tone="sage">No payment taken · No message sent</Badge>
      <div className="confirmation-card panel">
        <span className={`provider-avatar ${s.color}`}>{s.initials}</span>
        <div>
          <h3>{s.name}</h3>
          <p>
            {s.provider} · {p.name}
          </p>
        </div>
        <Badge>
          {order.kind === "inquiry" ? "Demo inquiry" : "Demo order"}
        </Badge>
      </div>
      <div className="button-row centered">
        <Link
          className="button primary"
          to={`/projects/${p.id}/requests/${order.id}`}
        >
          View demo request <Arrow />
        </Link>
        <Link className="button secondary" to={`/marketplace?property=${p.id}`}>
          Keep exploring
        </Link>
      </div>
      <div className="next-steps">
        {["Align on the scope", "Track the milestones", "Build the record"].map(
          (x, i) => (
            <div key={x}>
              <span>0{i + 1}</span>
              <h3>{x}</h3>
              <p>
                {
                  [
                    "The provider would review your brief and agree a scope.",
                    "Your team would coordinate tasks and delivery here.",
                    "Accepted work would become part of the property’s history.",
                  ][i]
                }
              </p>
            </div>
          ),
        )}
      </div>
    </div>
  );
}
export function Projects() {
  const { state } = useDemo();
  const ids = new Set([
    "cedar-grove",
    "alpine-commons",
    "fernwood",
    ...state.orders.map((o) => o.propertyId),
    ...state.workRequests.map((r) => r.propertyId),
  ]);
  return (
    <div className="container">
      <PageTitle
        eyebrow="RegenOps"
        title="Good intentions, taking shape."
        description="One place for your people, decisions and the work ahead."
      >
        <Link className="button secondary" to="/explore">
          <Plus size={17} />
          Explore a new project
        </Link>
      </PageTitle>
      <div className="workspace-stats">
        <div>
          <span>YOUR DEMO PROJECTS</span>
          <strong>{ids.size}</strong>
        </div>
        <div>
          <span>NEW DEMO REQUESTS</span>
          <strong>{state.orders.length}</strong>
        </div>
        <div>
          <span>PROPERTY RECORDS</span>
          <strong>
            {ids.size * 4}
            <small>sample entries</small>
          </strong>
        </div>
      </div>
      <SectionTitle title="Your project spaces" />
      <div className="projects-grid">
        {properties
          .filter((p) => ids.has(p.id))
          .map((p) => (
            <Link className="project-card" to={`/projects/${p.id}`} key={p.id}>
              <img src={imagePath(p.image)} alt="Representative landscape" />
              <div>
                <Badge tone="sage">{p.stage}</Badge>
                <h2>{p.name}</h2>
                <p>
                  <MapPin size={13} />
                  {p.location}
                </p>
                <div className="project-card-bottom">
                  <span>
                    <Users size={15} />4 demo collaborators
                  </span>
                  <span className="round-arrow">
                    <Arrow />
                  </span>
                </div>
              </div>
            </Link>
          ))}
      </div>
    </div>
  );
}
const seedTasks = [
  {
    id: "brief",
    title: "Agree the regenerative project brief",
    owner: "Jamie Linden",
    phase: "Discovery",
  },
  {
    id: "baseline",
    title: "Review the site baseline",
    owner: "Project team",
    phase: "Discovery",
  },
  {
    id: "water",
    title: "Scope the first priority intervention",
    owner: "Terra Water Studio",
    phase: "Planning",
  },
  {
    id: "materials",
    title: "Document material and supplier requirements",
    owner: "Forma Earth",
    phase: "Planning",
  },
  {
    id: "review",
    title: "Review the implementation proposal",
    owner: "Project team",
    phase: "Delivery",
  },
];
export function Workspace() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "Overview";
  const p = properties.find((x) => x.id === id);
  const { state, toggleTask } = useDemo();
  const [document, setDocument] = useState<string | null>(null);
  const [report, setReport] = useState(false);
  if (!p)
    return (
      <Empty
        title="Project not found"
        description="Choose one of your demo project spaces."
        to="/projects"
        label="View projects"
      />
    );
  const orders = state.orders.filter((o) => o.propertyId === p.id);
  const followups = state.workRequests.filter((r) => r.propertyId === p.id);
  const tasks = [
    ...seedTasks.map((t) => ({
      ...t,
      requestId: undefined as string | undefined,
    })),
    ...state.projectTasks.filter((t) => t.propertyId === p.id),
  ];
  const complete = tasks.filter((t) =>
    state.tasks.includes(`${p.id}:${t.id}`),
  ).length;
  const planned =
    orders
      .filter((o) => o.kind === "order")
      .reduce(
        (total, o) =>
          total + (services.find((s) => s.id === o.serviceId)?.price || 0),
        0,
      ) +
    followups.reduce((total, r) => total + (r.accepted?.quote.total || 0), 0);
  function downloadReport() {
    if (!p) return;
    const report = `LIGHTSPACE | ILLUSTRATIVE PROJECT REPORT\n\n${p.name}\n${p.location}\n\nThis is a fictional project. No data is independently verified.\n\nPrimary goal: ${p.focus}\nProject stage: ${p.stage}\nDemo tasks completed: ${complete} of ${tasks.length}\nDemo orders and inquiries: ${orders.length}\nSample service budget: ${money(planned)}\n\nRecord of care: 4 sample entries.\nNo actual payments, funds, escrow, legal title or environmental claims are established.\n`;
    const url = URL.createObjectURL(new Blob([report], { type: "text/plain" }));
    const a = window.document.createElement("a");
    a.href = url;
    a.download = `lightspace-${p.id}-demo-report.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }
  const taskList = (
    <div className="task-list">
      {tasks.map((t) => (
        <div
          className={`task-row ${state.tasks.includes(`${p.id}:${t.id}`) ? "done" : ""}`}
          key={t.id}
        >
          <input
            id={`task-${t.id}`}
            type="checkbox"
            checked={state.tasks.includes(`${p.id}:${t.id}`)}
            disabled={t.phase === "Demo work order"}
            onChange={() => toggleTask(`${p.id}:${t.id}`)}
          />
          <div>
            <label htmlFor={`task-${t.id}`}>
              <strong>{t.title}</strong>
            </label>
            <span>
              {t.owner} · {t.phase}
            </span>
            {t.requestId && (
              <Link
                className="task-source"
                to={
                  t.requestId.startsWith("followup:")
                    ? `/work-requests/${encodeURIComponent(t.requestId)}`
                    : `/projects/${p.id}/requests/${t.requestId}`
                }
              >
                {t.phase === "Demo work order"
                  ? "Open work item and review delivery"
                  : "View source demo request"}{" "}
                <Arrow />
              </Link>
            )}
          </div>
          <Badge tone="subtle">
            {state.tasks.includes(`${p.id}:${t.id}`) ? "Complete" : "To do"}
          </Badge>
        </div>
      ))}
    </div>
  );
  return (
    <div className="container workspace">
      <Link className="back-link" to="/projects">
        ← Your project spaces
      </Link>
      <div className="workspace-heading">
        <img src={imagePath(p.image)} alt="Representative property" />
        <div>
          <p className="eyebrow">RegenOps · Project workspace</p>
          <h1>{p.name}</h1>
          <p>
            <MapPin size={14} />
            {p.location}
            <span>·</span>
            <Badge tone="sage">{p.stage}</Badge>
          </p>
        </div>
        <button className="button secondary" onClick={() => setReport(true)}>
          <FileText size={16} />
          Preview progress report
        </button>
      </div>
      {followups.length > 0 && (
        <section className="followup-strip panel">
          <p className="eyebrow">Marketplace follow-up work</p>
          {followups.map((r) => (
            <Link key={r.id} to={`/work-requests/${encodeURIComponent(r.id)}`}>
              <div>
                <strong>
                  {r.accepted?.quote.provider ||
                    r.quote?.provider ||
                    "Choose your specialist"}
                </strong>
                <span>
                  {r.accepted
                    ? `${r.delivery?.reviewedAt ? "Demo delivery reviewed" : r.delivery ? "Sample delivery ready" : "Demo work order · unscheduled"} · ${money(r.accepted.quote.total)}`
                    : r.quote
                      ? `Quote revision ${r.quote.revision} · review needed`
                      : "Editable brief · no quote yet"}
                </span>
              </div>
              <Arrow />
            </Link>
          ))}
        </section>
      )}
      <div className="tabs" role="tablist" aria-label="Project sections">
        {["Overview", "Tasks", "Documents", "Budget", "Activity"].map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            className={tab === t ? "active" : ""}
            onClick={() => setParams({ tab: t })}
          >
            {t}
            {t === "Tasks" && <span>{tasks.length - complete}</span>}
          </button>
        ))}
      </div>
      {tab === "Overview" ? (
        <>
          <div className="workspace-stats">
            <div>
              <span>PROJECT PROGRESS</span>
              <strong>
                {Math.round((complete / tasks.length) * 100)}%
                <small>
                  {complete} of {tasks.length} tasks
                </small>
              </strong>
              <div className="progress-track">
                <i style={{ width: `${(complete / tasks.length) * 100}%` }} />
              </div>
            </div>
            <div>
              <span>DEMO REQUESTS</span>
              <strong>
                {orders.length}
                <small>orders & introductions</small>
              </strong>
            </div>
            <div>
              <span>RECORD OF CARE</span>
              <strong>
                4<small>illustrative entries</small>
              </strong>
            </div>
          </div>
          <div className="workspace-columns">
            <section>
              <SectionTitle title="The work ahead">
                <button
                  className="text-link"
                  onClick={() => setParams({ tab: "Tasks" })}
                >
                  All tasks <Arrow />
                </button>
              </SectionTitle>
              {taskList}
              <div className="section compact">
                <SectionTitle title="Services & introductions">
                  <Link
                    className="text-link"
                    to={`/marketplace?property=${p.id}&matched=1`}
                  >
                    Find expertise <Plus size={16} />
                  </Link>
                </SectionTitle>
                {orders.length ? (
                  <div className="order-list">
                    {orders.map((o) => {
                      const s = services.find((s) => s.id === o.serviceId);
                      return s ? (
                        <div className="workspace-order" key={o.id}>
                          <span className={`provider-avatar ${s.color}`}>
                            {s.initials}
                          </span>
                          <div>
                            <Link to={`/projects/${p.id}/requests/${o.id}`}>
                              {s.name}
                            </Link>
                            <p>
                              {s.provider} ·{" "}
                              {o.kind === "inquiry"
                                ? "Demo introduction"
                                : "Demo order"}
                            </p>
                          </div>
                          <Badge>
                            {o.tasksAddedAt
                              ? "Actions added"
                              : o.deliveredAt
                                ? "Sample ready"
                                : "Brief created"}
                          </Badge>
                          <Link
                            aria-label={`Open request for ${s.name}`}
                            className="icon-button"
                            to={`/projects/${p.id}/requests/${o.id}`}
                          >
                            <Arrow />
                          </Link>
                        </div>
                      ) : null;
                    })}
                  </div>
                ) : (
                  <div className="workspace-empty">
                    <Leaf size={24} />
                    <h3>Bring the right people into the project.</h3>
                    <p>
                      Start a demo order or introduction. It will appear here
                      with your brief.
                    </p>
                    <Link
                      className="button secondary"
                      to={`/marketplace?property=${p.id}&matched=1`}
                    >
                      Find your first specialist <Arrow />
                    </Link>
                  </div>
                )}
              </div>
            </section>
            <aside>
              <div className="panel team-panel">
                <p className="eyebrow">A shared purpose</p>
                <h3>Your project circle</h3>
                {[
                  ["JL", "Jamie Linden", "Land steward"],
                  ["TW", "Terra Water Studio", "Water systems"],
                  ["FE", "Forma Earth", "Design & materials"],
                  ["AR", "Amara Reed", "Restoration ecology"],
                ].map(([a, n, r]) => (
                  <div className="person-row" key={a}>
                    <span className="person-avatar sage">{a}</span>
                    <div>
                      <strong>{n}</strong>
                      <p>{r}</p>
                    </div>
                  </div>
                ))}
                <p className="fine-print">
                  Illustrative team. No providers are participating.
                </p>
              </div>
              <Link
                className="intelligence-prompt"
                to={`/intelligence?property=${p.id}`}
              >
                <Leaf />
                <h3>See the land in context.</h3>
                <p>
                  Explore sample land health indicators and the evidence behind
                  them.
                </p>
                <span>
                  Open Earth Intelligence <Arrow />
                </span>
              </Link>
            </aside>
          </div>
        </>
      ) : tab === "Tasks" ? (
        <section className="section compact">
          <SectionTitle title="One clear next step at a time" />
          <p className="muted">
            Check off tasks to update the demo project’s progress.
          </p>
          {taskList}
        </section>
      ) : tab === "Documents" ? (
        <section className="section compact">
          <SectionTitle title="A shared source of context" />
          <div className="document-grid">
            {followups
              .filter((r) => r.delivery)
              .map((r) => (
                <Link
                  className="document-card"
                  key={r.id}
                  to={`/work-requests/${encodeURIComponent(r.id)}`}
                >
                  <FileText />
                  <h3>{r.accepted!.quote.provider} sample delivery</h3>
                  <p>
                    {r.delivery?.reviewedAt
                      ? "Demo review complete"
                      : "Demo review needed"}
                  </p>
                  <span>
                    Open work item <Arrow />
                  </span>
                </Link>
              ))}
            {orders
              .filter((o) => o.deliveredAt)
              .map((o) => (
                <Link
                  className="document-card"
                  key={o.id}
                  to={`/projects/${p.id}/requests/${o.id}`}
                >
                  <FileText />
                  <h3>
                    {o.serviceId === "pipesxyz-property-passport"
                      ? "PipesXYZ sample passport"
                      : "BirdEye Farm sample delivery"}
                  </h3>
                  <p>Illustrative report · request {o.id.slice(0, 8)}</p>
                  <span>
                    Open delivery <Arrow />
                  </span>
                </Link>
              ))}
            {[
              "Project vision & brief",
              "Water resilience assessment",
              "Materials provenance register",
              "Permits & consent checklist",
            ].map((d, i) => (
              <button
                className="document-card"
                key={d}
                onClick={() => setDocument(d)}
              >
                <FileText size={30} strokeWidth={1.3} />
                <h3>{d}</h3>
                <p>Sample document · {i === 3 ? "Draft" : "For review"}</p>
                <span>
                  Open preview <Arrow />
                </span>
              </button>
            ))}
          </div>
          <SampleNote>
            These documents are illustrative templates. No confidential deck,
            legal document or permit is stored in the app.
          </SampleNote>
        </section>
      ) : tab === "Budget" ? (
        <section className="section compact">
          <SectionTitle title="A clearer view of the commitment" />
          <div className="workspace-stats">
            <div>
              <span>USD REFERENCE BUDGET</span>
              <strong>{money(planned)}</strong>
            </div>
            <div>
              <span>REAL TOKEN TRANSFERS</span>
              <strong>None</strong>
            </div>
            <div>
              <span>CUSTODY / ESCROW</span>
              <strong>Not connected</strong>
            </div>
          </div>
          {followups
            .filter((r) => r.accepted)
            .map((r) => (
              <div className="summary-row" key={r.id}>
                <div>
                  <strong>{r.accepted!.quote.provider}</strong>
                  <p>Accepted demo scope · unpaid · unscheduled</p>
                </div>
                <strong>{money(r.accepted!.quote.total)}</strong>
              </div>
            ))}
          {orders.filter((o) => o.kind === "order").length ? (
            <div className="budget-list">
              {orders
                .filter((o) => o.kind === "order")
                .map((o) => {
                  const s = services.find((s) => s.id === o.serviceId);
                  return s ? (
                    <div className="summary-row" key={o.id}>
                      <div>
                        <strong>{s.name}</strong>
                        <p>{s.provider} · Simulated, unpaid</p>
                      </div>
                      <strong>{money(s.price)}</strong>
                    </div>
                  ) : null;
                })}
            </div>
          ) : (
            <div className="workspace-empty">
              <h3>Your demo budget starts with a service.</h3>
              <p>Place a demo order to see its illustrative cost here.</p>
              <Link
                className="button secondary"
                to={`/marketplace?property=${p.id}`}
              >
                Browse services <Arrow />
              </Link>
            </div>
          )}
          <SampleNote>
            The 6% marketplace take rate in the concept deck is a proposed
            business model, not a charge in this demo. There are no real funds
            or escrow.
          </SampleNote>
        </section>
      ) : (
        <section className="section compact">
          <SectionTitle title="The story of the work" />
          <div className="activity-list">
            {orders
              .filter((o) => o.deliveredAt)
              .map((o) => (
                <div key={`delivery-${o.id}`}>
                  <span className="activity-icon">
                    <FileText size={16} />
                  </span>
                  <div>
                    <strong>
                      {o.serviceId === "pipesxyz-property-passport"
                        ? "PipesXYZ sample added"
                        : "BirdEye Farm sample added"}
                      {o.tasksAddedAt
                        ? " and three project actions created"
                        : ""}
                    </strong>
                    <p>Browser simulation · no analysis performed</p>
                    <Link
                      className="text-link"
                      to={`/projects/${p.id}/requests/${o.id}`}
                    >
                      Review delivery <Arrow />
                    </Link>
                  </div>
                </div>
              ))}
            {orders.map((o) => (
              <div key={o.id}>
                <span className="activity-icon">
                  <Plus size={16} />
                </span>
                <div>
                  <strong>
                    {o.kind === "order"
                      ? "Demo order added"
                      : "Demo introduction drafted"}
                  </strong>
                  <p>{services.find((s) => s.id === o.serviceId)?.name}</p>
                  <small>This browser session · Nothing sent</small>
                </div>
              </div>
            ))}
            {[
              [
                "Project brief created",
                "Jamie outlined the goals and first discovery questions.",
              ],
              [
                "Project circle assembled",
                "Four fictional collaborators added to the sample workspace.",
              ],
              [
                "Property record opened",
                "A place to connect decisions and supporting evidence.",
              ],
            ].map(([t, d]) => (
              <div key={t}>
                <span className="activity-icon">
                  <Leaf size={16} />
                </span>
                <div>
                  <strong>{t}</strong>
                  <p>{d}</p>
                  <small>Seeded demo activity</small>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      {document && (
        <Modal
          title={document.includes("\n") ? "Project brief" : document}
          onClose={() => setDocument(null)}
        >
          <Badge>Sample project document</Badge>
          <p className="modal-lede">{p.name} · Project members</p>
          {document.includes("\n") ? (
            <p className="preserve-lines">{document}</p>
          ) : (
            <>
              <h3>Purpose</h3>
              <p>
                Keep the project’s decisions, responsibilities and evidence in
                one shared place.
              </p>
              <h3>Sample scope</h3>
              <ul className="plain-list">
                {p.goals.map((g) => (
                  <li key={g}>{g}</li>
                ))}
              </ul>
              <h3>Review status</h3>
              <p>
                Draft example. No legal, technical or environmental approval has
                occurred.
              </p>
            </>
          )}
        </Modal>
      )}
      {report && (
        <Modal title="Project progress report" onClose={() => setReport(false)}>
          <Badge>Investor view · Illustrative report</Badge>
          <h3 className="sample-report-title">{p.name}</h3>
          <dl className="definition-list">
            <div>
              <dt>Primary focus</dt>
              <dd>{p.focus}</dd>
            </div>
            <div>
              <dt>Project stage</dt>
              <dd>{p.stage}</dd>
            </div>
            <div>
              <dt>Tasks complete</dt>
              <dd>
                {complete} of {tasks.length}
              </dd>
            </div>
            <div>
              <dt>Demo requests</dt>
              <dd>{orders.length}</dd>
            </div>
            <div>
              <dt>Sample service budget</dt>
              <dd>{money(planned)}</dd>
            </div>
          </dl>
          <SampleNote>
            No investment performance, legal status or environmental outcome is
            verified by this report.
          </SampleNote>
          <button className="button primary" onClick={downloadReport}>
            <Download size={16} />
            Download sample report
          </button>
        </Modal>
      )}
    </div>
  );
}
const defaultListing: Listing = {
  company: "Root & Rain Studio",
  name: "Regenerative landscape discovery",
  category: "Strategy",
  price: "1200",
  region: "North America · Remote",
  description:
    "A practical discovery sprint to understand your landscape, align your team and set clear priorities for the next phase of regeneration.",
};
export function Provider() {
  const { state, setState } = useDemo();
  const [step, setStep] = useState(1);
  const [listing, setListing] = useState<Listing>(
    state.listing || defaultListing,
  );
  const navigate = useNavigate();
  const change = (k: keyof Listing, v: string) =>
    setListing((l) => ({ ...l, [k]: v }));
  return (
    <div className="container provider-onboarding">
      <Link className="back-link" to="/marketplace">
        ← Marketplace
      </Link>
      <PageTitle
        eyebrow="Grow your work with LightSpace"
        title="Your expertise belongs here."
        description="Turn what you do best into a clear offering for the right projects."
      />
      <div className="onboarding-grid">
        <aside className="onboarding-aside">
          {[
            "Introduce your practice",
            "Shape your offering",
            "Preview & submit",
          ].map((s, i) => (
            <div
              className={
                step === i + 1 ? "active" : step > i + 1 ? "complete" : ""
              }
              key={s}
            >
              <span>{step > i + 1 ? <Check size={16} /> : i + 1}</span>
              <div>
                <strong>{s}</strong>
                <p>
                  {
                    [
                      "Who you are and where you work.",
                      "A clear scope, price and deliverables.",
                      "See it as a project owner would.",
                    ][i]
                  }
                </p>
              </div>
            </div>
          ))}
          <div className="onboarding-note">
            <Leaf />
            <p>Thoughtful curation starts with a clear picture of your work.</p>
            <small>
              This is a demo application. No business or credentials are
              submitted.
            </small>
          </div>
        </aside>
        <section className="panel form-panel">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (step === 1) setStep(2);
              else {
                setState((s) => ({ ...s, listing }));
                navigate("/provider/preview");
              }
            }}
          >
            <Badge>Step {step} of 3</Badge>
            <h2>
              {step === 1
                ? "Let’s meet your practice."
                : "Make the value clear."}
            </h2>
            {step === 1 ? (
              <>
                <label>
                  Practice or company name
                  <input
                    required
                    maxLength={100}
                    value={listing.company}
                    onChange={(e) => change("company", e.target.value)}
                  />
                </label>
                <label>
                  Primary expertise
                  <select
                    value={listing.category}
                    onChange={(e) => change("category", e.target.value)}
                  >
                    {[
                      "Strategy",
                      "Water",
                      "Energy",
                      "Land intelligence",
                      "Biodiversity",
                      "Built environment",
                    ].map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Where do you work?
                  <input
                    required
                    maxLength={150}
                    value={listing.region}
                    onChange={(e) => change("region", e.target.value)}
                  />
                  <small>
                    A region and whether you work remotely or on-site.
                  </small>
                </label>
                <SampleNote>
                  Use a fictional practice for the walkthrough. No contact
                  details are needed.
                </SampleNote>
              </>
            ) : (
              <>
                <label>
                  Service title
                  <input
                    required
                    minLength={5}
                    maxLength={100}
                    value={listing.name}
                    onChange={(e) => change("name", e.target.value)}
                  />
                </label>
                <label>
                  What does the project owner receive?
                  <textarea
                    required
                    minLength={25}
                    maxLength={1000}
                    rows={5}
                    value={listing.description}
                    onChange={(e) => change("description", e.target.value)}
                  />
                </label>
                <label>
                  Illustrative starting price (USD)
                  <input
                    type="number"
                    required
                    min={1}
                    max={1000000}
                    value={listing.price}
                    onChange={(e) => change("price", e.target.value)}
                  />
                  <small>
                    For the demonstration only. No pricing commitment.
                  </small>
                </label>
              </>
            )}
            <div className="button-row">
              {step === 2 && (
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => setStep(1)}
                >
                  Back
                </button>
              )}
              <button className="button primary" type="submit">
                {step === 1 ? "Shape your offering" : "Preview your listing"}
                <Arrow />
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
export function ProviderPreview() {
  const { state, setState } = useDemo();
  const [agreed, setAgreed] = useState(false);
  const navigate = useNavigate();
  const l = state.listing;
  if (!l)
    return (
      <div className="container">
        <Empty
          title="Start with your practice."
          description="Create a sample offering before previewing your listing."
          label="Create demo listing"
          to="/provider"
        />
      </div>
    );
  return (
    <div className="container narrow">
      <Link className="back-link" to="/provider">
        ← Edit your offering
      </Link>
      <PageTitle
        eyebrow="Step 3 of 3 · Listing preview"
        title="See your work through their eyes."
      />
      <article className="panel listing-preview">
        <div className="preview-art">
          <Leaf size={60} strokeWidth={1} />
          <span>{l.category}</span>
        </div>
        <Badge>Private preview</Badge>
        <p className="eyebrow">{l.company}</p>
        <h2>{l.name}</h2>
        <p>{l.description}</p>
        <p>
          <MapPin size={15} /> {l.region}
        </p>
        <div className="big-price">
          {money(Number(l.price))}
          <small>Illustrative starting price</small>
        </div>
      </article>
      <form
        className="submit-listing"
        onSubmit={(e) => {
          e.preventDefault();
          setState((s) => ({ ...s, listingSubmitted: true }));
          navigate("/provider/dashboard");
        }}
      >
        <label className="checkbox-label">
          <input
            type="checkbox"
            required
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
          />
          <span>
            I understand this submits a local demo listing for a simulated
            review. It will not be published or sent.
          </span>
        </label>
        <button className="button primary" type="submit">
          Submit demo listing <Arrow />
        </button>
      </form>
    </div>
  );
}
export function ProviderDashboard() {
  const { state } = useDemo();
  return (
    <div className="container">
      <PageTitle
        eyebrow="Provider studio"
        title={
          state.listingSubmitted
            ? "Your next chapter is taking shape."
            : "Bring your expertise to the ecosystem."
        }
        description="A home for your offerings, qualified inquiries and project work."
      />
      {state.listingSubmitted && state.listing ? (
        <>
          <div className="provider-success">
            <CheckCircle2 size={30} />
            <div>
              <h3>Demo listing submitted for review</h3>
              <p>
                Saved in this browser. No listing is published and no team is
                notified.
              </p>
            </div>
            <Badge>Pending demo review</Badge>
          </div>
          <div className="workspace-stats">
            <div>
              <span>YOUR LISTINGS</span>
              <strong>1</strong>
            </div>
            <div>
              <span>QUALIFIED INQUIRIES</span>
              <strong>0</strong>
            </div>
            <div>
              <span>ACTUAL REVENUE</span>
              <strong>$0</strong>
            </div>
          </div>
          <section className="panel provider-listing">
            <div>
              <p className="eyebrow">{state.listing.company}</p>
              <h2>{state.listing.name}</h2>
              <p>{state.listing.description}</p>
              <Badge>{state.listing.category}</Badge>
            </div>
            <div>
              <strong>{money(Number(state.listing.price))}</strong>
              <Link className="button secondary" to="/provider">
                Edit demo listing <Arrow />
              </Link>
              <Link className="text-link" to="/provider/preview">
                View preview
              </Link>
            </div>
          </section>
          <section className="section">
            <SectionTitle title="How curation would work" />
            <div className="next-steps">
              {[
                [
                  "Scope review",
                  "Confirm a clear service and useful deliverables.",
                ],
                [
                  "Credential review",
                  "Check experience, references and relevant qualifications.",
                ],
                [
                  "Marketplace placement",
                  "Publish only after approval and provider agreement.",
                ],
              ].map(([t, d], i) => (
                <div key={t}>
                  <span>0{i + 1}</span>
                  <h3>{t}</h3>
                  <p>{d}</p>
                </div>
              ))}
            </div>
          </section>
        </>
      ) : (
        <Empty
          title="Your first offering starts here."
          description="Create a sample service and walk through the provider experience."
          to="/provider"
          label="Create demo listing"
        />
      )}
    </div>
  );
}
