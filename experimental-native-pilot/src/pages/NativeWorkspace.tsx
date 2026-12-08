import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { nativeRequest, type NativeWorkspace as Workspace } from '../services/nativeOrders';
import { NativePilotNotice, primary, secondary } from '../components/NativeOrderShared';

export default function NativeWorkspace() {
  const navigate = useNavigate();
  const [workspace, setWorkspace] = useState<Workspace | null>(null), [error, setError] = useState('');
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false);
  const [enrollment, setEnrollment] = useState(''), [brief, setBrief] = useState('');
  const submission = useRef<{ enrollmentId: string; brief: string; requestKey: string } | null>(null), locked = useRef(false);
  useEffect(() => {
    let active = true;
    nativeRequest<Workspace>('/workspace').then(data => { if (active) { setWorkspace(data); const own = data.enrollments.filter(e => e.viewerRole === 'buyer'); if (own.length === 1) setEnrollment(own[0].id); } })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : 'Orders could not be verified.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  async function submit() {
    if (locked.current) return;
    locked.current = true; setBusy(true); setError('');
    // Keep the same request after an uncertain response. Editing is held until retry resolves it.
    submission.current ||= { enrollmentId: enrollment, brief: brief.trim(), requestKey: crypto.randomUUID() };
    try { const order = await nativeRequest<{ id: string }>('/orders', submission.current); navigate(`/lightspace/orders/${order.id}`, { replace: true }); }
    catch (e) { setError(e instanceof Error ? e.message : 'The brief could not be verified. Retry this same brief.'); }
    finally { locked.current = false; setBusy(false); }
  }
  const buyerEnrollments = workspace?.enrollments.filter(e => e.viewerRole === 'buyer') || [];
  return <main className="mx-auto max-w-5xl px-4 py-8 text-base text-slate-900 sm:px-7 sm:py-12">
    <Link className="font-semibold text-blue-700 underline" to="/quotes">Back to quotes</Link>
    <p className="mt-6 font-semibold text-blue-700">DocuScout · LightSpace</p>
    <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Your private orders</h1>
    <NativePilotNotice />
    {loading && <p role="status" className="mt-5">Checking your enrollment…</p>}
    {error && <div role="alert" className="mt-5 rounded-xl bg-amber-50 p-5"><h2 className="font-bold">Orders unavailable</h2><p className="mt-2">{error}</p><p className="mt-2">Real payment terms are unavailable. No payment can be made here.</p></div>}
    {workspace && <>
      {!workspace.enrollments.length && <p className="mt-6">No active pilot enrollment is assigned to this account. Contact your provider to arrange access.</p>}
      {buyerEnrollments.length > 0 && <form className="mt-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7" onSubmit={e => { e.preventDefault(); void submit(); }}>
        <h2 className="text-2xl font-bold">Start with your brief</h2><p className="mt-3 text-slate-600">Tell your assigned provider what the customer quote should cover. You will review the scope and native payment terms in separate steps.</p>
        <label htmlFor="pilot-enrollment" className="mt-5 block font-semibold">Enrolled customer</label>
        <select id="pilot-enrollment" className="mt-2 w-full rounded-xl border border-slate-300 p-3 text-base" value={enrollment} onChange={e => setEnrollment(e.target.value)} disabled={busy || !!submission.current} required><option value="">Choose your enrollment</option>{buyerEnrollments.map(e => <option key={e.id} value={e.id}>{e.customerName}</option>)}</select>
        <label htmlFor="project-brief" className="mt-5 block font-semibold">Private project brief</label><p id="brief-help" className="mt-2 text-slate-600">Include the requested work, quantities and constraints. Do not include passwords or sensitive personal data.</p>
        <textarea id="project-brief" aria-describedby="brief-help" className="mt-3 min-h-40 w-full rounded-xl border border-slate-300 p-3 text-base" minLength={10} maxLength={4000} required value={brief} onChange={e => setBrief(e.target.value)} disabled={busy || !!submission.current} />
        <button className={primary + ' mt-4'} disabled={busy || !enrollment || brief.trim().length < 10}>{submission.current ? 'Retry same brief' : 'Save private brief'}</button>
      </form>}
      <section aria-label="Existing orders" className="mt-8"><h2 className="text-2xl font-bold">Continue an order</h2><p className="mt-2 text-slate-600">Showing up to 25 recent orders per active enrollment. Each order is available only to its assigned buyer and provider.</p>
        {!workspace.orders.length && <p className="mt-4">No orders yet.</p>}
        <ul className="mt-4 space-y-4">{workspace.orders.map(o => <li key={o.id} className="rounded-xl border border-slate-200 bg-white p-5"><p className="font-semibold">{o.customerName} · {o.viewerRole}</p><p className="mt-2 whitespace-pre-wrap break-words">{o.brief}</p><Link className={secondary + ' mt-4'} to={`/lightspace/orders/${o.id}`}>Open order</Link></li>)}</ul>
      </section>
    </>}
  </main>;
}
