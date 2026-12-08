import { PlatformPayments } from "./token-payments";
import { DistributionNextStep, ProductSelector } from "./distribution";
import { VendorOffer } from "./vendor-offers";
import { BirdEyeEvidence } from "./birdeye-evidence";
import { PassportSample } from "./passport";
import { docuscoutEnabled, docuscoutHosted } from "./docuscout-api";
import { useEffect, useState } from "react";
import { Link, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { Menu, X, Bookmark, Play, RotateCcw, ArrowUpRight } from "lucide-react";
import { DemoProvider, useDemo } from "./state";
import { properties } from "./data";
import { BirdEyeSample, RequestDetail, WorkRequestPage } from "./birdeye";
import { Flower, Modal, Empty } from "./components";
import {
  Home,
  Explore,
  PropertyDetail,
  Marketplace,
  ServiceDetail,
  Saved,
} from "./discovery";
import {
  Checkout,
  Confirmation,
  Projects,
  Workspace,
  Provider,
  ProviderPreview,
  ProviderDashboard,
} from "./workflows";
import { Tour, Intelligence, Community, Membership } from "./ecosystem";
function Shell() {
  const [menu, setMenu] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState("");
  const location = useLocation();
  const {
    state,
    reset,
    selectProperty,
    serverLoading,
    serverError,
    refreshServerState,
  } = useDemo();
  let workId = "";
  try {
    workId = decodeURIComponent(
      location.pathname.split("/work-requests/")[1] || "",
    );
  } catch {
    /* Unknown routes use the existing fallback. */
  }
  const confirmationId = location.pathname.split("/confirmation/")[1];
  const explicitProperty =
    new URLSearchParams(location.search).get("property") ||
    location.pathname.match(/^\/(?:properties|projects)\/([^/]+)/)?.[1] ||
    state.workRequests.find((r) => r.id === workId)?.propertyId ||
    state.orders.find((o) => o.id === confirmationId)?.propertyId;
  useEffect(() => {
    if (explicitProperty && properties.some((p) => p.id === explicitProperty))
      selectProperty(explicitProperty);
  }, [explicitProperty, state.activePropertyId]);
  useEffect(() => {
    setMenu(false);
    window.scrollTo(0, 0);
    const t = setTimeout(() => {
      document
        .querySelector<HTMLElement>("main")
        ?.focus({ preventScroll: true });
    }, 10);
    return () => clearTimeout(t);
  }, [location.pathname]);
  return (
    <>
      <a
        href="#main"
        className="skip-link"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("main")?.focus();
        }}
      >
        Skip to content
      </a>
      <div className="demo-banner">
        <span>
          <i />
          {docuscoutHosted
            ? "Connected demo"
            : docuscoutEnabled
              ? "Local DocuScout demo"
              : "Investor demo"}{" "}
          <span className="banner-detail">
            · Illustrative data. No real transactions.
          </span>
        </span>
        <button onClick={() => setResetOpen(true)}>
          <RotateCcw size={12} />
          <span>Reset demo</span>
        </button>
      </div>
      <header className="header">
        <Link to="/" className="brand" aria-label="LightSpace home">
          <Flower />
          <span>
            LIGHTSPACE<small>EARTH, TOGETHER.</small>
          </span>
        </Link>
        <nav
          className={menu ? "main-nav open" : "main-nav"}
          aria-label="Main navigation"
        >
          <NavLink to="/" end>
            World
          </NavLink>
          <NavLink to={`/marketplace?property=${state.activePropertyId}`}>
            Marketplace
          </NavLink>
          <NavLink to="/projects">RegenOps</NavLink>
          <NavLink to={`/intelligence?property=${state.activePropertyId}`}>
            Earth Intelligence
          </NavLink>
          <NavLink to="/community">Community</NavLink>
          <Link to="/saved" className="mobile-only">
            Saved collection
          </Link>
          <Link to="/provider" className="mobile-only">
            Offer your services
          </Link>
          <Link to="/membership" className="mobile-only">
            Membership
          </Link>
        </nav>
        <div className="header-actions">
          <Link
            to="/saved"
            className="icon-button saved-link"
            aria-label={`Saved collection, ${state.saved.length} items`}
          >
            <Bookmark size={19} />
            {state.saved.length > 0 && <b>{state.saved.length}</b>}
          </Link>
          <Link to="/tour" className="tour-button">
            <Play size={13} fill="currentColor" />
            <span>Take a tour</span>
          </Link>
          <Link
            to="/membership"
            className="avatar"
            aria-label="Demo membership"
          >
            JL
          </Link>
          <button
            className="icon-button menu-toggle"
            onClick={() => setMenu(!menu)}
            aria-expanded={menu}
            aria-label={menu ? "Close navigation" : "Open navigation"}
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        {docuscoutHosted && (serverLoading || serverError) ? (
          <div className="container session-start">
            <div className="panel">
              <h1>
                {serverLoading
                  ? "Restoring your demo workspace…"
                  : "Your workspace could not be loaded."}
              </h1>
              {serverError && <p role="alert">{serverError}</p>}
              <p>
                Your saved briefs and quotes are read from your own demo
                session.
              </p>
              <button
                className="button primary"
                disabled={serverLoading}
                onClick={() => void refreshServerState()}
              >
                Retry loading workspace
              </button>
            </div>
          </div>
        ) : (
          <><Routes>
            <Route path="/" element={<Home />} />
            <Route path="/explore" element={<Explore />} />
            <Route path="/properties/:id" element={<PropertyDetail />} />
            <Route path="/marketplace" element={<Marketplace />} />
            <Route path="/choose-tools" element={<ProductSelector />} />
            <Route
              path="/services/land-review/evidence"
              element={<BirdEyeEvidence />}
            />
            <Route
              path="/services/land-review/sample"
              element={<BirdEyeSample />}
            />
            <Route
              path="/projects/:id/requests/:requestId"
              element={<RequestDetail />}
            />
            <Route path="/work-requests/:id" element={<WorkRequestPage />} />
            <Route
              path="/services/pipesxyz-property-passport/sample"
              element={<PassportSample />}
            />
            <Route path="/services/:id/sample" element={<VendorOffer sample />} />
            <Route path="/services/:id" element={<ServiceDetail />} />
            <Route path="/checkout/:id" element={<Checkout />} />
            <Route path="/confirmation/:id" element={<Confirmation />} />
            <Route path="/projects" element={<Projects />} />
            <Route path="/projects/:id" element={<Workspace />} />
            <Route path="/saved" element={<Saved />} />
            <Route path="/provider" element={<Provider />} />
            <Route path="/provider/preview" element={<ProviderPreview />} />
            <Route path="/provider/dashboard" element={<ProviderDashboard />} />
            <Route path="/tour" element={<Tour />} />
            <Route path="/intelligence" element={<Intelligence />} />
            <Route path="/community" element={<Community />} />
            <Route path="/membership" element={<Membership />} />
            <Route path="/payments" element={<PlatformPayments />} />
            <Route
              path="*"
              element={
                <Empty
                  title="Let’s find your way back."
                  description="This page is not part of the demo. Your saved places and projects are still here."
                  to="/"
                  label="Explore LightSpace"
                />
              }
            />
          </Routes><DistributionNextStep /></>
        )}
      </main>
      <footer>
        <Link to="/payments">Platform payments</Link>
        <div className="footer-brand">
          <Flower />
          <span>A shared home for regeneration.</span>
        </div>
        <div className="footer-nav">
          <Link to="/provider">
            Offer your services <ArrowUpRight size={14} />
          </Link>
          <Link to="/membership">Membership</Link>
          <Link to="/tour">About this demo</Link>
        </div>
        <p>
          Project activity and service offers are illustrative. Historical
          examples carry their own source labels. No real purchase or provider
          message is created.
        </p>
      </footer>
      {resetOpen && (
        <Modal
          title="Start a fresh walkthrough?"
          onClose={() => setResetOpen(false)}
        >
          <p>
            {docuscoutHosted
              ? "This deletes the briefs, quotes and sample deliveries in your demo workspace and starts a new session. Other visitors are not affected."
              : docuscoutEnabled
                ? "This resets saved selections. Local DocuScout requests, quotes, deliveries and project work are preserved."
                : "This clears saved items, demo orders, task changes and your provider listing from this browser."}
          </p>
          {resetError && <p role="alert">{resetError}</p>}
          <div className="button-row">
            <button
              className="button secondary"
              onClick={() => setResetOpen(false)}
            >
              Keep exploring
            </button>
            <button
              className="button primary"
              disabled={resetBusy}
              onClick={async () => {
                setResetBusy(true);
                setResetError("");
                try {
                  await reset();
                  setResetOpen(false);
                } catch (e) {
                  setResetError((e as Error).message);
                } finally {
                  setResetBusy(false);
                }
              }}
            >
              Reset demo
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
export default function App() {
  return (
    <DemoProvider>
      <Shell />
    </DemoProvider>
  );
}
