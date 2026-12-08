import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Globe, MapPin, Search } from "lucide-react";
import { properties, imagePath } from "./data";
import { Arrow, Badge } from "./components";
import { useDemo } from "./state";
import { geoNeeds, geoEvidencePath } from "./geospatial";

// Coarse, authored land silhouettes for an illustrative globe. These are not cadastral or navigation data.
const continents = [
  [
    [-168, 67],
    [-145, 70],
    [-126, 58],
    [-125, 49],
    [-118, 33],
    [-104, 23],
    [-86, 9],
    [-77, 8],
    [-84, 21],
    [-80, 26],
    [-65, 45],
    [-53, 53],
    [-65, 62],
    [-90, 70],
    [-120, 73],
  ],
  [
    [-81, 12],
    [-68, 11],
    [-49, 0],
    [-35, -7],
    [-41, -23],
    [-55, -35],
    [-68, -55],
    [-75, -40],
    [-72, -18],
  ],
  [
    [-17, 35],
    [8, 37],
    [32, 31],
    [51, 11],
    [43, -15],
    [32, -34],
    [18, -35],
    [9, -10],
    [-17, 14],
  ],
  [
    [-10, 36],
    [-10, 59],
    [16, 71],
    [40, 65],
    [70, 73],
    [130, 72],
    [175, 59],
    [141, 37],
    [119, 21],
    [108, 3],
    [97, 8],
    [79, 6],
    [68, 24],
    [40, 30],
    [27, 41],
    [6, 44],
  ],
  [
    [113, -22],
    [130, -12],
    [145, -15],
    [154, -28],
    [141, -39],
    [116, -34],
  ],
  [
    [-54, 59],
    [-43, 60],
    [-20, 73],
    [-33, 82],
    [-55, 81],
  ],
  [
    [47, -13],
    [50, -15],
    [48, -26],
    [44, -24],
  ],
];
const DEG = Math.PI / 180;
const DEFAULT_VIEW = { lon: -45, lat: 24 };
const DOT_BANDS = [
  { strokeWidth: 3.1, opacity: 0.35 },
  { strokeWidth: 3.3, opacity: 0.45 },
  { strokeWidth: 3.5, opacity: 0.55 },
  { strokeWidth: 3.7, opacity: 0.65 },
  { strokeWidth: 3.9, opacity: 0.75 },
  { strokeWidth: 4.1, opacity: 0.85 },
];
const regions = [
  { name: "Central America", lon: -84, lat: 10, viewLat: 14 },
  { name: "North America", lon: -76, lat: 40, viewLat: 36 },
  { name: "Europe", lon: 5, lat: 50, viewLat: 42 },
];
const placeCoords: Record<string, { lon: number; lat: number }> = {
  "cedar-grove": { lon: -85.4, lat: 12 },
  "rio-verde": { lon: -83.5, lat: 10 },
  fernwood: { lon: -74, lat: 39 },
  "moss-house": { lon: -82.5, lat: 34 },
  "alpine-commons": { lon: 11.4, lat: 43 },
  lakehaven: { lon: -3.1, lat: 46 },
};
function normalizeLon(lon: number) {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}
function shortestAngleDelta(from: number, to: number) {
  return ((((to - from) % 360) + 540) % 360) - 180;
}
function getRegionView(name: string) {
  const r = regions.find((item) => item.name === name);
  return r ? { lon: r.lon, lat: r.viewLat } : DEFAULT_VIEW;
}
function getPlaceView(place: { id: string; region: string }) {
  return placeCoords[place.id] || getRegionView(place.region);
}
function inside(x: number, y: number, poly: number[][]) {
  let result = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i],
      [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
      result = !result;
  }
  return result;
}
type SpherePoint = { lonRad: number; sinPhi: number; cosPhi: number };
const landDots: SpherePoint[] = [];
for (let lat = -56; lat < 82; lat += 3) {
  const phi = lat * DEG;
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  for (let lon = -178; lon < 180; lon += 3) {
    if (continents.some((poly) => inside(lon, lat, poly))) {
      landDots.push({ lonRad: lon * DEG, sinPhi, cosPhi });
    }
  }
}
const graticuleLines: SpherePoint[][] = [];
for (let lat = -60; lat <= 60; lat += 30) {
  const phi = lat * DEG;
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  graticuleLines.push(
    Array.from({ length: 181 }, (_, i) => ({
      lonRad: (-180 + i * 2) * DEG,
      sinPhi,
      cosPhi,
    })),
  );
}
for (let lon = -180; lon < 180; lon += 30) {
  const lonRad = lon * DEG;
  graticuleLines.push(
    Array.from({ length: 91 }, (_, i) => {
      const phi = (-90 + i * 2) * DEG;
      return { lonRad, sinPhi: Math.sin(phi), cosPhi: Math.cos(phi) };
    }),
  );
}
function project(lon: number, lat: number, centerLon: number, centerLat: number) {
  const phi = lat * DEG,
    lambda = (lon - centerLon) * DEG,
    tilt = centerLat * DEG;
  const sinPhi = Math.sin(phi),
    cosPhi = Math.cos(phi),
    sinTilt = Math.sin(tilt),
    cosTilt = Math.cos(tilt),
    cosLambda = Math.cos(lambda);
  const z = sinTilt * sinPhi + cosTilt * cosPhi * cosLambda;
  return {
    x: 260 + 226 * cosPhi * Math.sin(lambda),
    y: 260 - 226 * (cosTilt * sinPhi - sinTilt * cosPhi * cosLambda),
    z,
  };
}
export function WorldDiscovery() {
  const { state, selectProperty } = useDemo();
  const [region, setRegion] = useState("All places");
  const [needId, setNeedId] = useState<string>("land");
  const need = geoNeeds.find((n) => n.id === needId) || geoNeeds[0];
  const [query, setQuery] = useState("");
  const [view, setView] = useState(DEFAULT_VIEW);
  const viewRef = useRef(DEFAULT_VIEW);
  const targetRef = useRef(DEFAULT_VIEW);
  const animFrameRef = useRef<number | null>(null);

  function animateTo(nextLon: number, nextLat: number) {
    const target = {
      lon: normalizeLon(nextLon),
      lat: Math.max(-60, Math.min(60, nextLat)),
    };
    targetRef.current = target;

    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }

    const from = viewRef.current;
    const dLon = shortestAngleDelta(from.lon, target.lon);
    const dLat = target.lat - from.lat;
    const dist = Math.hypot(dLon, dLat);

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (dist < 0.05 || prefersReducedMotion) {
      viewRef.current = target;
      setView(target);
      return;
    }

    const duration = Math.min(1100, Math.max(480, 420 + dist * 6.5));
    const start = performance.now();

    const step = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      const eased =
        t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const current = {
        lon: normalizeLon(from.lon + dLon * eased),
        lat: from.lat + dLat * eased,
      };
      viewRef.current = current;
      setView(current);
      if (t < 1) {
        animFrameRef.current = requestAnimationFrame(step);
      } else {
        animFrameRef.current = null;
        viewRef.current = target;
        setView(target);
      }
    };

    animFrameRef.current = requestAnimationFrame(step);
  }

  useEffect(() => {
    return () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, []);

  const items = properties.filter(
    (p) =>
      (region === "All places" || p.region === region) &&
      `${p.name} ${p.location} ${p.focus}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const p = items.find((p) => p.id === state.activePropertyId) || items[0];
  const { paths, dotPaths } = useMemo(() => {
    const centerLonRad = view.lon * DEG;
    const tiltRad = view.lat * DEG;
    const sinTilt = Math.sin(tiltRad);
    const cosTilt = Math.cos(tiltRad);

    const lines = graticuleLines.map((points) => {
      let path = "";
      let visible = false;
      for (const pt of points) {
        const lambda = pt.lonRad - centerLonRad;
        const cosLambda = Math.cos(lambda);
        const z = sinTilt * pt.sinPhi + cosTilt * pt.cosPhi * cosLambda;
        if (z > 0) {
          const x = 260 + 226 * pt.cosPhi * Math.sin(lambda);
          const y =
            260 - 226 * (cosTilt * pt.sinPhi - sinTilt * pt.cosPhi * cosLambda);
          path += `${visible ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`;
          visible = true;
        } else {
          visible = false;
        }
      }
      return path;
    });

    const bands = Array(DOT_BANDS.length).fill("") as string[];
    for (const pt of landDots) {
      const lambda = pt.lonRad - centerLonRad;
      const cosLambda = Math.cos(lambda);
      const z = sinTilt * pt.sinPhi + cosTilt * pt.cosPhi * cosLambda;
      if (z > 0) {
        const x = 260 + 226 * pt.cosPhi * Math.sin(lambda);
        const y =
          260 - 226 * (cosTilt * pt.sinPhi - sinTilt * pt.cosPhi * cosLambda);
        const band = Math.min(DOT_BANDS.length - 1, Math.floor(z * DOT_BANDS.length));
        bands[band] += `M${x.toFixed(1)},${y.toFixed(1)}h.01`;
      }
    }

    return { paths: lines, dotPaths: bands };
  }, [view.lon, view.lat]);
  function chooseRegion(name: string) {
    setRegion(name);
    setQuery("");
    const target = getRegionView(name);
    animateTo(target.lon, target.lat);
    const next = properties.find(
      (p) => name === "All places" || p.region === name,
    );
    if (next) selectProperty(next.id);
  }
  return (
    <section className="world-discovery" aria-labelledby="world-title">
      <div className="world-heading">
        <div>
          <p className="eyebrow">
            LightSpace / the geospatial services marketplace
          </p>
          <h1 id="world-title">
            Explore the world.
            <br />
            <em>Put land data to work.</em>
          </h1>
        </div>
        <p>
          Choose a place. Inspect the evidence.
          <br />
          Bring the right specialist into the work.
          <Link className="text-link world-investor-link" to="/tour">See the five-company investor tour <Arrow /></Link>
        </p>
      </div>
      <div className="world-controls">
        <div className="chips" aria-label="Globe regions">
          {["All places", ...regions.map((r) => r.name)].map((name) => (
            <button
              key={name}
              className={region === name ? "active" : ""}
              aria-pressed={region === name}
              onClick={() => chooseRegion(name)}
            >
              {name}
            </button>
          ))}
        </div>
        <label className="world-search">
          <Search size={17} />
          <input
            aria-label="Find a demo place"
            placeholder="Find a place or goal"
            value={query}
            onChange={(e) => {
              const nextQuery = e.target.value;
              setQuery(nextQuery);
              if (nextQuery.trim()) {
                const match = properties.find(
                  (item) =>
                    (region === "All places" || item.region === region) &&
                    `${item.name} ${item.location} ${item.focus}`
                      .toLowerCase()
                      .includes(nextQuery.toLowerCase()),
                );
                if (match) {
                  const target = getPlaceView(match);
                  animateTo(target.lon, target.lat);
                }
              }
            }}
          />
        </label>
      </div>
      <div
        className="geo-needs"
        aria-label="Explore geospatial services by need"
      >
        {geoNeeds.map((n, i) => (
          <button
            key={n.id}
            aria-pressed={need.id === n.id}
            onClick={() => setNeedId(n.id)}
          >
            <span>0{i + 1}</span>
            <strong>{n.label}</strong>
            <small>{n.provider}</small>
          </button>
        ))}
      </div>
      <div className="world-grid">
        <div className="globe-panel">
          <div className="globe-kicker">
            <Globe size={14} /> WORLD VIEW{" "}
            <span>
              {properties.length.toString().padStart(2, "0")} sample places
            </span>
          </div>
          <svg
            viewBox="0 0 520 520"
            className="earth-globe"
            role="img"
            aria-label="Illustrative Earth with selectable demo regions. The same places are available in the list below."
          >
            <defs>
              <radialGradient id="ocean" cx="35%" cy="30%" r="72%">
                <stop stopColor="#4a6562" />
                <stop offset=".55" stopColor="#243e42" />
                <stop offset="1" stopColor="#102b36" />
              </radialGradient>
              <radialGradient id="atmosphere">
                <stop offset=".83" stopColor="#d5dcbf" stopOpacity="0" />
                <stop offset=".9" stopColor="#d5dcbf" stopOpacity=".15" />
                <stop offset="1" stopColor="#d5dcbf" stopOpacity="0" />
              </radialGradient>
            </defs>
            <circle cx="260" cy="260" r="252" fill="url(#atmosphere)" />
            <circle
              cx="260"
              cy="260"
              r="226"
              fill="url(#ocean)"
              stroke="#b8c5b7"
              strokeOpacity=".4"
            />
            <g
              fill="none"
              stroke="#b9d5ca"
              strokeOpacity=".14"
              strokeWidth=".8"
            >
              {paths.map((d, i) => (
                <path key={i} d={d} />
              ))}
            </g>
            <g fill="none" stroke="#b8c5a3" strokeLinecap="round">
              {dotPaths.map((d, i) =>
                d ? (
                  <path
                    key={i}
                    d={d}
                    strokeWidth={DOT_BANDS[i].strokeWidth}
                    strokeOpacity={DOT_BANDS[i].opacity}
                  />
                ) : null,
              )}
            </g>
            {regions.map((r) => {
              const a = project(r.lon, r.lat, view.lon, view.lat);
              if (a.z < 0.06) return null;
              return (
                <g
                  key={r.name}
                  role="button"
                  tabIndex={0}
                  aria-label={`Explore ${r.name}`}
                  onClick={() => chooseRegion(r.name)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      chooseRegion(r.name);
                    }
                  }}
                  className="globe-marker"
                >
                  <circle cx={a.x} cy={a.y} r="23" fill="transparent" />
                  <circle
                    cx={a.x}
                    cy={a.y}
                    r="12"
                    fill={region === r.name ? "#e4c788" : "#f7f5ef"}
                    fillOpacity=".22"
                  />
                  <circle cx={a.x} cy={a.y} r="5" fill="#ead196" />
                  <text x={a.x + 16} y={a.y + 5} fill="#fff8e8" fontSize="11">
                    {r.name}
                  </text>
                </g>
              );
            })}
          </svg>
          <div className="globe-bottom">
            <div>
              <span className="globe-legend-dot" /> Fictional places ·
              approximate regions
            </div>
            <div>
              <button
                aria-label="Rotate globe west"
                onClick={() =>
                  animateTo(targetRef.current.lon - 30, targetRef.current.lat)
                }
              >
                <ArrowLeft size={18} />
              </button>
              <button
                aria-label="Rotate globe east"
                onClick={() =>
                  animateTo(targetRef.current.lon + 30, targetRef.current.lat)
                }
              >
                <ArrowRight size={18} />
              </button>
            </div>
          </div>
        </div>
        <div className="world-context">
          {p ? (
            <>
              <img
                className="world-property-image"
                src={imagePath(p.image)}
                alt={`Illustrative landscape for ${p.name}`}
              />
              <div className="world-context-copy">
                <Badge tone="sage">Selected demo project</Badge>
                <p className="location">
                  <MapPin size={13} />
                  {p.location}
                </p>
                <h2>{p.name}</h2>
                <p>
                  {p.focus} · {p.acres} sample acres
                </p>
                <div className="world-next">
                  <p className="eyebrow">
                    {need.label} / {need.provider}
                  </p>
                  <h3>{need.question}</h3>
                  <p>{need.description}</p>
                  <Link
                    className="button primary full"
                    to={geoEvidencePath(need, p.id)}
                  >
                    {need.action} <Arrow />
                  </Link>
                  <Link
                    className="text-link geo-provider-link"
                    to={`/services/${need.serviceId}?property=${p.id}`}
                  >
                    Explore {need.provider} <Arrow />
                  </Link>
                </div>
                <div className="world-context-links">
                  <Link to={`/marketplace?property=${p.id}`}>
                    All services <Arrow />
                  </Link>
                  <Link to={`/projects/${p.id}`}>
                    Project workspace <Arrow />
                  </Link>
                </div>
              </div>
            </>
          ) : (
            <div className="world-context-copy">
              <h2>No matching demo places.</h2>
              <p>Try a broader place name or goal.</p>
              <button
                className="button secondary"
                onClick={() => {
                  setQuery("");
                  chooseRegion("All places");
                }}
              >
                Clear filters
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="world-list-heading">
        <p className="eyebrow">Choose a place · {items.length} results</p>
        <span>Same places as the globe</span>
      </div>
      <div className="world-place-list" aria-label="Demo places">
        {items.map((place) => (
          <button
            key={place.id}
            aria-pressed={p?.id === place.id}
            className={p?.id === place.id ? "selected" : ""}
            onClick={() => {
              selectProperty(place.id);
              const target = getPlaceView(place);
              animateTo(target.lon, target.lat);
            }}
          >
            <span className="world-place-number">
              {String(properties.indexOf(place) + 1).padStart(2, "0")}
            </span>
            <span>
              <strong>{place.name}</strong>
              <small>{place.location}</small>
            </span>
            <Arrow />
          </button>
        ))}
      </div>
      <div className="geo-journey" aria-label="From place to project work">
        <span>
          <b>01</b> Choose a place
        </span>
        <Arrow />
        <span>
          <b>02</b> Inspect the evidence
        </span>
        <Arrow />
        <span>
          <b>03</b> Scope and review the work
        </span>
      </div>
      <p className="world-footnote">
        Illustrative discovery globe. No live satellite imagery, connectivity
        coverage or external map service.
      </p>
    </section>
  );
}
