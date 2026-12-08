import { Link, useSearchParams } from "react-router-dom";
import { useState } from "react";
import { Arrow, Badge, PageTitle, SampleNote } from "./components";
import { properties } from "./data";
import { useDemo } from "./state";
import sample from "./fixtures/birdeye-historical-provenance.json";
import raw from "./fixtures/birdeye-historical-provenance.json?raw";
import {
  sourceSha256,
  producerCommit,
} from "./fixtures/birdeye-historical-source";

export function BirdEyeEvidence() {
  const { state } = useDemo();
  const [params] = useSearchParams();
  const property =
    properties.find(
      (p) => p.id === (params.get("property") || state.activePropertyId),
    ) || properties[0];
  const [downloaded, setDownloaded] = useState(false);
  function download() {
    const url = URL.createObjectURL(
      new Blob([raw], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "birdeye-farm-historical-provenance.json";
    a.click();
    URL.revokeObjectURL(url);
    setDownloaded(true);
  }
  return (
    <div className="container">
      <Link
        className="back-link"
        to={`/services/land-review?property=${property.id}`}
      >
        ← BirdEye Farm offering
      </Link>
      <PageTitle
        eyebrow="BirdEye Farm / original product example"
        title="Keep the source attached to the story."
        description="A historical evidence export from the original BirdEye Farm code."
      />
      <SampleNote>
        This example uses a synthetic Washington field boundary. It does not
        describe {property.name}. Dates, source references and recorded values
        are preserved from the original sample. No new imagery was acquired.
      </SampleNote>
      <section className="panel geo-source-overview">
        <div>
          <Badge>Historical sample · August 2025</Badge>
          <h2>{sample.name}</h2>
          <p>{sample.source}</p>
          <p>{sample.analysis}.</p>
        </div>
        <div>
          <p className="eyebrow">What this demonstrates</p>
          <p>
            A boundary, dated scene references and recorded coverage can travel
            with a report. A reviewer can inspect the inputs before deciding
            what work is justified.
          </p>
        </div>
      </section>
      <div className="geo-evidence-observations">
        {sample.observations.map((observation) => (
          <article className="panel" key={observation.sceneID}>
            <p className="eyebrow">Saved observation</p>
            <h2>
              {new Date(observation.date + "T12:00:00Z").toLocaleDateString(
                "en-US",
                {
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                  timeZone: "UTC",
                },
              )}
            </h2>
            <p className="receipt-text">{observation.sceneID}</p>
            <dl className="definition-list">
              <div>
                <dt>Recorded usable pixels</dt>
                <dd>{Math.round(observation.validPixelFraction * 100)}%</dd>
              </div>
              <div>
                <dt>Sample boundary</dt>
                <dd>Yes · synthetic example</dd>
              </div>
            </dl>
            <details>
              <summary>Inspect recorded vegetation indices</summary>
              <dl className="evidence-grid">
                {Object.entries(observation.indices).map(([name, value]) => (
                  <div key={name}>
                    <dt>{name} mean</dt>
                    <dd>{value.mean.toFixed(4)}</dd>
                  </div>
                ))}
              </dl>
              <p className="fine-print">
                Recorded numerical outputs only. They do not establish crop
                condition, ownership, field changes or recommended treatment.
              </p>
            </details>
          </article>
        ))}
      </div>
      <section className="panel geo-next">
        <div>
          <h2>Inspect the original evidence file.</h2>
          <p>
            The download preserves the exact synthetic geometry, dates, scene
            IDs and numerical outputs.
          </p>
          <details>
            <summary>Source record and integrity</summary>
            <p className="receipt-text">File SHA-256: {sourceSha256}</p>
            <p className="receipt-text">Original producer: {producerCommit}</p>
            <p>
              A checksum identifies these bytes. The public scene and raster
              contents have not been independently revalidated for this
              walkthrough.
            </p>
          </details>
        </div>
        <div>
          <button className="button primary" onClick={download}>
            Download historical evidence <Arrow />
          </button>
          {downloaded && (
            <p role="status">Historical sample download started.</p>
          )}
        </div>
      </section>
      <div className="button-row report-bottom">
        <Link
          className="button secondary"
          to={`/services/land-review/sample?property=${property.id}`}
        >
          Return to {property.name}'s demo <Arrow />
        </Link>
      </div>
    </div>
  );
}
