import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  ArrowRight,
  Bookmark,
  MapPin,
  Leaf,
  Droplets,
  Sun,
  ScanLine,
  Sprout,
  Shapes,
  Compass,
  X,
} from "lucide-react";
import { imagePath, money } from "./data";
import type { Property, Service } from "./data";
import { useDemo } from "./state";
export function Flower() {
  return (
    <img
      className="flower"
      src={imagePath("lightspace-logo.png")}
      alt=""
      aria-hidden="true"
    />
  );
}
export function Arrow({ up = false }: { up?: boolean }) {
  return up ? <ArrowUpRight size={17} /> : <ArrowRight size={17} />;
}
export function Badge({
  children,
  tone = "",
}: {
  children: ReactNode;
  tone?: string;
}) {
  return <span className={`badge ${tone}`}>{children}</span>;
}
export function SectionTitle({
  eyebrow,
  title,
  children,
}: {
  eyebrow?: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="section-title">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h2>{title}</h2>
      </div>
      {children}
    </div>
  );
}
export function PageTitle({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-title">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        {description && <p className="lede">{description}</p>}
      </div>
      {children}
    </div>
  );
}
export function SaveButton({ id }: { id: string }) {
  const { state, toggleSave } = useDemo();
  const saved = state.saved.includes(id);
  return (
    <button
      className={`save-button ${saved ? "saved" : ""}`}
      aria-label={saved ? "Remove from saved" : "Save to collection"}
      aria-pressed={saved}
      onClick={() => toggleSave(id)}
    >
      <Bookmark size={18} fill={saved ? "currentColor" : "none"} />
    </button>
  );
}
export function PropertyCard({ property: p }: { property: Property }) {
  return (
    <article className="property-card">
      <div className="property-image">
        <Link to={`/properties/${p.id}`} tabIndex={-1} aria-hidden="true">
          <img src={imagePath(p.image)} alt="" loading="lazy" />
        </Link>
        <Badge>{p.type}</Badge>
        <SaveButton id={`property:${p.id}`} />
      </div>
      <Link to={`/properties/${p.id}`} className="card-title">
        <div>
          <p className="location">
            <MapPin size={13} />
            {p.location}
          </p>
          <h3>{p.name}</h3>
        </div>
        <Arrow up />
      </Link>
      <div className="card-meta">
        <span>{p.acres} acres</span>
        <span className="dot" />
        <span>{p.focus}</span>
        <span
          className={`status-dot ${p.stage === "In progress" ? "green" : ""}`}
        />
        <span>{p.stage}</span>
      </div>
    </article>
  );
}
const serviceIcons = {
  water: Droplets,
  land: ScanLine,
  energy: Sun,
  forest: Sprout,
  clay: Shapes,
  violet: Compass,
};
export function LandArtwork() {
  return (
    <div className="land-artwork">
      <img
        src={imagePath("birdeye-landscape.png")}
        alt="Illustrative coastal landscape"
      />
      <img
        className="land-boundary"
        src={imagePath("birdeye-boundary.svg")}
        alt="Illustrative boundary overlay, not surveyed"
      />
    </div>
  );
}
export function ServiceArt({
  service: s,
  large = false,
}: {
  service: Service;
  large?: boolean;
}) {
  if (s.id === "land-review") return <LandArtwork />;
  const Icon = serviceIcons[s.color as keyof typeof serviceIcons] || Leaf;
  return (
    <div className={`service-art ${s.color} ${large ? "large" : ""}`}>
      <div className="contour contour-one" />
      <div className="contour contour-two" />
      <div className="contour contour-three" />
      <Icon size={large ? 76 : 46} strokeWidth={1} />
      <span>{s.category}</span>
    </div>
  );
}
export function ServiceCard({
  service: s,
  propertyId,
  previewOnly = false,
}: {
  service: Service;
  propertyId?: string;
  previewOnly?: boolean;
}) {
  const { state } = useDemo();
  propertyId = propertyId || state.activePropertyId;
  return (
    <article className="service-card">
      <div className="service-card-art">
        <Link
          to={`/services/${s.id}?property=${propertyId}`}
          aria-hidden="true"
          tabIndex={-1}
        >
          <ServiceArt service={s} />
        </Link>
        {!previewOnly && <SaveButton id={`service:${s.id}`} />}
      </div>
      <div className="service-card-content">
        <p className="eyebrow">{s.provider}</p>
        <Link
          to={`/services/${s.id}?property=${propertyId}`}
          className="card-title"
        >
          <h3>{s.name}</h3>
          <Arrow up />
        </Link>
        <p className="muted small">
          {s.duration} · {s.deliverables.length} deliverables
        </p>
        <div className="service-price">
          <strong>{previewOnly ? "Preview available" : money(s.price)}</strong>
          <span>{s.price === null ? s.unit : "USD reference estimate"}</span>
          <Badge tone="subtle">{previewOnly ? "Orders closed" : "Sample offer"}</Badge>
        </div>
      </div>
    </article>
  );
}
export function Empty({
  title,
  description,
  to,
  label,
  onClear,
}: {
  title: string;
  description: string;
  to?: string;
  label: string;
  onClear?: () => void;
}) {
  return (
    <div className="empty">
      <Compass size={36} strokeWidth={1} />
      <h2>{title}</h2>
      <p>{description}</p>
      {to ? (
        <Link className="button primary" to={to}>
          {label}
          <Arrow />
        </Link>
      ) : (
        <button className="button primary" onClick={onClear}>
          {label}
        </button>
      )}
    </div>
  );
}
export function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = old;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="modal"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-head">
        <h2>{title}</h2>
        <button
          aria-label="Close dialog"
          className="icon-button"
          onClick={onClose}
        >
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function SampleNote({ children }: { children?: ReactNode }) {
  return (
    <div className="sample-note">
      <Leaf size={17} />
      <p>
        {children ||
          "Illustrative demo. People, properties, prices and outcomes are examples. No real transaction or message is created."}
      </p>
    </div>
  );
}
