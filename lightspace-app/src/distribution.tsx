import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { Arrow, PageTitle } from './components';
import { properties } from './data';
import { useDemo } from './state';
import { audienceFor, productForRoute, productLink, productPaths, type Placement, type ProductPath } from './distribution-model';

let operatorSession = false;
export function useDistributionAudience() {
  const location = useLocation();
  let saved = '';
  try { saved = sessionStorage.getItem('lightspace-growth-audience') || ''; } catch { /* Storage is optional. */ }
  const audience = audienceFor(location.search, window.location.hostname, operatorSession ? 'operator' : saved);
  if (audience === 'operator') operatorSession = true;
  useEffect(() => {
    if (audience === 'operator') try { sessionStorage.setItem('lightspace-growth-audience', audience); } catch { /* Explicit URL labels still apply. */ }
  }, [audience]);
  return audience;
}

export function ProductAction({product, placement, variant = 'main', propertyId = '', label}: {product: ProductPath; placement: Placement; variant?: 'main' | 'amazon' | 'passport'; propertyId?: string; label?: string}) {
  const audience = useDistributionAudience();
  return <a className="button secondary" href={productLink(product.id, placement, audience, variant, propertyId)} target="_blank" rel="noopener noreferrer">{label || product.nextLabel}<Arrow up /></a>;
}

function NextStep({ product, propertyId, placement }: {product: ProductPath; propertyId: string; placement: Placement}) {
  const property = properties.find(p => p.id === propertyId) || properties[0];
  return <section className="panel distribution-next" aria-label={`Continue with ${product.name}`}>
    <div><p className="eyebrow">Put the example to work / {product.name}</p><h2>{product.job}</h2><p>{product.buyer}</p>
      <div className="distribution-proof"><div><strong>Start with</strong><p>{product.before}</p></div><div><strong>Work toward</strong><p>{product.after}</p></div></div>
      <p>{product.proof}</p>{placement !== 'sample' && <Link className="text-link" to={`${product.samplePath}?property=${property.id}`}>Inspect the original sample<Arrow /></Link>}
    </div>
    <div><h3>Bring these inputs</h3><ul>{product.inputs.map(input => <li key={input}>{input}</li>)}</ul><h3>When the work repeats</h3><p>{product.repeatValue}</p>
      <ProductAction product={product} placement={placement}/>
      {product.id === 'canopy' && <p><ProductAction product={product} placement={placement} variant="amazon" label="Review an Amazon listing"/></p>}
      <p className="fine-print">{product.nextDetail}</p><p className="fine-print">Opens a separate product tab. Your {property.name} walkthrough stays here. No brief, property data or sample files are sent. No LightSpace purchase or subscription is created.</p>
    </div>
  </section>;
}

export function DistributionNextStep() {
  const location = useLocation();
  const [params] = useSearchParams();
  const {state} = useDemo();
  // Capture the operator marker on every route before a visitor navigates internally.
  useDistributionAudience();
  const product = productForRoute(location.pathname);
  if (!product) return null;
  return <div className="container distribution-section"><NextStep product={product} propertyId={params.get('property') || state.activePropertyId} placement={/\/(sample|evidence)\/?$/.test(location.pathname) ? 'sample' : 'offer'}/><Link className="text-link" to={`/choose-tools?property=${state.activePropertyId}`}>Compare by the job you need done<Arrow/></Link></div>;
}

export function ProductSelector() {
  const [params, setParams] = useSearchParams();
  const {state} = useDemo();
  const [copied, setCopied] = useState('');
  const p = properties.find(p => p.id === (params.get('property') || state.activePropertyId)) || properties[0];
  const selected = productPaths.find(product => product.id === params.get('tool'));
  const audience = useDistributionAudience();
  async function copySelection() {
    const url = new URL('/choose-tools', 'https://lightspace-docuscout-demo.fly.dev');
    url.searchParams.set('property', p.id);
    if (selected) url.searchParams.set('tool', selected.id);
    if (audience === 'operator') url.searchParams.set('audience', 'operator');
    try { await navigator.clipboard.writeText(url.toString()); setCopied('Selection link copied.'); }
    catch { setCopied(`Copy this link: ${url.toString()}`); }
  }
  return <div className="container distribution-selector"><Link className="back-link" to={`/marketplace?property=${p.id}`}>← All five company offers</Link>
    <PageTitle eyebrow="Choose useful work" title="What needs to move forward?" description="Choose the job, inspect the evidence, then try the relevant product. Each tool keeps its own scope and terms."/>
    <p>Walkthrough property: <strong>{p.name}</strong>. This selection does not assess the property or engage a provider.</p>
    <div className="distribution-choices" aria-label="Choose your next job">{productPaths.map(product => <button className={`panel ${selected?.id === product.id ? 'selected' : ''}`} aria-pressed={selected?.id === product.id} key={product.id} onClick={() => { const next = new URLSearchParams({property:p.id,tool:product.id}); if(audience==='operator') next.set('audience','operator'); setParams(next); setCopied(''); }}><strong>{product.job}</strong><span>{product.name}</span></button>)}</div>
    {selected ? <><NextStep product={selected} propertyId={p.id} placement="selector"/><button className="button secondary" onClick={() => void copySelection()}>Copy this selection link</button><p role="status" className="fine-print distribution-copy">{copied}</p></> : <div className="panel"><h2>Start with the outcome you need.</h2><p>The options above show who each product fits, what to bring and a sample you can inspect before sharing your own inputs.</p></div>}
    <p className="fine-print">LightSpace orders and native payments remain closed. Repeat-use opportunities describe workflows, not available LightSpace subscriptions.</p>
  </div>;
}
