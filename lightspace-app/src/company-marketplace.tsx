import { Link } from 'react-router-dom';
import { Arrow } from './components';
import { companyOfferPath, companyOffers, type CompanyOffer } from './company-offers';

export function CompanyOfferGrid({ propertyId, offers = companyOffers }: { propertyId: string; offers?: CompanyOffer[] }) {
  return <div className="company-offer-grid">{offers.map(offer => <article className={`company-offer panel ${offer.id === 'land-review' ? 'company-offer-land' : ''}`} key={offer.id}>
    <div className="company-offer-brand"><span className="company-monogram">{offer.initials}</span><div><p className="eyebrow">{offer.role}</p><strong>{offer.provider}</strong></div></div>
    <h2>{offer.title}</h2><p className="company-buyer">{offer.headline || `For ${offer.buyer.charAt(0).toLowerCase() + offer.buyer.slice(1)}.`}</p><p>{offer.outcome}</p>
    <div className="company-offer-bottom"><p className="company-price">{offer.price}</p><p className="fine-print">{offer.availability || `${offer.sample} · Live orders closed`}</p><Link className="button secondary full" to={companyOfferPath(offer.id, propertyId)}>{offer.action || `Explore ${offer.provider}`}<Arrow /></Link></div>
  </article>)}</div>;
}

export function CompanyReturn({ propertyId }: { propertyId: string }) {
  return <div className="company-return"><Link className="text-link" to={`/marketplace?property=${propertyId}`}>All five company offers<Arrow /></Link><Link className="text-link" to={`/properties/${propertyId}`}>Return to the property<Arrow /></Link><Link className="text-link" to={`/tour?property=${propertyId}`}>Investor tour<Arrow /></Link></div>;
}
