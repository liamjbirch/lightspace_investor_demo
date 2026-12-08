import { useState } from "react";
import { CompanyOfferGrid } from "./company-marketplace";
import { docuscoutHosted } from "./docuscout-api";
import { Link, useSearchParams } from "react-router-dom";
import {
  Leaf,
  Check,
  MapPin,
  Layers,
  Droplets,
  Sun,
  Trees,
  Info,
  CalendarDays,
  Users,
  KeyRound,
  ShieldCheck,
} from "lucide-react";
import { properties, imagePath } from "./data";
import { geoNeeds } from "./geospatial";
import {
  PageTitle,
  SectionTitle,
  Arrow,
  Badge,
  SampleNote,
  Modal,
  Flower,
} from "./components";
import { useDemo } from "./state";
export function Tour() {
  const { state } = useDemo();
  const [params, setParams] = useSearchParams();
  const p = properties.find(item => item.id === (params.get("property") || state.activePropertyId)) || properties[0];
  const stages = [
    { n: "01", title: "Choose a place", text: "Find a property in World. Use BirdEye imagery and PipesXYZ source checks to see what is known and what needs attention.", path: "/", label: "Explore World" },
    { n: "02", title: "Choose useful work", text: "Compare a defined offer, its required inputs and a real software-generated sample. Use the evidence to shape a clear brief.", path: `/marketplace?property=${p.id}`, label: "See the five offers" },
    { n: "03", title: "Keep the delivery record", text: "Follow a revised quote through acceptance and delivery review. Keep the agreed version attached to the project.", path: `/services/docuscout-project-record/sample?property=${p.id}`, label: "Follow a project record" },
  ];
  return <div className="container investor-tour">
    <div className="investor-intro">
      <div><p className="eyebrow">The LightSpace investor experience</p><h1>From land evidence<br/><em>to agreed work.</em></h1><p className="lede">Property teams need a clear path from “what should we do here?” to the right service, an agreed scope and a record of delivery.</p><div className="button-row"><Link className="button primary" to="/">Start with the world<Arrow/></Link><Link className="button secondary" to={`/marketplace?property=${p.id}`}>Explore five company offers<Arrow/></Link></div><p className="fine-print">Interactive concept · About 5 minutes · Fictional projects and labeled samples</p></div>
      <aside className="investor-thesis"><Flower/><p className="eyebrow">The buyer problem</p><h2>Evidence is scattered.<br/>Work needs a shared record.</h2><p>Land imagery, property files, provider quotes and delivery documents often live in separate places.</p><p>LightSpace brings discovery and scoped services around the property, with a record the next person can use.</p><span>World → Evidence → Scope → Delivery</span></aside>
    </div>
    <div className="tour-property"><div><p className="eyebrow">Keep a place in view</p><label htmlFor="tour-property">Your walkthrough property</label></div><select id="tour-property" value={p.id} onChange={event => setParams({property: event.target.value})}>{properties.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select><Link className="text-link" to={`/properties/${p.id}`}>Open property<Arrow/></Link></div>
    <section aria-label="Investor walkthrough"><div className="tour-journeys">{stages.map(stage => <article className="tour-card" key={stage.n}><p className="eyebrow">{stage.n} / Click through</p><h2>{stage.title}</h2><p>{stage.text}</p><Link className="button secondary full" to={stage.path}>{stage.label}<Arrow/></Link></article>)}</div></section>
    <section className="investor-offers"><div className="section-heading"><div><p className="eyebrow">Five real companies / five defined offers</p><h2>See what each company brings.</h2><p>Start with the land and project tools. Explore Bidgrove and Canopy as support for the vendors serving this market.</p></div></div><CompanyOfferGrid propertyId={p.id}/><p className="fine-print">Real company identities. Fictional sample inputs. Listing previews do not confirm a commercial partnership, price commitment or provider availability.</p></section>
    <section className="investor-business"><div><p className="eyebrow">Proposed business model</p><h2>Earn when useful work<br/><em>moves forward.</em></h2><p>The proposed revenue path is a marketplace fee on paid services, with a possible subscription for ongoing project coordination. Fee levels, billing terms and provider agreements remain to be decided.</p><p>Connected evidence and delivery history could make repeat work easier to scope and manage. That is the proposed advantage to validate with paying customers.</p></div><div className="business-proof"><h3>What would prove the model?</h3><ol><li>A buyer selects a useful service and supplies a complete brief.</li><li>A provider agrees the scope, price and delivery terms.</li><li>The buyer receives useful work and returns for the next step.</li></ol><p className="fine-print">This demo shows the experience. It does not establish sales, conversion, market size or revenue.</p></div></section>
    <section className="investor-status" aria-label="Product readiness"><article className="panel"><p className="eyebrow">Working in this demo</p><h3>Discovery and evidence</h3><p>World navigation, property context, five offer previews and original provider samples. {docuscoutHosted ? "The connected demo also saves quote versions, accepted scope and delivery review in your visitor workspace." : "This portable walkthrough keeps your demo activity in this browser."}</p></article><article className="panel"><p className="eyebrow">Proposed commercial layer</p><h3>Real provider delivery</h3><p>Customer intake, provider commitments, service terms and a repeatable paid workflow still need validation. Fictional specialists are shown separately.</p><Link className="text-link" to={`/marketplace?property=${p.id}&collection=specialists`}>View illustrative specialists<Arrow/></Link></article><article className="panel"><p className="eyebrow">Confirmed unbuilt</p><h3>Native payments</h3><p>Token payment, refunds and seller settlement are not built. The payment screens are illustrative. Live LightSpace ordering remains closed.</p><Link className="text-link" to="/payments">Inspect the payment concept<Arrow/></Link></article></section>
    <div className="company-return"><Link className="button primary" to="/">Start the property journey<Arrow/></Link><Link className="text-link" to={`/marketplace?property=${p.id}`}>Explore all five offers<Arrow/></Link></div>
  </div>;
}

const layers = [
  {
    id: "vegetation",
    title: "Vegetation",
    icon: Trees,
    unit: "cover",
    value: "62%",
    delta: "+8 pts",
    description:
      "Synthetic vegetation cover across six example observations. This illustrates how a restoration trend could be shown once source data and review are connected.",
    values: [32, 41, 38, 52, 56, 62],
    labels: ["Jan", "Mar", "May", "Jul", "Sep", "Nov"],
    color: "#627d61",
  },
  {
    id: "water",
    title: "Water",
    icon: Droplets,
    unit: "retention index",
    value: "71",
    delta: "+13 pts",
    description:
      "A synthetic water retention index for demonstration. It is not a measured water balance, engineering assessment or claim of water savings.",
    values: [58, 55, 62, 60, 67, 71],
    labels: ["Jan", "Mar", "May", "Jul", "Sep", "Nov"],
    color: "#5e8c9c",
  },
  {
    id: "energy",
    title: "Energy",
    icon: Sun,
    unit: "renewable share",
    value: "48%",
    delta: "+18 pts",
    description:
      "A synthetic renewable energy share used to illustrate portfolio monitoring. No meter, utility or sensor feed is connected.",
    values: [30, 31, 35, 39, 44, 48],
    labels: ["Jan", "Mar", "May", "Jul", "Sep", "Nov"],
    color: "#b09350",
  },
];
export function Intelligence() {
  const [params, setParams] = useSearchParams();
  const { state } = useDemo();
  const p =
    properties.find(
      (p) => p.id === (params.get("property") || state.activePropertyId),
    ) || properties[0];
  const layer = layers.some((l) => l.id === params.get("layer"))
    ? params.get("layer")!
    : "vegetation";
  const need = geoNeeds.find((n) => n.layer === layer) || geoNeeds[0];
  function setLayer(id: string) {
    setParams({ property: p.id, layer: id });
  }
  const [source, setSource] = useState(false);
  const l = layers.find((l) => l.id === layer)!;
  const points = l.values
    .map((v, i) => `${40 + i * 80},${180 - v * 1.8}`)
    .join(" ");
  return (
    <div className="container intelligence">
      <Link className="back-link" to="/">
        ← Back to the world
      </Link>
      <PageTitle
        eyebrow="Earth Intelligence / property layers"
        title="See the land. Understand the change."
        description="A shared view of land health, connected to the decisions behind it."
      >
        <label className="filter-select">
          <MapPin size={16} />
          <select
            aria-label="Intelligence property"
            value={p.id}
            onChange={(e) => setParams({ property: e.target.value, layer })}
          >
            {properties.map((p) => (
              <option value={p.id} key={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      </PageTitle>
      <div className="intelligence-banner">
        <Info size={17} />
        <span>
          Synthetic indicators for demonstration. No satellite, sensor or
          verified environmental data is connected.
        </span>
        <button className="text-link" onClick={() => setSource(true)}>
          View source notes <Arrow up />
        </button>
      </div>
      <div className="intelligence-grid">
        <div className={`land-visual ${layer}`}>
          <img
            src={imagePath(p.image)}
            alt="Representative landscape with a schematic analysis overlay"
          />
          <svg viewBox="0 0 600 440" aria-hidden="true">
            <path
              d="M102 132L290 74 482 125 537 298 352 369 147 302Z"
              fill={l.color}
              fillOpacity=".2"
              stroke="#fffbdc"
              strokeWidth="2"
              strokeDasharray="7 5"
            />
            <path
              d="M102 132L352 369M290 74L147 302M482 125L147 302M537 298L290 74"
              fill="none"
              stroke="#fffbdc"
              strokeOpacity=".35"
            />
            <circle
              cx="290"
              cy="210"
              r="55"
              fill="none"
              stroke="#fffbdc"
              strokeWidth="1"
            />
            <circle cx="290" cy="210" r="6" fill="#fffbdc" />
          </svg>
          <div className="land-top">
            <Badge>
              <Layers size={13} />
              Schematic layer
            </Badge>
            <span>{p.acres} acres · Example boundary</span>
          </div>
          <div className="land-caption">
            <p className="eyebrow">{p.location}</p>
            <h2>{p.name}</h2>
            <p>Illustrative overlay · Not parcel boundaries</p>
          </div>
        </div>
        <div className="panel indicator-panel">
          <div className="layer-switch">
            {layers.map((x) => (
              <button
                key={x.id}
                className={layer === x.id ? "active" : ""}
                onClick={() => setLayer(x.id)}
                aria-pressed={layer === x.id}
              >
                <x.icon size={17} />
                {x.title}
              </button>
            ))}
          </div>
          <p className="eyebrow">Example {l.unit}</p>
          <div className="indicator-value">
            {l.value}
            <Badge tone="sage">{l.delta} sample trend</Badge>
          </div>
          <svg
            className="trend-chart"
            viewBox="0 0 480 230"
            role="img"
            aria-label={`Synthetic ${l.title.toLowerCase()} trend: ${l.values.join(", ")}`}
          >
            <defs>
              <linearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={l.color} stopOpacity=".2" />
                <stop offset="100%" stopColor={l.color} stopOpacity="0" />
              </linearGradient>
            </defs>
            {[40, 90, 140, 190].map((y) => (
              <line key={y} x1="30" y1={y} x2="455" y2={y} stroke="#e5e5da" />
            ))}
            <polygon
              points={`40,190 ${points} 440,190`}
              fill="url(#chart-fill)"
            />
            <polyline
              points={points}
              fill="none"
              stroke={l.color}
              strokeWidth="3"
            />
            {l.values.map((v, i) => (
              <circle
                key={i}
                cx={40 + i * 80}
                cy={180 - v * 1.8}
                r="4"
                fill={l.color}
              />
            ))}
            {l.labels.map((m, i) => (
              <text
                key={m}
                x={40 + i * 80}
                y="218"
                textAnchor="middle"
                fontSize="12"
                fill="#77786f"
              >
                {m}
              </text>
            ))}
          </svg>
          <p className="small muted">{l.description}</p>
          <button className="text-link" onClick={() => setSource(true)}>
            Inspect data provenance <Arrow />
          </button>
        </div>
      </div>
      <section className="geo-next panel">
        <div>
          <p className="eyebrow">Next step / {need.provider}</p>
          <h2>{need.question}</h2>
          <p>{need.description}</p>
          <p className="fine-print">
            Illustrative service. Actual scope, usable data and provider
            availability must be confirmed.
          </p>
        </div>
        <Link
          className="button primary"
          to={`/services/${need.serviceId}?property=${p.id}`}
        >
          Explore {need.provider} <Arrow />
        </Link>
      </section>
      <section className="section">
        <SectionTitle
          eyebrow="From observation to action"
          title="Make the next decision clearer"
        />
        <div className="intelligence-actions">
          <Link to={`/properties/${p.id}?tab=record`}>
            <ShieldCheck size={25} />
            <h3>Inspect the property record</h3>
            <p>Follow source documents and their review status.</p>
            <span>
              Open record of care <Arrow />
            </span>
          </Link>
          <Link to={`/marketplace?property=${p.id}&matched=1`}>
            <Users size={25} />
            <h3>Find the right expertise</h3>
            <p>Connect the property’s goals with practical help.</p>
            <span>
              Explore suggested services <Arrow />
            </span>
          </Link>
          <Link to={`/projects/${p.id}`}>
            <Leaf size={25} />
            <h3>Turn insight into progress</h3>
            <p>Track the work and preview a project report.</p>
            <span>
              Open the workspace <Arrow />
            </span>
          </Link>
        </div>
      </section>
      {source && (
        <Modal
          title="Know what sits behind the number."
          onClose={() => setSource(false)}
        >
          <Badge>Source transparency</Badge>
          <dl className="definition-list">
            <div>
              <dt>Dataset</dt>
              <dd>LightSpace demo fixture</dd>
            </div>
            <div>
              <dt>Observations</dt>
              <dd>Six manually authored sample values</dd>
            </div>
            <div>
              <dt>Property geometry</dt>
              <dd>Schematic polygon, not a cadastral boundary</dd>
            </div>
            <div>
              <dt>Imagery</dt>
              <dd>Representative landscape, not satellite imagery</dd>
            </div>
            <div>
              <dt>Review status</dt>
              <dd>Unverified example</dd>
            </div>
          </dl>
          <p>
            A production record would need source attribution, observation
            dates, methodology, uncertainty, access controls and independent
            review where required.
          </p>
        </Modal>
      )}
    </div>
  );
}
export function Community() {
  const { state, setState, setToast } = useDemo();
  const [post, setPost] = useState<string | null>(null);
  function join(id: string) {
    setState((s) => ({
      ...s,
      joined: s.joined.includes(id)
        ? s.joined.filter((x) => x !== id)
        : [...s.joined, id],
    }));
    setToast(
      state.joined.includes(id)
        ? "Removed from your demo circles"
        : "Added to your demo circles. No request sent.",
    );
  }
  return (
    <div className="container community">
      <PageTitle
        eyebrow="A social home for stewardship"
        title="Care grows in good company."
        description="Field notes, shared questions and the people moving the work forward."
      />
      <div className="community-grid">
        <section>
          <SectionTitle title="From the field" />
          <article className="journal-feature">
            <img
              src={imagePath("forest.jpg")}
              alt="Sunlight through a representative woodland"
            />
            <div>
              <Badge>Sample field note</Badge>
              <p className="eyebrow">Jamie Linden · Cedar Grove</p>
              <h2>Start by listening to the place.</h2>
              <p>
                Before choosing the first intervention, our demo team is making
                room for field observations, local knowledge and better
                questions.
              </p>
              <button
                className="text-link"
                onClick={() => setPost("Start by listening to the place.")}
              >
                Read the field note <Arrow />
              </button>
            </div>
          </article>
          {[
            [
              "TW",
              "Terra Water Studio",
              "A water plan begins upstream.",
              "Which water flows do you understand today, and which still need a site visit? A shared baseline makes the next decision easier.",
            ],
            [
              "WE",
              "WildRoot Ecology",
              "Small corridors. A larger living landscape.",
              "Restoration begins with a simple map of what is already thriving. Protect that first, then build the connections.",
            ],
          ].map(([a, n, t, d]) => (
            <article className="journal-note" key={a}>
              <div className="person-row">
                <span className="person-avatar sage">{a}</span>
                <div>
                  <strong>{n}</strong>
                  <p>Sample community update</p>
                </div>
              </div>
              <h3>{t}</h3>
              <p>{d}</p>
              <button className="text-link" onClick={() => setPost(t)}>
                Open discussion <Arrow />
              </button>
            </article>
          ))}
        </section>
        <aside>
          <div className="panel circles-panel">
            <p className="eyebrow">Find your circle</p>
            <h3>Shared questions. New connections.</h3>
            {[
              ["water", "Water-wise places", "Water resilience & restoration"],
              ["materials", "Building with care", "Healthy materials & design"],
              ["land", "Living landscapes", "Biodiversity & stewardship"],
            ].map(([id, t, d]) => (
              <div className="circle-row" key={id}>
                <div>
                  <strong>{t}</strong>
                  <p>{d}</p>
                </div>
                <button
                  className={state.joined.includes(id) ? "joined" : ""}
                  onClick={() => join(id)}
                >
                  {state.joined.includes(id) ? (
                    <>
                      <Check size={14} />
                      Joined
                    </>
                  ) : (
                    "Join demo"
                  )}
                </button>
              </div>
            ))}
            <p className="fine-print">
              Fictional circles. Joining updates this browser only.
            </p>
          </div>
          <div className="event-card">
            <CalendarDays size={27} />
            <p className="eyebrow">Example gathering</p>
            <h3>From land vision to first project</h3>
            <p>A conversation for stewards and practitioners.</p>
            <span>Online roundtable · Date to be set</span>
            <button
              className="button secondary full"
              onClick={() => {
                setState((s) => ({
                  ...s,
                  joined: s.joined.includes("event")
                    ? s.joined.filter((x) => x !== "event")
                    : [...s.joined, "event"],
                }));
                setToast(
                  "Demo interest updated. No registration or message sent.",
                );
              }}
            >
              {state.joined.includes("event")
                ? "Interest saved ✓"
                : "Save demo interest"}
            </button>
          </div>
        </aside>
      </div>
      {post && (
        <Modal title={post} onClose={() => setPost(null)}>
          <Badge>Fictional community content</Badge>
          <p className="modal-lede">
            A useful project begins with shared understanding.
          </p>
          <p>
            This sample field note illustrates how land stewards and
            practitioners could share observations, document decisions and learn
            from each other.
          </p>
          <h3>Questions for the project circle</h3>
          <ul className="plain-list">
            <li>
              What do we already know from the people who care for this place?
            </li>
            <li>Which assumptions need field evidence?</li>
            <li>What is the smallest useful next step?</li>
          </ul>
          <Link
            className="button primary"
            to="/projects/cedar-grove"
            onClick={() => setPost(null)}
          >
            See the related project <Arrow />
          </Link>
        </Modal>
      )}
    </div>
  );
}
export function Membership() {
  const { state, setState, setToast } = useDemo();
  const [key, setKey] = useState(false);
  const tiers = [
    {
      name: "Steward",
      price: "180",
      text: "For the people caring for a place.",
      features: [
        "Property profile & project space",
        "Discover expertise and community",
        "Keep a record of your work",
      ],
    },
    {
      name: "Professional",
      price: "1,200",
      text: "For practitioners growing their work.",
      features: [
        "Everything in Steward",
        "Service listings & project inquiries",
        "Manage proposals and delivery",
      ],
    },
    {
      name: "Enterprise",
      price: "9,600",
      text: "For teams coordinating a portfolio.",
      features: [
        "Everything in Professional",
        "Portfolio views & project reporting",
        "Team coordination across properties",
      ],
    },
  ];
  return (
    <div className="container membership">
      <PageTitle
        eyebrow="Find your place in LightSpace"
        title="A membership built around your work."
        description="Explore the proposed tiers. Demo selections update this browser only."
      />
      <div className="membership-grid">
        {tiers.map((t) => (
          <article
            className={`panel membership-card ${state.membership === t.name ? "selected" : ""}`}
            key={t.name}
          >
            <div className="membership-top">
              <h2>{t.name}</h2>
              {state.membership === t.name && (
                <Badge tone="sage">Demo selection</Badge>
              )}
            </div>
            <p>{t.text}</p>
            <div className="membership-price">
              ${t.price}
              <small>/ year</small>
            </div>
            <ul>
              {t.features.map((f) => (
                <li key={f}>
                  <Check size={16} />
                  {f}
                </li>
              ))}
            </ul>
            <button
              className={`button full ${state.membership === t.name ? "secondary" : "primary"}`}
              onClick={() => {
                setState((s) => ({ ...s, membership: t.name }));
                setToast(
                  `${t.name} selected for the demo. No subscription or charge.`,
                );
              }}
            >
              {state.membership === t.name
                ? "Selected for demo"
                : `Try ${t.name} in demo`}
            </button>
          </article>
        ))}
      </div>
      <SampleNote>
        Proposed membership pricing from the concept materials, shown for
        illustration. No account, contract, trial or subscription is created.
      </SampleNote>
      <div className="membership-key">
        <KeyRound size={36} strokeWidth={1.2} />
        <div>
          <p className="eyebrow">A future layer of belonging</p>
          <h2>Membership with a sense of place.</h2>
          <p>
            Explore how a community access credential could bring permissions
            and stewardship activity together.
          </p>
        </div>
        <button className="button secondary" onClick={() => setKey(true)}>
          Preview an access key <Arrow />
        </button>
      </div>
      {key && (
        <Modal title="Your community access key" onClose={() => setKey(false)}>
          <div className="access-key">
            <Flower />
            <p className="eyebrow">LightSpace · Concept credential</p>
            <h2>{state.membership}</h2>
            <span>DEMO MEMBER · JL</span>
          </div>
          <p>
            This example represents access to project spaces and community
            circles. No wallet, token, smart contract, reward or financial right
            is created.
          </p>
          <Badge>Future capability · Visual concept only</Badge>
        </Modal>
      )}
    </div>
  );
}
