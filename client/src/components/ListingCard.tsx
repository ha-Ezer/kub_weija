import { Link } from 'react-router-dom';
import { MapPin, Bed, Bath, Square, Tag } from 'lucide-react';
import type { PublicListing, PropertyCategory } from '../services/listings';
import { formatMoney } from '../lib/format';
import { getActiveFacilities } from '../lib/listingFacilities';
import { listingPath } from '../lib/marketplaceRoutes';

const PLACEHOLDER = '/placeholder-property.svg';

const categoryLabels: Record<PropertyCategory, string> = {
  APARTMENT: 'Apartment',
  HOUSE: 'House',
  STUDIO: 'Studio',
  OFFICE: 'Office',
  SHOP: 'Shop',
  EVENT_CENTER: 'Event Center',
  WAREHOUSE: 'Warehouse',
  HOSTEL: 'Hostel',
  LAND: 'Land',
  SHORT_STAY: 'Short Stay',
};

const categoryColors: Record<PropertyCategory, string> = {
  APARTMENT: 'bg-blue-500/20 text-blue-300',
  HOUSE: 'bg-green-500/20 text-green-300',
  STUDIO: 'bg-purple-500/20 text-purple-300',
  OFFICE: 'bg-orange-500/20 text-orange-300',
  SHOP: 'bg-pink-500/20 text-pink-300',
  EVENT_CENTER: 'bg-yellow-500/20 text-yellow-300',
  WAREHOUSE: 'bg-gray-500/20 text-gray-300',
  HOSTEL: 'bg-cyan-500/20 text-cyan-300',
  LAND: 'bg-amber-500/20 text-amber-300',
  SHORT_STAY: 'bg-rose-500/20 text-rose-300',
};

export function ListingCard({ listing }: { listing: PublicListing }) {
  const imageUrl = listing.images[0] || PLACEHOLDER;
  const location = [listing.property.district, listing.property.city].filter(Boolean).join(', ');
  const topFacilities = getActiveFacilities(listing.attributes).slice(0, 4);

  return (
    <Link
      to={listingPath(listing.id)}
      className="group block overflow-hidden rounded-xl border border-slate-700/50 bg-slate-800/50 transition-all hover:border-cyan-500/50 hover:shadow-lg hover:shadow-cyan-500/10"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-slate-900">
        <img
          src={imageUrl}
          alt={`${listing.property.name} — ${listing.roomNumber}`}
          className="h-full w-full object-cover transition-transform group-hover:scale-105"
          onError={(e) => {
            (e.target as HTMLImageElement).src = PLACEHOLDER;
          }}
        />
        <span
          className={`absolute left-3 top-3 rounded-full px-2.5 py-1 text-xs font-medium ${categoryColors[listing.category]}`}
        >
          {categoryLabels[listing.category]}
        </span>
        <div className="absolute bottom-3 right-3 rounded-lg bg-slate-900/90 px-3 py-1.5 backdrop-blur-sm">
          <span className="text-lg font-bold text-white">
            {formatMoney(listing.monthlyRent, listing.currency ?? 'GHS')}
          </span>
          <span className="text-sm text-slate-400">/mo</span>
        </div>
      </div>

      <div className="p-4">
        <h3 className="mb-1 truncate text-lg font-semibold text-white group-hover:text-cyan-400">
          {listing.property.name}
        </h3>
        {location ? (
          <p className="mb-3 flex items-center gap-1.5 text-sm text-slate-400">
            <MapPin className="h-4 w-4 shrink-0" />
            <span className="truncate">{location}</span>
          </p>
        ) : null}
        <div className="flex flex-wrap gap-3 text-sm text-slate-300">
          {listing.bedrooms > 0 ? (
            <span className="flex items-center gap-1">
              <Bed className="h-4 w-4 text-slate-500" />
              {listing.bedrooms} {listing.bedrooms === 1 ? 'Bed' : 'Beds'}
            </span>
          ) : null}
          {listing.bathrooms > 0 ? (
            <span className="flex items-center gap-1">
              <Bath className="h-4 w-4 text-slate-500" />
              {listing.bathrooms} {listing.bathrooms === 1 ? 'Bath' : 'Baths'}
            </span>
          ) : null}
          {listing.sizeSqm != null ? (
            <span className="flex items-center gap-1">
              <Square className="h-4 w-4 text-slate-500" />
              {listing.sizeSqm} m²
            </span>
          ) : null}
          {listing.isFurnished ? (
            <span className="flex items-center gap-1">
              <Tag className="h-4 w-4 text-slate-500" />
              Furnished
            </span>
          ) : null}
          {topFacilities.map(({ key, label, icon: Icon }) => (
            <span key={key} className="flex items-center gap-1" title={label}>
              <Icon className="h-4 w-4 shrink-0 text-cyan-500/80" aria-hidden />
              <span className="sr-only">{label}</span>
            </span>
          ))}
        </div>
      </div>
    </Link>
  );
}
