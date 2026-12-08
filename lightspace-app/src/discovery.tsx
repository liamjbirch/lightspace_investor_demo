import { PassportOffering, PASSPORT_ID } from "./passport";
import { isPreviewService, VendorOffer } from "./vendor-offers";
import { CompanyOfferGrid, CompanyReturn } from "./company-marketplace";
import { companyOffers, companyOfferIds, showsIllustrativeSpecialists } from "./company-offers";
import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  Search,
  MapPin,
  SlidersHorizontal,
  Map,
  LayoutGrid,
  Leaf,
  Droplets,
  Sun,
  Check,
  FileText,
  Users,
  ShieldCheck,
  Clock,
  Globe,
  Sprout,
} from "lucide-react";
import { properties, services, imagePath, money } from "./data";
import type { Property } from "./data";
import {
  Arrow,
  Badge,
  SectionTitle,
  PageTitle,
  PropertyCard,
  ServiceCard,
  SaveButton,
  ServiceArt,
  Empty,
  Modal,
  SampleNote,
} from "./components";
import { useDemo } from "./state";
import { WorldDiscovery } from "./world";
export function Home() {
  const { state } = useDemo();
  const activeProperty =
    properties.find((p) => p.id === state.activePropertyId) || properties[0];
  return (
    <div className="home">
      <WorldDiscovery />
      <div className="pathway-strip">
        <Link to="/explore">
          <div className="pathway-icon">
            <Globe />
          </div>
          <div>
            <h3>Find your place</h3>
            <p>Land and projects with purpose</p>
          </div>
          <Arrow />
        </Link>
        <Link to="/marketplace">
          <div className="pathway-icon">
            <Users />
          </div>
          <div>
            <h3>Meet your people</h3>
            <p>Expertise to move you forward</p>
          </div>
          <Arrow />
        </Link>
        <Link to={`/projects/${activeProperty.id}`}>
          <div className="pathway-icon">
            <Sprout />
          </div>
          <div>
            <h3>Bring it to life</h3>
            <p>One workspace for the whole journey</p>
          </div>
          <Arrow />
        </Link>
      </div>
      <section className="section">
        <SectionTitle
          eyebrow="Places worth knowing"
          title="A little closer to your vision"
        >
          <Link className="text-link" to="/explore">
            Explore all places <Arrow />
          </Link>
        </SectionTitle>
        <div className="property-grid">
          {properties.slice(0, 3).map((p) => (
            <PropertyCard key={p.id} property={p} />
          ))}
        </div>
      </section>
      <section className="matching-band">
        <div className="orbital">
          <Leaf size={44} strokeWidth={1} />
          <span className="orbit-dot one" />
          <span className="orbit-dot two" />
          <span className="orbit-dot three" />
        </div>
        <div>
          <p className="eyebrow">The right connection changes everything</p>
          <h2>
            Your place. Your goals.
            <br />
            <em>A team that fits.</em>
          </h2>
          <p>
            Connect a project need with practical expertise.
            <br />
            See why each suggested service belongs in your next step.
          </p>
        </div>
        <Link
          className="button primary"
          to={`/marketplace?property=${activeProperty.id}&matched=1`}
        >
          Find a match for {activeProperty.name} <Arrow />
        </Link>
      </section>
      <section className="section">
        <SectionTitle
          eyebrow="From possibility to progress"
          title="Good work starts here"
        >
          <Link className="text-link" to="/marketplace">
            Browse the marketplace <Arrow />
          </Link>
        </SectionTitle>
        <div className="service-grid">
          {services.slice(0, 3).map((s) => (
            <ServiceCard key={s.id} service={s} />
          ))}
        </div>
      </section>
      <div className="tour-invite">
        <span className="eyebrow">A few minutes. The whole picture.</span>
        <h2>See how it all comes together.</h2>
        <Link className="button secondary" to="/tour">
          Start the investor walkthrough <Arrow />
        </Link>
      </div>
    </div>
  );
}
function MapView({ items }: { items: Property[] }) {
  const [selected, setSelected] = useState(items[0]?.id || "cedar-grove");
  const p = items.find((i) => i.id === selected) || items[0];
  return (
    <div className="map-layout">
      <div className="map-canvas">
        <svg
          viewBox="0 0 800 520"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <defs>
            <pattern
              id="map-grid"
              width="40"
              height="40"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M40 0H0V40"
                fill="none"
                stroke="#cbd9cf"
                strokeWidth=".5"
              />
            </pattern>
          </defs>
          <rect width="800" height="520" fill="#e5ede6" />
          <rect width="800" height="520" fill="url(#map-grid)" />
          <g fill="#f7f5e8" stroke="#ccd5bd" strokeWidth="2">
            <path d="M40 102L98 64 176 60 242 95 275 141 244 183 220 214 231 263 267 286 252 318 221 277 194 258 175 212 128 199 94 157Z" />
            <path d="M254 302L293 315 323 369 306 423 270 475 250 420 232 363Z" />
            <path d="M361 146L380 112 414 100 448 121 469 109 530 83 630 80 734 123 751 166 707 199 682 249 624 262 575 216 537 235 500 184 459 172 422 195 392 173Z" />
            <path d="M377 201L425 185 472 217 483 268 449 339 408 372 388 315 361 262Z" />
            <path d="M639 342L709 330 749 381 715 410 651 399Z" />
            <path d="M320 56L354 41 372 71 346 101 316 87Z" />
          </g>
          <g fill="none" stroke="#d9dfcd" strokeWidth="1.5">
            {[0, 1, 2, 3, 4, 5].map((n) => (
              <path
                key={n}
                d={`M${70 + n * 10} ${110 + n * 10}Q${150 + n * 6} ${70 + n * 14} 220 ${150 + n * 11}M${395 + n * 7} ${225 + n * 10}Q${445 + n * 4} ${230 + n * 8} 425 ${320 + n * 5}`}
              />
            ))}
          </g>
          <g
            fill="#819587"
            fontSize="12"
            fontFamily="sans-serif"
            letterSpacing="2"
          >
            <text x="108" y="150">
              NORTH AMERICA
            </text>
            <text x="274" y="360">
              SOUTH
            </text>
            <text x="270" y="380">
              AMERICA
            </text>
            <text x="397" y="145">
              EUROPE
            </text>
            <text x="393" y="255">
              AFRICA
            </text>
            <text x="595" y="163">
              ASIA
            </text>
          </g>
        </svg>
        {items.map((p) => (
          <button
            key={p.id}
            className={`map-pin ${selected === p.id ? "selected" : ""}`}
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
            aria-label={`Show ${p.name}`}
            onClick={() => setSelected(p.id)}
          >
            <Leaf size={16} />
            <span>{p.name.split(" ")[0]}</span>
          </button>
        ))}
        <div className="map-legend">
          <span className="status-dot green" />
          Demo places <span>· Schematic locations</span>
        </div>
      </div>
      {p && (
        <div className="map-preview">
          <img src={imagePath(p.image)} alt="Illustrative landscape" />
          <div>
            <Badge>{p.type}</Badge>
            <p className="location">
              <MapPin size={13} />
              {p.location}
            </p>
            <h2>{p.name}</h2>
            <p>{p.description}</p>
            <div className="map-preview-meta">
              <span>{p.acres} acres</span>
              <span>{p.stage}</span>
            </div>
            <Link className="button primary full" to={`/properties/${p.id}`}>
              Explore this place <Arrow />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
export function Explore() {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") || "";
  const region = params.get("region") || "All regions";
  const focus = params.get("focus") || "All goals";
  const view = params.get("view") || "grid";
  function update(k: string, v: string) {
    setParams((prev) => {
      const n = new URLSearchParams(prev);
      n.set(k, v);
      return n;
    });
  }
  const items = properties.filter(
    (p) =>
      [p.name, p.location, p.type, p.focus]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (region === "All regions" || p.region === region) &&
      (focus === "All goals" || p.focus === focus),
  );
  return (
    <div className="container">
      <PageTitle
        eyebrow="Explore the ecosystem"
        title="Every place has a possibility."
        description="Find the landscapes, communities and projects shaping a regenerative future."
      />
      <div className="filter-bar">
        <div className="search-field">
          <Search size={18} />
          <input
            aria-label="Search properties"
            placeholder="Search places, regions or goals"
            value={query}
            onChange={(e) => update("q", e.target.value)}
          />
        </div>
        <label className="filter-select">
          <MapPin size={16} />
          <select
            aria-label="Region"
            value={region}
            onChange={(e) => update("region", e.target.value)}
          >
            {["All regions", "Central America", "North America", "Europe"].map(
              (x) => (
                <option key={x}>{x}</option>
              ),
            )}
          </select>
        </label>
        <label className="filter-select">
          <SlidersHorizontal size={16} />
          <select
            aria-label="Regenerative goal"
            value={focus}
            onChange={(e) => update("focus", e.target.value)}
          >
            {[
              "All goals",
              "Water resilience",
              "Clean energy",
              "Biodiversity",
              "Healthy buildings",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="results-bar">
        <span>
          <strong>{items.length}</strong> illustrative places{" "}
          <span className="muted">· A world taking shape</span>
        </span>
        <div className="segmented">
          <button
            className={view === "grid" ? "active" : ""}
            onClick={() => update("view", "grid")}
            aria-pressed={view === "grid"}
          >
            <LayoutGrid size={16} />
            Grid
          </button>
          <button
            className={view === "map" ? "active" : ""}
            onClick={() => update("view", "map")}
            aria-pressed={view === "map"}
          >
            <Map size={16} />
            Map
          </button>
        </div>
      </div>
      {!items.length ? (
        <Empty
          title="A different path may lead there."
          description="No demo places match these filters. Try another region or goal."
          label="Clear filters"
          onClear={() => setParams({})}
        />
      ) : view === "map" ? (
        <MapView items={items} />
      ) : (
        <div className="property-grid">
          {items.map((p) => (
            <PropertyCard key={p.id} property={p} />
          ))}
        </div>
      )}
      <SampleNote>
        These fictional properties illustrate discovery. Locations are
        approximate. Imagery is representative.
      </SampleNote>
    </div>
  );
}
export function PropertyDetail() {
  const { id } = useParams();
  const p = properties.find((x) => x.id === id);
  const [propertyParams] = useSearchParams();
  const [tab, setTab] = useState(
    propertyParams.get("tab") === "record" ? "Record of care" : "Overview",
  );
  const [record, setRecord] = useState<string | null>(null);
  if (!p)
    return (
      <Empty
        title="Place not found"
        description="Choose a property from the demo collection."
        label="Explore places"
        to="/explore"
      />
    );
  return (
    <div className="container property-detail">
      <Link className="back-link" to="/explore">
        ← All places
      </Link>
      <div className="property-cover">
        <img
          src={imagePath(p.image)}
          alt={`Representative landscape for ${p.name}`}
        />
        <div className="cover-overlay" />
        <div className="cover-content">
          <Badge>{p.type}</Badge>
          <p>
            <MapPin size={15} />
            {p.location}
          </p>
          <h1>{p.name}</h1>
          <span>{p.tag}</span>
        </div>
        <SaveButton id={`property:${p.id}`} />
        <span className="image-credit">
          Representative imagery · Fictional property
        </span>
      </div>
      <div className="property-facts">
        <div>
          <span>LAND</span>
          <strong>{p.acres} acres</strong>
        </div>
        <div>
          <span>PROJECT STAGE</span>
          <strong>{p.stage}</strong>
        </div>
        <div>
          <span>PRIMARY FOCUS</span>
          <strong>{p.focus}</strong>
        </div>
        <div>
          <span>PROPERTY RECORD</span>
          <strong>4 sample entries</strong>
        </div>
        <Link className="button primary" to={`/projects/${p.id}`}>
          Open project <Arrow />
        </Link>
      </div>
      <div className="tabs" role="tablist" aria-label="Property sections">
        {["Overview", "People & services", "Record of care"].map((t) => (
          <button
            role="tab"
            aria-selected={tab === t}
            key={t}
            className={tab === t ? "active" : ""}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === "Overview" ? (
        <>
          <div className="detail-columns">
            <section>
              <p className="eyebrow">A vision rooted in the land</p>
              <h2>A place to grow something better.</h2>
              <p className="body-copy">{p.description}</p>
              <h3 className="small-heading">What we’re working toward</h3>
              <div className="goal-list">
                {p.goals.map((g, i) => (
                  <div key={g}>
                    <span>0{i + 1}</span>
                    <p>{g}</p>
                    <Leaf size={17} />
                  </div>
                ))}
              </div>
            </section>
            <aside className="panel steward-panel">
              <p className="eyebrow">Meet the steward</p>
              <div className="person-row">
                <span className="person-avatar sage">JL</span>
                <div>
                  <h3>Jamie Linden</h3>
                  <p>Land steward · Demo profile</p>
                </div>
              </div>
              <p>
                “We’re building a place that works for the people who live here
                and the life around them.”
              </p>
              <Link
                className="text-link"
                to={`/marketplace?property=${p.id}&matched=1`}
              >
                Find expertise for this vision <Arrow />
              </Link>
            </aside>
          </div>
          <section className="section">
            <SectionTitle
              eyebrow="Move the vision forward"
              title="The right expertise, in context"
            >
              <Link
                className="text-link"
                to={`/marketplace?property=${p.id}&matched=1`}
              >
                See suggested matches <Arrow />
              </Link>
            </SectionTitle>
            <div className="service-grid">
              {services
                .filter((s) =>
                  p.focus === "Water resilience"
                    ? ["water", "land-review", "stewardship"].includes(s.id)
                    : p.focus === "Biodiversity"
                      ? ["habitat", "land-review", "stewardship"].includes(s.id)
                      : p.focus === "Clean energy"
                        ? [
                            "land-review",
                            "energy",
                            "materials",
                            "stewardship",
                          ].includes(s.id)
                        : [
                            "land-review",
                            "materials",
                            "energy",
                            "stewardship",
                          ].includes(s.id),
                )
                .map((s) => (
                  <ServiceCard key={s.id} service={s} propertyId={p.id} />
                ))}
            </div>
          </section>
        </>
      ) : tab === "People & services" ? (
        <div className="section">
          <SectionTitle title="Build a team around the place">
            <Link className="text-link" to={`/marketplace?property=${p.id}`}>
              Browse all services <Arrow />
            </Link>
          </SectionTitle>
          <div className="service-grid">
            {services.slice(0, 3).map((s) => (
              <ServiceCard key={s.id} service={s} propertyId={p.id} />
            ))}
          </div>
        </div>
      ) : (
        <section className="record-section">
          <div>
            <p className="eyebrow">Verification backbone · Concept preview</p>
            <h2>A lasting record of care.</h2>
            <p className="lede">
              Follow a decision from intention to evidence. Every entry shows
              its source and review status.
            </p>
          </div>
          <div className="record-list">
            {[
              "Property baseline documented",
              "Water restoration brief added",
              "Material sourcing register created",
              "Habitat observation recorded",
            ].map((r, i) => (
              <button
                className="record-row"
                key={r}
                onClick={() => setRecord(r)}
              >
                <div className="record-icon">
                  <FileText size={20} />
                </div>
                <div>
                  <h3>{r}</h3>
                  <p>
                    {
                      [
                        "Steward note",
                        "Project document",
                        "Procurement record",
                        "Field journal",
                      ][i]
                    }{" "}
                    · Sample entry {i + 1}
                  </p>
                </div>
                <Badge tone={i === 0 ? "sage" : "subtle"}>
                  {i === 0 ? "Demo reviewed" : "Review pending"}
                </Badge>
                <Arrow />
              </button>
            ))}
          </div>
          <SampleNote>
            No evidence is verified or stored on a blockchain. This screen
            illustrates the proposed record and review experience.
          </SampleNote>
        </section>
      )}
      {record && (
        <Modal title={record} onClose={() => setRecord(null)}>
          <Badge>Illustrative evidence</Badge>
          <p className="modal-lede">
            A source-linked entry in {p.name}’s property record.
          </p>
          <dl className="definition-list">
            <div>
              <dt>Submitted by</dt>
              <dd>Jamie Linden · Demo steward</dd>
            </div>
            <div>
              <dt>Source</dt>
              <dd>Sample project document</dd>
            </div>
            <div>
              <dt>Access</dt>
              <dd>Project members</dd>
            </div>
            <div>
              <dt>Verification</dt>
              <dd>Not independently verified</dd>
            </div>
          </dl>
          <p>
            This example connects a project decision, the person responsible and
            its supporting document. No legal title, certificate or impact claim
            is established.
          </p>
          <Link
            className="button primary"
            to={`/projects/${p.id}`}
            onClick={() => setRecord(null)}
          >
            View in project <Arrow />
          </Link>
        </Modal>
      )}
    </div>
  );
}
export function Marketplace() {
  const { state } = useDemo();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const category = params.get("category") || "All expertise";
  const propertyId = params.get("property") || state.activePropertyId;
  const p = properties.find((x) => x.id === propertyId) || properties[0];
  const matched = params.get("matched") === "1";
  const specialists = showsIllustrativeSpecialists(params.get("collection"), matched);
  const companies = companyOffers.filter(offer => (category === "All expertise" || offer.category === category) && [offer.provider, offer.title, offer.buyer].join(" ").toLowerCase().includes(query.toLowerCase()));
  const matches =
    p.focus === "Water resilience"
      ? ["water", "land-review", "stewardship"]
      : p.focus === "Biodiversity"
        ? ["habitat", "land-review", "stewardship"]
        : p.focus === "Clean energy"
          ? ["energy", "materials", "stewardship"]
          : ["materials", "energy", "stewardship"];
  const items = services.filter(s => !companyOfferIds.has(s.id)).filter(
    (s) =>
      (category === "All expertise" || s.category === category) &&
      [s.name, s.provider, s.category]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (!matched ||
        s.id === "land-review" ||
        s.id === PASSPORT_ID ||
        matches.includes(s.id)),
  );
  function update(k: string, v: string) {
    setParams((prev) => {
      const n = new URLSearchParams(prev);
      n.set(k, v);
      if (k === "matched") n.set("collection", "specialists");
      return n;
    });
  }
  return (
    <div className="container">
      <Link className="back-link" to="/">
        ← Explore the world
      </Link>
      <PageTitle
        eyebrow="The LightSpace geospatial marketplace"
        title="Useful work starts with a clear offer."
        description={specialists ? "Explore fictional water, energy, habitat and building services. These illustrate how a future specialist marketplace could work." : "Five company offers connect land evidence, project records and vendor tools. Explore the scope and sample output before taking the next step."}
      >
        <Link className="button secondary" to="/provider">
          Preview provider onboarding <Arrow up />
        </Link>
      </PageTitle>
      <div className="collection-switch" aria-label="Marketplace collection"><button aria-pressed={!specialists} className={!specialists ? "active" : ""} onClick={() => setParams({property:p.id})}>Company offers <span>5</span></button><button aria-pressed={specialists} className={specialists ? "active" : ""} onClick={() => setParams({property:p.id,collection:"specialists"})}>Illustrative specialists <span>5</span></button></div>
      <p className="collection-note">{specialists ? "Fictional vendors demonstrate future service categories. These are not active providers or commercial offers." : "Real companies with labeled samples. Live LightSpace orders are closed. Commercial terms and provider availability are not committed."}</p>
      {!specialists && <div className="distribution-entry panel"><div><h2>Which tool fits your next job?</h2><p>Compare the inputs, useful output and next step before choosing.</p></div><Link className="button secondary" to={`/choose-tools?property=${p.id}`}>Find your next step<Arrow/></Link></div>}
      <div className="match-banner">
        <div className="match-symbol">
          <Leaf size={25} />
        </div>
        <div>
          <p className="eyebrow">Your project context</p>
          <label>
            <span className="sr-only">Match services to property</span>
            <select
              aria-label="Match services to property"
              value={p.id}
              onChange={(e) => update("property", e.target.value)}
            >
              {properties.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <p>
            {p.focus} · {p.stage}
          </p>
        </div>
        {specialists && <button
          className={`button ${matched ? "primary" : "secondary"}`}
          onClick={() => update("matched", matched ? "0" : "1")}
        >
          {matched ? (
            <>
              <Check size={16} />
              Showing suggested matches
            </>
          ) : (
            <>
              Find my matches <Arrow />
            </>
          )}
        </button>}
        {!specialists && <Link className="text-link" to={`/tour?property=${p.id}`}>How the marketplace works <Arrow/></Link>}
      </div>
      {specialists && matched && (
        <p className="match-explanation">
          <Leaf size={15} />
          Curated demo matches based on the selected property goal. No AI model
          or provider availability is connected.
        </p>
      )}
      <div className="catalog-search">
        <div className="search-field">
          <Search size={18} />
          <input
            aria-label="Search services"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search services, providers or expertise"
          />
        </div>
      </div>
      <div className="chips" aria-label="Service categories">
        {(specialists ? ["All expertise", "Water", "Energy", "Biodiversity", "Built environment", "Strategy"] : ["All expertise", "Land intelligence", "Property intelligence", "Strategy"]).map((c) => (
          <button
            key={c}
            className={category === c ? "active" : ""}
            aria-pressed={category === c}
            onClick={() => update("category", c)}
          >
            {c}
          </button>
        ))}
      </div>
      <div className="results-bar">
        <p>
          <strong>{specialists ? items.length : companies.length}</strong> {specialists ? "fictional specialist services" : "company offers"}
        </p>
        <span className="muted small">
          Clear scope. Useful deliverables. One shared workspace.
        </span>
      </div>
      {!specialists && companies.length ? <CompanyOfferGrid propertyId={p.id} offers={companies}/> : specialists && items.length ? (
        <div className="service-grid">
          {items.map((s) => (
            <ServiceCard key={s.id} service={s} propertyId={p.id} previewOnly={isPreviewService(s.id)} />
          ))}
        </div>
      ) : (
        <Empty
          title="Your next connection is still out there."
          description="Try a broader search or another area of expertise."
          label="Clear filters"
          onClear={() => {
            setQuery("");
            setParams({ property: p.id });
          }}
        />
      )}
      {!specialists && <div className="marketplace-next"><p>Looking for water, energy, habitat or building specialists?</p><Link className="text-link" to={`/marketplace?property=${p.id}&collection=specialists`}>Explore the fictional specialist journey<Arrow/></Link></div>}
      <SampleNote />
    </div>
  );
}
export function ServiceDetail() {
  const { state } = useDemo();
  const { id } = useParams();
  const [params] = useSearchParams();
  const p =
    properties.find(
      (p) => p.id === (params.get("property") || state.activePropertyId),
    ) || properties[0];
  const s = services.find((s) => s.id === id);
  const [dialog, setDialog] = useState<"sample" | "provider" | null>(null);
  if (isPreviewService(id || "")) return <VendorOffer />;
  if (!s)
    return (
      <Empty
        title="Service not found"
        description="Browse the available demo services."
        label="Browse marketplace"
        to="/marketplace"
      />
    );
  if (s.id === PASSPORT_ID) return <PassportOffering property={p} />;
  return (
    <div className="container">
      <Link className="back-link" to={`/marketplace?property=${p.id}`}>
        ← Marketplace
      </Link>
      <div className="service-detail-grid">
        <section>
          <div className="service-heading">
            <div>
              <p className="eyebrow">{s.category} · Illustrative offering</p>
              <h1>{s.name}</h1>
            </div>
            <SaveButton id={`service:${s.id}`} />
          </div>
          <button
            className="provider-byline"
            onClick={() => setDialog("provider")}
          >
            <span className={`provider-avatar ${s.color}`}>{s.initials}</span>
            <span>
              By <strong>{s.provider}</strong>
              <small>
                View demo provider profile <Arrow up />
              </small>
            </span>
          </button>
          <ServiceArt service={s} large />
          <h2 className="service-headline">{s.headline}</h2>
          <p className="body-copy">{s.description}</p>
          {s.id === "land-review" && <section className="offer-scope"><h3>Who this is for</h3><p>Property stewards deciding which land conditions need closer investigation.</p><h3>What you would provide</h3><p>A property location or boundary, your land-use goals, the time period to inspect and any available observations.</p><details><summary>Scope limits</summary><p>Desk-based imagery is evidence for further review. It does not provide surveying, engineering advice, a field inspection or a verified site assessment. The historical sample uses a synthetic boundary and dated imagery.</p></details></section>}
          <h3 className="small-heading">What you’ll walk away with</h3>
          <div className="deliverables">
            {s.deliverables.map((x) => (
              <div key={x}>
                <span>
                  <Check size={16} />
                </span>
                <p>{x}</p>
              </div>
            ))}
          </div>
          {s.id === "land-review" ? (
            <div className="button-row">
              <Link className="button primary" to={`/services/land-review/evidence?property=${p.id}`}>View historical software sample <Arrow/></Link>
              <Link
                className="button secondary"
                to={`/services/land-review/sample?property=${p.id}`}
              >
                <FileText size={17} /> View sample report <Arrow />
              </Link>
              <Link
                className="text-link"
                to={`/intelligence?property=${p.id}&layer=vegetation`}
              >
                Inspect property layers <Arrow />
              </Link>
            </div>
          ) : (
            <button className="text-link" onClick={() => setDialog("sample")}>
              <FileText size={17} />
              Preview a sample deliverable <Arrow />
            </button>
          )}
          <div className="process-row">
            {["Share your brief", "Align on the scope", "Review the work"].map(
              (x, i) => (
                <div key={x}>
                  <span>0{i + 1}</span>
                  <h3>{x}</h3>
                  <p>
                    {
                      [
                        "Tell the provider about the place and your goals.",
                        "Confirm the deliverables, timing and expectations.",
                        "Keep decisions and evidence in your project.",
                      ][i]
                    }
                  </p>
                </div>
              ),
            )}
          </div>
        </section>
        <aside>
          <div className="order-panel panel">
            <Badge>Sample service</Badge>
            <div className="big-price">
              {money(s.price)}
              <small>USD · {s.unit}</small>
            </div>
            <p className="price-note">
              Unapproved concept estimate and timing. Live orders are closed. Platform-token amount to be defined.
            </p>
            <div className="order-feature">
              <Clock size={17} />
              <span>{s.duration} delivery window</span>
            </div>
            <div className="order-feature">
              <FileText size={17} />
              <span>{s.deliverables.length} scoped deliverables</span>
            </div>
            <div className="order-feature">
              <ShieldCheck size={17} />
              <span>Milestone review concept</span>
            </div>
            <div className="project-context">
              <p className="eyebrow">For your project</p>
              <strong>{p.name}</strong>
              <p>{p.focus}</p>
            </div>
            <Link
              className="button primary full"
              to={`/checkout/${s.id}?property=${p.id}`}
            >
              Start a demo order <Arrow />
            </Link>
            <Link
              className="button secondary full"
              to={`/checkout/${s.id}?property=${p.id}&kind=inquiry`}
            >
              Draft a demo introduction
            </Link>
            <p className="fine-print">
              A simulation only. No purchase, booking, provider message or
              escrow is created.
            </p>
          </div>
          <div className="thought-note">
            <Leaf size={22} />
            <p>
              Good partnerships begin with a clear brief and a shared purpose.
            </p>
          </div>
        </aside>
      </div>
      {s.id === "land-review" && <CompanyReturn propertyId={p.id}/>}
      {dialog && (
        <Modal
          title={dialog === "provider" ? s.provider : "Sample deliverable"}
          onClose={() => setDialog(null)}
        >
          {dialog === "provider" ? (
            <>
              <div className="person-row">
                <span className={`person-avatar ${s.color}`}>{s.initials}</span>
                <div>
                  <h3>{s.expert}</h3>
                  <p>{s.role}</p>
                </div>
              </div>
              <p>
                <MapPin size={15} /> {s.location}
              </p>
              <p>{s.experience}</p>
              <Badge>Demo profile · Credentials not verified</Badge>
              <h3 className="small-heading">Areas of focus</h3>
              <p>{s.category} · Project collaboration · Practical delivery</p>
              <Link
                className="button primary"
                to={`/checkout/${s.id}?property=${p.id}&kind=inquiry`}
                onClick={() => setDialog(null)}
              >
                Draft an introduction <Arrow />
              </Link>
            </>
          ) : (
            <>
              <Badge>Illustrative document</Badge>
              <h3 className="sample-report-title">
                {s.name}
                <br />
                <span>{p.name}</span>
              </h3>
              <p>
                This example shows the shape of a deliverable. It is not an
                assessment of a real property.
              </p>
              <div className="sample-report-grid">
                <div>
                  <Droplets />
                  <span>Understand</span>
                  <p>
                    Record current conditions and identify missing evidence.
                  </p>
                </div>
                <div>
                  <Sun />
                  <span>Prioritize</span>
                  <p>Compare practical interventions and dependencies.</p>
                </div>
                <div>
                  <Leaf />
                  <span>Act</span>
                  <p>Agree the next site assessment and project milestone.</p>
                </div>
              </div>
              <h3 className="small-heading">Included in the sample</h3>
              <ul className="plain-list">
                {s.deliverables.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </>
          )}
        </Modal>
      )}
    </div>
  );
}
export function Saved() {
  const { state } = useDemo();
  const pp = properties.filter((p) => state.saved.includes(`property:${p.id}`));
  const ss = services.filter((s) => state.saved.includes(`service:${s.id}`));
  return (
    <div className="container">
      <PageTitle
        eyebrow="Your collection"
        title="Keep the possibilities close."
        description={`Places and people you want to come back to. Services open for ${properties.find((p) => p.id === state.activePropertyId)?.name}. Saved in this browser.`}
      />
      {!pp.length && !ss.length ? (
        <Empty
          title="Make room for your next idea."
          description="Save a place or service using its bookmark. Your collection will grow here."
          to="/explore"
          label="Find a place to begin"
        />
      ) : (
        <>
          {pp.length > 0 && (
            <section className="section compact">
              <SectionTitle title={`Places (${pp.length})`} />
              <div className="property-grid">
                {pp.map((p) => (
                  <PropertyCard key={p.id} property={p} />
                ))}
              </div>
            </section>
          )}
          {ss.length > 0 && (
            <section className="section">
              <SectionTitle title={`Expertise (${ss.length})`} />
              <div className="service-grid">
                {ss.map((s) => (
                  <ServiceCard key={s.id} service={s} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
