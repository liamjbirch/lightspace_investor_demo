import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Download, RefreshCw } from 'lucide-react';
import { nativeOrderRequest, downloadNativeQuote, type NativeOrderRecord, type Correction, type QuoteSnapshot } from '../services/nativeOrders';
import { nativeQuoteMoney as money } from '../services/nativeQuoteDisplay';
import NativeDeliveryExports from '../components/NativeDeliveryExports';
import QuoteSummary from '../components/NativeQuoteSummary';

const button = 'inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3 font-semibold text-white disabled:opacity-40 disabled:cursor-not-allowed hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700';
const secondary = 'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 font-semibold text-slate-800 disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700';
const date = (value: string) => new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });


function OrderDetail({ id }: { id: string }) {
  const [order, setOrder] = useState<NativeOrderRecord | null>(null), [correction, setCorrection] = useState<Correction | null>(null);
  const [candidates, setCandidates] = useState<QuoteSnapshot[]>([]), [selected, setSelected] = useState('');
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [request, setRequest] = useState(''), [confirmed, setConfirmed] = useState(false);
  const requestKey = useRef(crypto.randomUUID()), sequence = useRef(0);
  const load = useCallback(async () => {
    const current = ++sequence.current;
    try {
      const [next, amendment] = await Promise.all([
        nativeOrderRequest<NativeOrderRecord>(id), nativeOrderRequest<{ correction: Correction | null }>(id, '/correction'),
      ]);
      const quotes = next.viewerRole === 'provider' && amendment.correction && !amendment.correction.acceptedAt
        ? (await nativeOrderRequest<{ quotes: QuoteSnapshot[] }>(id, '/correction-quotes')).quotes : [];
      if (current !== sequence.current) return;
      setOrder(next); setCorrection(amendment.correction); setCandidates(quotes); setConfirmed(false); setError('');
    } catch (e) {
      if (current !== sequence.current) return;
      setOrder(null); setCorrection(null); setCandidates([]);
      setError(e instanceof Error ? e.message : 'Unable to verify this order.');
    } finally { if (current === sequence.current) setLoading(false); }
  }, [id]);
  const invalidate = useCallback(() => { ++sequence.current; }, []);
  useEffect(() => { void load(); return invalidate; }, [load, invalidate]);
  useEffect(() => { setConfirmed(false); }, [correction?.scopeHash, selected]);
  async function act(action: () => Promise<unknown>, success: string) {
    setBusy(true); setError(''); setNotice('');
    try { await action(); await load(); setNotice(success); }
    catch (e) { await load(); setError(e instanceof Error ? e.message : 'The action could not be verified.'); }
    finally { setBusy(false); }
  }
  const buyer = order?.viewerRole === 'buyer';
  const held = !!(order?.fulfillmentHold || order?.refundRequestedAt || correction?.fulfillmentHold || (order && order.paymentState !== 'paid'));
  const proposal = candidates.find(q => q.quoteId === selected);
  const title = correction?.deliveredAt ? 'Your corrected quote is ready' : correction?.acceptedAt ? 'Correction accepted' : correction?.scope ? 'Review your correction' : correction ? 'Correction requested' : 'Your delivered quote';
  return <main className="mx-auto max-w-6xl px-4 py-8 sm:px-7 sm:py-12 text-slate-900">
    <Link to={`/lightspace/orders/${id}`} className="inline-flex items-center gap-2 text-base font-semibold text-slate-600"><ArrowLeft size={16} /> Back to order</Link>
    <div className="mt-6 flex flex-wrap items-start justify-between gap-4">
      <div><p className="text-base font-semibold uppercase tracking-widest text-blue-700">DocuScout · LightSpace order</p><h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">{loading ? 'Opening your order' : order ? title : 'Order unavailable'}</h1></div>
      <button type="button" className={secondary} disabled={busy || loading} onClick={() => { setLoading(true); void load(); }}><RefreshCw size={16} /> Refresh order</button>
    </div>
    {error && <div role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-red-900">{error}</div>}
    {notice && <p role="status" className="mt-5 rounded-xl bg-emerald-50 p-4 text-emerald-900">{notice}</p>}
    {loading && <p role="status" className="mt-6">Checking your saved order…</p>}
    {order && <>
      {order.environment === 'local_fixture' && <p className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-base text-amber-950">Fictional local pilot. No tokens or money move.</p>}
      <p className="mt-5 max-w-3xl text-slate-600">One correction is included in your original scope. Your original quote and payment stay on record. There is no additional charge.</p>
      <details className="mt-4 rounded-xl border border-slate-200 bg-white p-4"><summary className="cursor-pointer font-semibold">Original project brief</summary><p className="mt-3 whitespace-pre-wrap break-words text-base text-slate-700">{order.brief}</p></details>
      {held && <div role="status" className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-5"><h2 className="font-bold">Order on hold</h2><p className="mt-2 text-base">{order.refundRequestedAt ? 'A refund has been requested. Correction delivery and downloads are paused.' : 'The order needs a payment or scope review before work can be released.'}</p></div>}
      <div className="mt-7 grid gap-5 lg:grid-cols-2">
        {order.scope && <QuoteSummary title="Original accepted quote" quote={order.scope} />}
        {correction?.scope ? <QuoteSummary title={correction.deliveredAt ? 'Delivered correction' : correction.acceptedAt ? 'Accepted correction' : 'Proposed correction'} quote={correction.scope.correctedQuote} /> : <section className="rounded-2xl border border-slate-200 bg-slate-50 p-6"><h2 className="text-xl font-bold">One included correction</h2><p className="mt-3 text-slate-600">A correction stays within the original project scope. You will review the amended quote before it is delivered.</p>{order.correctionRequestClosesAt && <p className="mt-4 text-base">Request by {date(order.correctionRequestClosesAt)}.</p>}</section>}
      </div>
      <section aria-label="Correction actions" className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
        {correction && <div className="mb-6"><h2 className="font-bold">Requested change</h2><p className="mt-2 whitespace-pre-wrap break-words text-slate-700">{correction.request}</p><p className="mt-2 text-base text-slate-500">Requested {date(correction.requestedAt)}</p></div>}
        {!order.deliveredAt && <p>The original output must be delivered before a correction can be requested.</p>}
        {buyer && !correction && order.deliveredAt && !order.correctionRequestAvailable && <p role="status">The seven-day correction request window has ended. Your original quote remains on record.</p>}
        {buyer && !correction && order.deliveredAt && order.correctionRequestAvailable && !held && <form onSubmit={e => { e.preventDefault(); void act(() => nativeOrderRequest(id, '/correction-request', { requestKey: requestKey.current, request: request.trim(), confirm: true }), 'Your correction request is saved.'); }}>
          <label htmlFor="correction-request" className="block font-bold">What needs correcting?</label>
          <p className="mt-2 text-base text-slate-600">Describe the change within the original scope. Do not include passwords or sensitive personal data.</p>
          <textarea id="correction-request" className="mt-3 min-h-32 w-full rounded-xl border border-slate-300 p-3 focus:border-blue-700" minLength={10} maxLength={2000} value={request} onChange={e => setRequest(e.target.value)} required disabled={busy} />
          <button className={button + ' mt-4'} disabled={busy || request.trim().length < 10}>Request included correction</button>
        </form>}
        {!buyer && !correction && <p>The buyer has not requested a correction.</p>}
        {!buyer && correction && !correction.acceptedAt && !held && <form onSubmit={e => { e.preventDefault(); if (proposal) void act(() => nativeOrderRequest(id, '/correction-proposal', { quoteId: proposal.quoteId, versionId: proposal.versionId, withinOriginalScope: true }), 'The correction is ready for buyer review.'); }}>
          <h2 className="font-bold">Prepare the amended quote</h2><p className="mt-2 text-base text-slate-600">Create and internally approve a separate quote for {order.scope?.customerCopy.customerName} in <Link className="font-semibold text-blue-700 underline" to="/quotes">Quotes</Link>, then refresh this order. Keep the original paid quote unchanged.</p>
          <label htmlFor="corrected-quote" className="mt-4 block text-base font-semibold">Approved quote for this customer</label>
          <select id="corrected-quote" value={selected} onChange={e => setSelected(e.target.value)} disabled={busy} className="mt-2 w-full min-w-0 rounded-xl border border-slate-300 p-3"><option value="">Choose an approved quote</option>{candidates.map(q => <option key={q.quoteId} value={q.quoteId}>{q.customerCopy.quoteNumber} · {money(q.customerCopy.total, q.customerCopy.currency)}</option>)}</select>
          {!candidates.length && <p className="mt-2 text-base text-slate-600">No eligible approved quote is available yet. Use the same customer and at most ten lines.</p>}
          <label className="mt-4 flex items-start gap-3 text-base"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} disabled={busy || !proposal} className="mt-1" />This correction stays within the original scope and adds no charge.</label>
          <button className={button + ' mt-4'} disabled={busy || !proposal || !confirmed}>Send correction for review</button>
        </form>}
        {buyer && correction && !correction.scope && !held && <p>Your provider is preparing the amended quote. Refresh this order to check for an update.</p>}
        {buyer && correction?.scope && !correction.acceptedAt && !held && <form onSubmit={e => { e.preventDefault(); void act(() => nativeOrderRequest(id, '/accept-correction', { scopeHash: correction.scopeHash, confirm: true }), 'You accepted this correction. Your provider can now deliver it.'); }}>
          <label className="flex items-start gap-3"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} disabled={busy} className="mt-1" /><span>I have reviewed the original and amended quote. I accept this correction at no additional charge.</span></label>
          <button className={button + ' mt-5'} disabled={busy || !confirmed}>Accept this correction</button>
        </form>}
        {correction?.acceptedAt && !correction.deliveredAt && !held && <div><p className="flex items-start gap-2 font-semibold text-emerald-800"><CheckCircle2 size={20} /> Accepted {date(correction.acceptedAt)}</p>{buyer ? <p className="mt-3 text-slate-600">Your provider will release the corrected output after the final order check.</p> : <button className={button + ' mt-5'} disabled={busy} onClick={() => void act(() => nativeOrderRequest(id, '/deliver-correction', { confirm: true }), 'The corrected quote has been delivered.')}>Deliver corrected quote</button>}</div>}
        {correction?.deliveredAt && <p className="flex items-start gap-2 font-semibold text-emerald-800"><CheckCircle2 size={20} /> Correction delivered {date(correction.deliveredAt)}</p>}
        {buyer && order.deliveredAt && <div className="mt-6 flex flex-wrap gap-3 border-t border-slate-200 pt-5">{correction?.deliveredAt && <button className={button} disabled={busy || held} onClick={() => void act(() => downloadNativeQuote(id, true), 'Your corrected quote download is ready.')}><Download size={17} /> Download corrected quote</button>}<button className={secondary} disabled={busy || held} onClick={() => void act(() => downloadNativeQuote(id, false), 'Your original quote download is ready.')}><Download size={17} /> Download original quote</button></div>}
        {buyer && order.deliveredAt && <NativeDeliveryExports id={id} corrected={false} disabled={busy || held} act={act} />}
        {buyer && correction?.deliveredAt && <NativeDeliveryExports id={id} corrected disabled={busy || held} act={act} />}
      </section>
    </>}
  </main>;
}
export default function NativeOrder() {
  const { orderId = '' } = useParams();
  return <OrderDetail key={orderId} id={orderId} />;
}
