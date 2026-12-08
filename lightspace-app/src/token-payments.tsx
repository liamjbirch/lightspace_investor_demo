import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Arrow, Badge, PageTitle } from './components';
import { useDemo } from './state';
import { properties } from './data';
import type { WorkRequest } from './marketplace-model';
import { tokenPaymentKey } from './token-payment-model';

export function PlatformPaymentNote() {
  return <div className="platform-payment-note">
    <p className="eyebrow">LightSpace platform payments</p>
    <h3>Platform-specific crypto.</h3>
    <p>Platform-token amount: <strong>To be defined</strong>.</p>
    <p className="fine-print">Illustrative only. No token name, network or exchange rate is set. Reference estimates are not token prices. No wallet connects and no funds move.</p>
  </div>;
}

export function TokenPaymentFlow({ request }: { request: WorkRequest }) {
  const { state, recordTokenSimulation } = useDemo();
  const [review, setReview] = useState(false);
  const [consent, setConsent] = useState(false);
  const key = tokenPaymentKey(request);
  if (!key || !request.accepted) return null;
  const receipt = state.tokenPayments[key];
  const quote = request.accepted.quote;
  const p = properties.find(p => p.id === request.propertyId)!;
  return <section className="panel token-payment-flow" aria-label="Illustrative platform-token payment">
    <div className="token-payment-heading"><p className="eyebrow">Platform-token payment / simulation</p><Badge>{receipt ? 'Simulation recorded' : 'No transfer initiated'}</Badge></div>
    <h2>{receipt ? 'Payment walkthrough recorded.' : review ? 'Review the platform-token payment.' : 'A payment step tied to the agreed work.'}</h2>
    <p>{p.name} · {quote.provider} · Accepted quote revision {quote.revision}</p>
    <div className="token-payment-steps" aria-label="Payment walkthrough progress"><span>1 Scope accepted</span><span>2 Review token payment</span><span>3 Record simulation</span></div>
    <PlatformPaymentNote />
    {receipt ? <div role="status">
      <h3>Simulation complete. No settlement occurred.</h3>
      <p>This browser recorded the walkthrough for this exact accepted quote. No token was transferred, held, refunded or paid to a provider. The server's payment status is unchanged.</p>
      <p className="fine-print">Saved in this browser's demo workspace. Reset clears this simulation. The sample delivery and review remain separate steps.</p>
      <button className="button secondary" onClick={()=>document.getElementById("specialist-delivery")?.scrollIntoView({block:"start"})}>Continue to sample delivery <Arrow /></button>
    </div> : review ? <>
      <details><summary>Accepted scope for this payment preview</summary><p className="preserve-lines">{quote.scope}</p></details>
      <p>Token amount, network fees, refunds and provider settlement terms must be defined before a real transaction can be offered.</p>
      <label className="checkbox-label"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} /><span>I understand this records a demo step only. It does not authorize or confirm a crypto transfer.</span></label>
      <div className="button-row"><button className="button secondary" onClick={()=>{setReview(false);setConsent(false);}}>Back to summary</button><button className="button primary" disabled={!consent} onClick={()=>recordTokenSimulation(request.id)}>Simulate platform-token payment <Arrow /></button></div>
    </> : <button className="button primary" onClick={()=>setReview(true)}>Review token payment <Arrow /></button>}
  </section>;
}

export function PlatformPayments() {
  const { state } = useDemo();
  const p = properties.find(p=>p.id===state.activePropertyId) || properties[0];
  const accepted = state.workRequests.filter(r=>r.accepted && r.propertyId===p.id);
  return <div className="container payment-explainer">
    <Link className="back-link" to="/">← Back to the world</Link>
    <PageTitle eyebrow="LightSpace / platform payments" title="Keep payment connected to the work." description="LightSpace's payment direction is its own platform-specific crypto. This walkthrough shows the intended experience while the payment specification is still to be defined." />
    <div className="panel"><PlatformPaymentNote /><div className="token-payment-steps"><span>Agree the scope</span><span>Review the token payment</span><span>Track delivery and review</span></div>
    <p>Accept a demo quote to explore its payment preview. This simulation never creates a wallet, transfer, balance or settlement record.</p>
    {accepted.length ? accepted.map(r=><Link className="button primary" key={r.id} to={`/work-requests/${encodeURIComponent(r.id)}`}>Open accepted work for {p.name} <Arrow /></Link>) : <Link className="button primary" to={`/services/land-review?property=${p.id}`}>Start with BirdEye Farm <Arrow /></Link>}
    </div>
  </div>;
}
