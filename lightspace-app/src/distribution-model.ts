export type ProductId = 'birdeye' | 'pipesxyz' | 'docuscout' | 'bidgrove' | 'canopy';
export type Audience = 'unknown' | 'operator';
export type Placement = 'offer' | 'sample' | 'selector';
export type ProductPath = {
  id: ProductId; offerId: string; name: string; job: string; buyer: string;
  before: string; after: string; proof: string; samplePath: string;
  inputs: string[]; repeatValue: string; nextLabel: string; url: string;
  nextDetail: string; campaign: string;
};

// Owner-controlled destinations only. These are discovery links, never payment links.
export const productPaths: ProductPath[] = [
  { id: 'birdeye', offerId: 'land-review', name: 'BirdEye Farm', job: 'Prepare land evidence',
    buyer: 'Property stewards and land brokers with a boundary and a specific question.',
    before: 'A location and scattered observations.', after: 'Dated imagery evidence with its limits attached.',
    proof: 'Inspect two dated scene records from the original software. The synthetic Washington example is separate from your selected property.',
    samplePath: '/services/land-review/evidence', inputs: ['An authorized property boundary', 'The question or listing you are preparing', 'Source facts you can confirm'],
    repeatValue: 'Keep a project for each listing and revisit its evidence when the question or source dates change. Each imagery check has its own coverage limits.',
    nextLabel: 'Open BirdEye Land', url: 'https://birdeye-land.fly.dev/', campaign: 'lightspace-five-products-v1',
    nextDetail: 'The standalone tool checks a supplied boundary and prepares listing evidence. Its current eligibility, account and price terms apply there.' },
  { id: 'pipesxyz', offerId: 'pipesxyz-property-passport', name: 'PipesXYZ', job: 'Check recurring report data',
    buyer: 'Property and operations teams repeating a report from one CSV or Google Sheets source.',
    before: 'Rows that look ready until a bad value reaches the report.', after: 'A shared reporting record with source checks, corrections, reconciliation and buyer acceptance.',
    proof: 'The fictional property passport shows seven passing rows and one correction, with the original input receipts.',
    samplePath: '/services/pipesxyz-property-passport/sample', inputs: ['One authorized source with stable columns', 'The checks and destination you need', 'Reporting cadence and current preparation time'],
    repeatValue: 'Save checks, keep up to 12 local summaries and download manual calendar reminders. Recheck each new source before reuse; reminders do not run the checks.',
    nextLabel: 'Check report readiness', url: 'https://pipesxyz.fly.dev/report-readiness', campaign: 'lightspace-five-products-v1',
    nextDetail: 'Opens an editable time-value estimate, downloadable brief and own-source checker. The separate $500 Florida setup requires written scope approval and covers two reviewed cycles. Ongoing service needs a separate proposal; monthly billing is not active.' },
  { id: 'docuscout', offerId: 'docuscout-project-record', name: 'DocuScout', job: 'Keep scope and delivery aligned',
    buyer: 'Dealers and project teams revising quotes and reviewing delivery.',
    before: 'A changed brief and uncertainty about which quote was accepted.', after: 'One accepted version with the delivery and review attached.',
    proof: 'Follow the original sample from its first scope to accepted revision two, then inspect the delivery record.',
    samplePath: '/services/docuscout-project-record/sample', inputs: ['Your recurring quote volume', 'Time spent preparing and revising each quote', 'A defined approval and delivery process'],
    repeatValue: 'Reuse the same scope, version and review process for each job. A recurring commercial service still needs agreed terms and production readiness.',
    nextLabel: 'Explore the dealer workflow', url: 'https://lightspace-docuscout-demo.fly.dev/docuscout/', campaign: 'dealer-workflow',
    nextDetail: 'Opens DocuScout’s workflow demonstration and quoting-time calculator. Interest registration is separate from a subscription or restored production account.' },
  { id: 'bidgrove', offerId: 'bidgrove-quote-pack', name: 'Bidgrove', job: 'Turn your rates into a quote',
    buyer: 'Service operators with their own catalog, rates and confirmed quantities.',
    before: 'A job description and prices in separate files.', after: 'An itemized quote with a source row behind each price.',
    proof: 'Trace the fictional $820 work subtotal to four hours and two gate sets. Download the original quote and source trace.',
    samplePath: '/services/bidgrove-quote-pack/sample', inputs: ['Your authorized price list', 'Exact service or product identifiers', 'Confirmed whole quantities and exclusions'],
    repeatValue: 'Use the same supplied rates and validation process for the next job. Repeat-use interest does not activate paid access or set a LightSpace fee.',
    nextLabel: 'Try a quote in Bidgrove', url: 'https://bidgrove-pilot.fly.dev/?source=lightspace&campaign=own-rate-trial#estimate', campaign: 'lightspace-five-products-v1',
    nextDetail: 'Opens Bidgrove’s own-rate quote workspace. Review its scope and availability there. The sample work subtotal is not the software fee.' },
  { id: 'canopy', offerId: 'canopy-product-listing-clarity', name: 'Canopy Rankings', job: 'Clarify a product listing',
    buyer: 'Farm shops, makers and suppliers selling physical products online.',
    before: 'Repeated copy or missing information in a captured product page.', after: 'A correction draft and a checklist grounded in confirmed facts.',
    proof: 'Read the original fictional Amazon findings and editing pack. No live store was changed.',
    samplePath: '/services/canopy-product-listing-clarity/sample', inputs: ['A public Shopify page or authorized Amazon capture', 'Confirmed product facts', 'Authority to edit the listing'],
    repeatValue: 'Check another product or review the source after an edit. The existing eligible-page pack includes a follow-up static scan; it is not a monthly plan.',
    nextLabel: 'Check a product page', url: 'https://canopy-rankings.fly.dev/page-audit', campaign: 'lightspace-five-products-v1',
    nextDetail: 'Opens Canopy’s standalone Shopify audit. Amazon review is available separately. Any eligible paid pack uses Canopy’s own terms.' },
];

