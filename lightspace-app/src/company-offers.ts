export type CompanyOffer = {
  id: string; provider: string; initials: string; title: string; category: string;
  buyer: string; outcome: string; price: string; sample: string; role: string;
  headline?: string; action?: string; availability?: string;
};

// These are real company identities. Every output linked here is a labeled sample.
export const companyOffers: CompanyOffer[] = [
  { id: 'land-review', provider: 'BirdEye Farm', initials: 'BF', title: 'BirdEye Farm land review', category: 'Land intelligence', buyer: 'Property stewards choosing what to investigate first', outcome: 'Use dated imagery and land evidence to identify questions for the next site review.', price: 'USD99 concept estimate · Unapproved', sample: 'Historical imagery example', role: '01 / Understand the land' },
  { id: 'pipesxyz-property-passport', provider: 'PipesXYZ', initials: 'PX', title: 'Property Data Passport', category: 'Property intelligence', buyer: 'Project teams working from scattered property records', outcome: 'Bring sources, quality checks and missing information into one traceable property record.', price: 'By proposal · Terms unset', sample: 'Fictional property passport', role: '02 / Organize the evidence' },
  { id: 'docuscout-project-record', provider: 'DocuScout', initials: 'DS', title: 'Project Scope & Delivery Record', category: 'Strategy', buyer: 'Stewards and providers agreeing the work', outcome: 'Keep the brief, revised quote, accepted scope and delivery review in one record.', price: 'By proposal · Software price unset', sample: 'Fictional project record', role: '03 / Agree and track the work' },
  { id: 'bidgrove-quote-pack', provider: 'Bidgrove', initials: 'BG', title: 'Bidgrove Quote Pack', category: 'Strategy', buyer: 'Providers with their own rates and measured quantities', headline: 'Good work deserves a clear quote.', outcome: 'Turn the job you’ve scoped and the rates you use into a quote that makes sense to the property owner.', price: 'Service fee unset', sample: 'Fictional quote pack', role: '04 / Prepare a clear quote', action: 'See a sample quote', availability: 'Preview only. Orders are not open.' },
  { id: 'canopy-product-listing-clarity', provider: 'Canopy Rankings', initials: 'CR', title: 'Product Listing Clarity Pack', category: 'Strategy', buyer: 'Farm shops, makers and suppliers selling physical products', outcome: 'Turn a qualifying Shopify or Amazon finding into a correction draft and editing checklist.', price: 'USD49 standalone reference · LightSpace price unset', sample: 'Fictional product listing pack', role: '05 / Support vendor growth' },
];
export const companyOfferIds = new Set(companyOffers.map(offer => offer.id));
export function showsIllustrativeSpecialists(collection: string | null, matched: boolean) {
  return collection === 'specialists' || (collection === null && matched);
}
export function companyOfferPath(id: string, propertyId: string, sample = false) {
  return `/services/${encodeURIComponent(id)}${sample ? '/sample' : ''}?property=${encodeURIComponent(propertyId)}`;
}
