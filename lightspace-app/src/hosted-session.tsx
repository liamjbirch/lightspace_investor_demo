import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { bootstrapDemoSession, docuscoutHosted } from "./docuscout-api";
export function HostedSession({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(!docuscoutHosted);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(docuscoutHosted);
  async function start() {
    setBusy(true);
    setError("");
    try {
      await bootstrapDemoSession();
      setReady(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!docuscoutHosted) return;
    void start();
    const expired = () => {
      setReady(false);
      setBusy(false);
      setError("Your demo session has ended. Start a new session to continue.");
    };
    window.addEventListener("lightspace-session-expired", expired);
    return () =>
      window.removeEventListener("lightspace-session-expired", expired);
  }, []);
  if (ready) return children;
  return (
    <main className="container session-start">
      <p className="eyebrow">LightSpace / connected product demo</p>
      <h1>From a place to a plan.</h1>
      <p>
        Explore the world, start with BirdEye Farm, and carry a brief through
        quote review and sample delivery.
      </p>
      <div className="panel">
        <h2>
          {busy
            ? "Opening your demo workspace…"
            : "Your workspace is not ready yet."}
        </h2>
        {error && <p role="alert">{error}</p>}
        <p>
          Use fictional information. This browser gets its own demo workspace
          for up to seven days. Quotes and deliveries are simulations. No
          payment is taken.
        </p>
        <button
          className="button primary"
          disabled={busy}
          onClick={() => void start()}
        >
          {busy ? "Connecting…" : "Open demo workspace"}
        </button>
      </div>
    </main>
  );
}