export function productForRoute(path: string) {
  const match = path.match(/^\/services\/([^/]+)(?:\/(sample|evidence))?\/?$/);
  return match ? productPaths.find(p => p.offerId === match[1]) : undefined;
}
export function audienceFor(search: string, hostname: string, saved = ''): Audience {
  const params = new URLSearchParams(search);
  return ['localhost', '127.0.0.1', '[::1]'].includes(hostname) || saved === 'operator' ||
    ['operator', 'fixture', 'test'].includes(params.get('audience') || '') ||
    /^(qa|test|fixture|smoke)([-_]|$)/.test(params.get('utm_source') || '') ? 'operator' : 'unknown';
}
export function productLink(id: ProductId, placement: Placement, audience: Audience, variant: 'main' | 'amazon' | 'passport' = 'main', propertyId = '') {
  const product = productPaths.find(p => p.id === id);
  if (!product) throw new Error('Unknown product');
  const url = new URL(variant === 'amazon' && id === 'canopy' ? 'https://canopy-rankings.fly.dev/amazon' :
    variant === 'passport' && id === 'pipesxyz' ? 'https://pipesxyz.fly.dev/lightspace' : product.url);
  url.searchParams.set('utm_source', audience === 'operator' ? 'qa-lightspace' : 'lightspace');
  url.searchParams.set('utm_medium', 'marketplace');
  url.searchParams.set('utm_campaign', audience === 'operator' ? `qa-${product.campaign}` : product.campaign);
  url.searchParams.set('utm_content', `${id}-${placement}`);
  if (audience === 'operator') {
    url.searchParams.set('audience', 'operator');
    if (id === 'pipesxyz') url.searchParams.set('traffic', 'operator');
  }
  // Only the pre-existing fictional passport route accepts project context.
  if (variant === 'passport' && id === 'pipesxyz' && ['cedar-grove','alpine-commons','fernwood','moss-house','rio-verde','lakehaven'].includes(propertyId)) url.searchParams.set('property', propertyId);
  return url.toString();
}
