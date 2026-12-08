import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { nativeOrderRequest, downloadNativeQuote, nativeAmount, type NativeOrderRecord, type QuoteSnapshot } from '../services/nativeOrders';
import { nativeQuoteMoney, nativeDate } from '../services/nativeQuoteDisplay';
import QuoteSummary from '../components/NativeQuoteSummary';
import NativeDeliveryExports from '../components/NativeDeliveryExports';
import NativeTermsReview from '../components/NativeTermsReview';
import { NativePilotNotice, primary, secondary } from '../components/NativeOrderShared';

function FirstOrder({ id }: { id: string }) {
  const [order, setOrder] = useState<NativeOrderRecord | null>(null), [candidates, setCandidates] = useState<QuoteSnapshot[]>([]);
  const [selected, setSelected] = useState(''), [validity, setValidity] = useState('24');
  const [confirmed, setConfirmed] = useState(false), [tokenConsent, setTokenConsent] = useState(false);
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [now, setNow] = useState(Date.now());
  const sequence = useRef(0), locked = useRef(false);
  const load = useCallback(async () => {
    const current = ++sequence.current;
    setConfirmed(false); setTokenConsent(false);
    try {
      const next = await nativeOrderRequest<NativeOrderRecord>(id);
      const quotes = next.viewerRole === 'provider' && !next.scopeAcceptedAt ? (await nativeOrderRequest<{ quotes: QuoteSnapshot[] }>(id, '/issue-quotes')).quotes : [];
      if (current !== sequence.current) return false;
      setOrder(next); setCandidates(quotes); setConfirmed(false); setTokenConsent(false); setError(''); return true;
    } catch (e) {
      if (current === sequence.current) { setOrder(null); setCandidates([]); setError(e instanceof Error ? e.message : 'Order verification failed.'); }
      return false;
    } finally { if (current === sequence.current) setLoading(false); }
  }, [id]);
  const invalidate = useCallback(() => { ++sequence.current; }, []);
  useEffect(() => { void load(); return invalidate; }, [load, invalidate]);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  useEffect(() => { setConfirmed(false); setTokenConsent(false); }, [selected, validity, order?.scopeHash, order?.termsHash]);
  async function act(action: () => Promise<unknown>, success: string) {
    if (locked.current) return;
    locked.current = true; setBusy(true); setError(''); setNotice('');
    try { await action(); if (await load()) setNotice(success); }
    catch (e) { await load(); setError(e instanceof Error ? e.message : 'This action could not be verified.'); }
    finally { locked.current = false; setBusy(false); }
  }
  const buyer = order?.viewerRole === 'buyer', proposal = candidates.find(q => q.quoteId === selected);
  const scopeExpired = !!order?.quoteExpiresAt && Date.parse(order.quoteExpiresAt) <= now && !order.scopeAcceptedAt;
  const termsExpired = !!order?.terms && Date.parse(order.terms.expiresAt) <= now && !order.termsAcceptedAt;
  const held = !!(order?.fulfillmentHold || order?.refundRequestedAt || order?.scopeReviewRequired);
  const releaseReady = !!order && !held && order.paymentState === 'paid' && order.sellerSettlement?.status === 'settled';
  const title = !order ? 'Order unavailable' : order.deliveredAt ? 'Your quote is delivered' : held ? 'Your order needs review' : !order.scope ? 'Your brief is saved' : !order.scopeAcceptedAt ? 'Review the proposed scope' : !order.termsAcceptedAt ? 'Review native payment terms' : 'Track payment and delivery';
  return <main className="mx-auto max-w-6xl px-4 py-8 text-base text-slate-900 sm:px-7 sm:py-12">
    <Link to="/lightspace/orders" className="font-semibold text-blue-700 underline">All private orders</Link>
    <div className="mt-6 flex flex-wrap items-start justify-between gap-4"><div><p className="font-semibold text-blue-700">DocuScout · LightSpace order</p><h1 className="mt-2 text-3xl font-bold sm:text-4xl">{loading ? 'Opening your order' : title}</h1></div><button className={secondary} disabled={busy || loading} onClick={() => { setLoading(true); setNotice(''); void load(); }}>Refresh order</button></div>
    <NativePilotNotice />
    {error && <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-red-900">{error}</p>}
    {notice && <p role="status" className="mt-5 rounded-xl bg-emerald-50 p-4 text-emerald-900">{notice}</p>}
    {order && <>
      <ol aria-label="Order progress" className="mt-7 grid gap-3 sm:grid-cols-4">{[['1. Private brief', true], ['2. Scope accepted', !!order.scopeAcceptedAt], ['3. Token terms accepted', !!order.termsAcceptedAt], ['4. Delivered', !!order.deliveredAt]].map(([label, complete]) => <li key={String(label)} className={`rounded-xl border p-4 ${complete ? 'border-blue-200 bg-blue-50' : 'border-slate-200 bg-white'}`}><p className="font-semibold">{label}</p><p className="mt-1">{complete ? 'Saved' : 'Not completed'}</p></li>)}</ol>
      <section aria-label="Private project brief" className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7"><h2 className="text-xl font-bold">Private project brief</h2><p className="mt-3 whitespace-pre-wrap break-words">{order.brief}</p></section>
      {held && <section role="status" className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-5"><h2 className="text-xl font-bold">Order on hold</h2><p className="mt-2">{order.refundRequestedAt ? 'A refund was requested. Delivery and downloads are paused.' : order.scopeReviewRequired ? 'The original quote changed after issue. Your provider must review the scope before you continue.' : 'Payment, refund or settlement evidence needs review. Delivery and downloads are paused.'}</p>{order.fulfillmentHold && <p className="mt-2 break-words">Recorded reason: {order.fulfillmentHold}</p>}</section>}
      <div className="mt-7 grid items-start gap-6 lg:grid-cols-2">
        <div className="min-w-0 space-y-6">
          {order.scope ? <QuoteSummary title={order.scopeAcceptedAt ? 'Accepted original quote' : 'Proposed original quote'} quote={order.scope} /> : <section className="rounded-2xl border border-slate-200 bg-white p-6"><h2 className="text-xl font-bold">Waiting for an approved quote</h2><p className="mt-3">Your provider will select an internally approved quote for this customer. You can review every saved line and total before accepting.</p></section>}
          {!buyer && !order.scopeAcceptedAt && <form className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7" onSubmit={e => { e.preventDefault(); if (proposal && confirmed) void act(() => nativeOrderRequest(id, '/issue', { quoteId: proposal.quoteId, versionId: proposal.versionId, expiresAt: new Date(Date.now() + Number(validity) * 3600000).toISOString() }), 'The original quote is ready for buyer review.'); }}>
            <h2 className="text-xl font-bold">Choose the original quote</h2><p className="mt-3 text-slate-600">Use an approved quote for this enrolled customer, with up to ten lines. Prepare it in <Link className="font-semibold text-blue-700 underline" to="/quotes">Quotes</Link>, then refresh this order.</p>
            <label htmlFor="original-quote" className="mt-4 block font-semibold">Approved original quote</label><select id="original-quote" className="mt-2 w-full min-w-0 rounded-xl border border-slate-300 p-3 text-base" value={selected} onChange={e => setSelected(e.target.value)} disabled={busy}><option value="">Choose an approved quote</option>{candidates.map(q => <option key={q.quoteId} value={q.quoteId}>{q.customerCopy.quoteNumber} · {nativeQuoteMoney(q.customerCopy.total, q.customerCopy.currency)}</option>)}</select>
            {!candidates.length && <p className="mt-3">No eligible approved quote is available.</p>}
            <label htmlFor="quote-validity" className="mt-4 block font-semibold">Buyer review window</label><select id="quote-validity" className="mt-2 w-full rounded-xl border border-slate-300 p-3 text-base" value={validity} onChange={e => setValidity(e.target.value)} disabled={busy}><option value="24">24 hours</option><option value="72">72 hours</option><option value="168">7 days</option></select>
            {proposal && <div className="mt-5"><QuoteSummary title="Selected original quote" quote={proposal} /></div>}
            <label className="mt-5 flex items-start gap-3"><input className="mt-1" type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} disabled={busy || !proposal} /><span>I reviewed this original quote and the project brief. Send this version for buyer acceptance.</span></label>
            <button className={primary + ' mt-5'} disabled={busy || !proposal || !confirmed}>Send scope for review</button>
          </form>}
          {order.scope && <section aria-label="Scope acceptance" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7"><h2 className="text-xl font-bold">Scope acceptance</h2>{order.scopeAcceptedAt ? <p className="mt-3">Accepted {nativeDate(order.scopeAcceptedAt)}. This scope remains on record.</p> : <><p className="mt-3">Review the brief, customer, version, each line and all totals above. Catalog prices describe the output. Native payment terms are reviewed separately.</p>{order.quoteExpiresAt && <p className="mt-3">Review by {nativeDate(order.quoteExpiresAt)}.</p>}{scopeExpired && <p role="status" className="mt-3 font-semibold">This quote expired. Ask your provider to issue a current scope for review.</p>}{buyer ? <form onSubmit={e => { e.preventDefault(); if (confirmed) void act(() => nativeOrderRequest(id, '/accept-scope', { scopeHash: order.scopeHash, confirm: true }), 'Scope accepted. Review token terms separately.'); }}><label className="mt-5 flex items-start gap-3"><input type="checkbox" className="mt-1" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} disabled={busy || held || scopeExpired} /><span>I reviewed and accept this original quote and project scope.</span></label><button className={primary + ' mt-5'} disabled={busy || held || scopeExpired || !confirmed}>Accept original scope</button></form> : <p className="mt-4">Waiting for the assigned buyer to accept.</p>}</>}</section>}
        </div>
        <div className="min-w-0 space-y-6">
          <section aria-label="Native payment review" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7"><h2 className="text-2xl font-bold">Native payment review</h2>
            {!order.scopeAcceptedAt ? <p className="mt-3">Accept the original scope first. Payment consent is a separate decision.</p> : !order.terms ? <><p className="mt-3">No token terms are attached to this order yet.</p>{buyer && <button className={primary + ' mt-5'} disabled={busy || held} onClick={() => void act(() => nativeOrderRequest(id, '/terms', {}), 'Fictional terms loaded for separate review.')}>Review fictional token terms</button>}</> : <>
              <NativeTermsReview terms={order.terms} hash={order.termsHash || ''} />
              {order.termsAcceptedAt ? <p className="mt-5 font-semibold">Token terms accepted {nativeDate(order.termsAcceptedAt)}.</p> : <>{termsExpired && <p role="status" className="mt-5 font-semibold">Token terms expired. A new reviewed order is required.</p>}{buyer ? <form onSubmit={e => { e.preventDefault(); if (tokenConsent) void act(() => nativeOrderRequest(id, '/accept-terms', { termsHash: order.termsHash, confirm: true }), 'Separate token consent is saved. Payment is still independently verified.'); }}><label className="mt-5 flex items-start gap-3"><input type="checkbox" className="mt-1" checked={tokenConsent} onChange={e => setTokenConsent(e.target.checked)} disabled={busy || held || termsExpired} /><span>I separately accept these exact fictional native token terms, including the asset, network, payer, recipients and amounts.</span></label><button className={primary + ' mt-5'} disabled={busy || held || termsExpired || !tokenConsent}>Accept fictional token terms</button></form> : <p className="mt-5">Waiting for the assigned buyer to review these terms.</p>}</>}
            </>}
          </section>
          <section aria-label="Verified payment status" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7"><h2 className="text-2xl font-bold">Payment and delivery</h2><p className="mt-3">Saved canonical observations are shown below. Check status to read the provider again. Delivery and each download also require fresh server verification.</p>
            <dl className="mt-5 space-y-3">{[['Order payment state', order.paymentState], ['Provider payment status', order.payment?.status || 'Not observed'], ['Finality', order.payment?.finality || 'Not observed'], ['Seller settlement', order.sellerSettlement?.status || 'Not observed']].map(([label, value]) => <div key={label}><dt className="font-semibold">{label}</dt><dd data-payment-state className="mt-1 break-words">{value}</dd></div>)}</dl>
            {order.payment && order.terms && <dl className="mt-5 space-y-3 border-t border-slate-200 pt-5">{[['Received', order.payment.receivedAtomic], ['Refunded', order.payment.cumulativeRefundedAtomic], ['Seller received', order.sellerSettlement?.sellerReceivedAtomic || '0'], ['Platform received', order.sellerSettlement?.platformReceivedAtomic || '0']].map(([label, amount]) => <div key={label}><dt className="font-semibold">{label}</dt><dd className="mt-1 break-all">{nativeAmount(amount, order.terms!.asset.decimals)} token units<br />{amount} atomic units</dd></div>)}<div><dt className="font-semibold">Last payment observation</dt><dd className="mt-1">{nativeDate(order.payment.observedAt)}</dd></div></dl>}
            {order.termsAcceptedAt && <button className={secondary + ' mt-5'} disabled={busy} onClick={() => void act(() => nativeOrderRequest(id, '/reconcile', {}), 'Canonical payment status checked.')}>Check payment status</button>}
            {!releaseReady && <p className="mt-5">Delivery is blocked until canonical payment and seller settlement pass verification with no hold.</p>}
            {order.deliveredAt ? <div className="mt-6 border-t border-slate-200 pt-5"><p className="font-semibold">Delivered {nativeDate(order.deliveredAt)}.</p>{buyer && <button className={primary + ' mt-4'} disabled={busy || !releaseReady} onClick={() => void act(() => downloadNativeQuote(id, false), 'Your original quote download is ready.')}>Download original quote</button>}{buyer && <NativeDeliveryExports id={id} corrected={false} disabled={busy || !releaseReady} act={act} />}<p className="mt-4"><Link className="font-semibold text-blue-700 underline" to={`/lightspace/orders/${id}/correction`}>View included correction</Link></p></div> : !buyer && <button className={primary + ' mt-5'} disabled={busy || !releaseReady} onClick={() => void act(() => nativeOrderRequest(id, '/deliver', { confirm: true }), 'The original quote has been delivered.')}>Deliver original quote</button>}
          </section>
        </div>
      </div>
    </>}
  </main>;
}
export default function NativeFirstOrder() { const { orderId = '' } = useParams(); return <FirstOrder key={orderId} id={orderId} />; }
