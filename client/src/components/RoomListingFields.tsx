import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import {
  LISTING_CONDITION_OPTIONS,
  LISTING_SUBTYPE_OPTIONS,
  PROPERTY_CATEGORY_OPTIONS,
  ROOM_BOOLEAN_ATTRIBUTES,
} from '../lib/propertyCategories';
import { RENT_CURRENCY_CODES } from '../lib/currencies';
import { Field } from './ui/Field';
import { Select } from './ui/Select';
import type { ListingContactCandidate } from '../services/properties';

type Props = {
  rentCurrencyCode: string;
  organizationCurrency: string;
  rentCurrencyChoice: string;
  onRentCurrencyChoice: (v: string) => void;
  category: string;
  onCategoryChange: (v: string) => void;
  toilets: string;
  onToiletsChange: (v: string) => void;
  sizeSqm: string;
  onSizeSqmChange: (v: string) => void;
  isFurnished: boolean;
  onFurnishedChange: (v: boolean) => void;
  boolAttrs: Record<string, boolean>;
  onToggleAttr: (key: string, value: boolean) => void;
  listingSubtype: string;
  onListingSubtypeChange: (v: string) => void;
  listingCondition: string;
  onListingConditionChange: (v: string) => void;
  useBuildingLocation: boolean;
  onUseBuildingLocationChange: (v: boolean) => void;
  buildingLocationPreview: string | null;
  hasBuildingLocation: boolean;
  exactAddress: string;
  onExactAddressChange: (v: string) => void;
  securityDeposit: string;
  onSecurityDeposit: (v: string) => void;
  availableFrom: string;
  onAvailableFrom: (v: string) => void;
  publicImages: string[];
  protectedImages: string[];
  onRemovePublic: (index: number) => void;
  onRemoveProtected: (index: number) => void;
  onUploadPublic: (file: File) => void;
  onUploadProtected: (file: File) => void;
  uploadTarget: 'public' | 'protected' | null;
  listingContactId: string;
  onListingContactId: (v: string) => void;
  candidates: ListingContactCandidate[];
  candidatesLoading: boolean;
};

export function RoomListingFields({
  rentCurrencyCode,
  organizationCurrency,
  rentCurrencyChoice,
  onRentCurrencyChoice,
  category,
  onCategoryChange,
  toilets,
  onToiletsChange,
  sizeSqm,
  onSizeSqmChange,
  isFurnished,
  onFurnishedChange,
  boolAttrs,
  onToggleAttr,
  listingSubtype,
  onListingSubtypeChange,
  listingCondition,
  onListingConditionChange,
  useBuildingLocation,
  onUseBuildingLocationChange,
  buildingLocationPreview,
  hasBuildingLocation,
  exactAddress,
  onExactAddressChange,
  securityDeposit,
  onSecurityDeposit,
  availableFrom,
  onAvailableFrom,
  publicImages,
  protectedImages,
  onRemovePublic,
  onRemoveProtected,
  onUploadPublic,
  onUploadProtected,
  uploadTarget,
  listingContactId,
  onListingContactId,
  candidates,
  candidatesLoading,
}: Props) {
  const [open, setOpen] = useState(false);

  const rentCurrencyOptions = [
    { value: '', label: `Same as organization (${organizationCurrency})` },
    ...RENT_CURRENCY_CODES.map((c) => ({ value: c, label: c })),
  ];

  return (
    <div className="border-t border-slate-800 pt-4">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/40 px-3 py-2.5 text-left text-sm font-medium text-slate-200 hover:bg-slate-900/60"
      >
        <span>More listing options</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-500 transition ${open ? 'rotate-180' : ''}`} />
      </button>
      <p className="mt-1.5 text-xs text-slate-500">
        Type, photos, facilities, deposit, currency override, and contact — optional for a quick add.
      </p>

      {open ? (
        <div className="mt-4 space-y-5">
          <div>
            <span
              id="room-listing-rent-currency"
              className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400"
            >
              Listing rent currency
            </span>
            <Select
              aria-labelledby="room-listing-rent-currency"
              value={rentCurrencyChoice}
              onChange={onRentCurrencyChoice}
              options={rentCurrencyOptions}
              triggerClassName="rounded-lg"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <span
                id="room-listing-category"
                className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400"
              >
                Property type
              </span>
              <Select
                aria-labelledby="room-listing-category"
                value={category}
                onChange={onCategoryChange}
                options={PROPERTY_CATEGORY_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
                triggerClassName="rounded-lg"
              />
            </div>
            <div>
              <span
                id="room-listing-subtype"
                className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400"
              >
                Layout
              </span>
              <Select
                aria-labelledby="room-listing-subtype"
                value={listingSubtype}
                onChange={onListingSubtypeChange}
                options={LISTING_SUBTYPE_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
                triggerClassName="rounded-lg"
              />
            </div>
            <div>
              <span
                id="room-listing-condition"
                className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400"
              >
                Condition
              </span>
              <Select
                aria-labelledby="room-listing-condition"
                value={listingCondition}
                onChange={onListingConditionChange}
                options={LISTING_CONDITION_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
                triggerClassName="rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:max-w-md">
            <Field
              label="Size (m²)"
              type="number"
              min={0}
              step="0.1"
              value={sizeSqm}
              onChange={(e) => onSizeSqmChange(e.target.value)}
            />
            <Field label="Toilets" type="number" min={0} value={toilets} onChange={(e) => onToiletsChange(e.target.value)} />
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={isFurnished}
              onChange={(e) => onFurnishedChange(e.target.checked)}
              className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-cyan-500"
            />
            Furnished
          </label>

          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-400">Features</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {ROOM_BOOLEAN_ATTRIBUTES.map(({ key, label }) => (
                <label key={key} className="flex cursor-pointer items-center gap-2 text-sm text-slate-300">
                  <input
                    type="checkbox"
                    checked={boolAttrs[key] ?? false}
                    onChange={(e) => onToggleAttr(key, e.target.checked)}
                    className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-cyan-500"
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Location on listing</p>
            <label
              className={`flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-3 ${
                useBuildingLocation
                  ? 'border-cyan-500/35 bg-cyan-500/10'
                  : 'border-slate-700/80 bg-slate-950/50'
              } ${!hasBuildingLocation ? 'cursor-not-allowed opacity-60' : ''}`}
            >
              <input
                type="checkbox"
                checked={useBuildingLocation}
                disabled={!hasBuildingLocation}
                onChange={(e) => onUseBuildingLocationChange(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-900 text-cyan-500"
              />
              <span className="min-w-0 text-sm text-slate-300">
                <span className="font-medium text-white">Use building address</span>
                {useBuildingLocation && buildingLocationPreview ? (
                  <span className="mt-2 block rounded-md bg-slate-900/80 px-2 py-1.5 text-xs text-cyan-200/90">
                    {buildingLocationPreview}
                  </span>
                ) : null}
              </span>
            </label>
            {!hasBuildingLocation ? (
              <p className="text-xs text-amber-200/90">
                Add street, district, or city on the building first, or enter a unit-specific address below.
              </p>
            ) : null}
            {!useBuildingLocation ? (
              <Field
                label="Unit-specific address (after unlock)"
                value={exactAddress}
                onChange={(e) => onExactAddressChange(e.target.value)}
                placeholder="Gate, entrance, GPS pin…"
              />
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={`Security deposit (${rentCurrencyCode})`}
              type="number"
              min={0}
              step="0.01"
              value={securityDeposit}
              onChange={(e) => onSecurityDeposit(e.target.value)}
            />
            <Field
              label="Available from"
              type="date"
              value={availableFrom}
              onChange={(e) => onAvailableFrom(e.target.value)}
            />
          </div>

          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-400">Listing photos</p>
              <div className="flex flex-wrap gap-2">
                {publicImages.map((url, i) => (
                  <div key={`${url}-${i}`} className="group relative h-20 w-28 overflow-hidden rounded-lg border border-slate-700">
                    <img src={url} alt="" className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => onRemovePublic(i)}
                      className="absolute inset-0 flex items-center justify-center bg-black/60 text-xs text-white opacity-0 transition group-hover:opacity-100"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
              <label className="mt-2 inline-block">
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onUploadPublic(f);
                    e.target.value = '';
                  }}
                />
                <span className="cursor-pointer text-xs font-medium text-cyan-400 hover:underline">
                  {uploadTarget === 'public' ? 'Uploading…' : '+ Add photo'}
                </span>
              </label>
            </div>
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-400">Photos after unlock</p>
              <div className="flex flex-wrap gap-2">
                {protectedImages.map((url, i) => (
                  <div key={`${url}-${i}`} className="group relative h-20 w-28 overflow-hidden rounded-lg border border-slate-700">
                    <img src={url} alt="" className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => onRemoveProtected(i)}
                      className="absolute inset-0 flex items-center justify-center bg-black/60 text-xs text-white opacity-0 transition group-hover:opacity-100"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
              <label className="mt-2 inline-block">
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onUploadProtected(f);
                    e.target.value = '';
                  }}
                />
                <span className="cursor-pointer text-xs font-medium text-cyan-400 hover:underline">
                  {uploadTarget === 'protected' ? 'Uploading…' : '+ Add photo'}
                </span>
              </label>
            </div>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Listing contact</span>
            <select
              value={listingContactId}
              onChange={(e) => onListingContactId(e.target.value)}
              disabled={candidatesLoading}
              className="w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/40 focus:border-cyan-500/50 focus:ring-2 disabled:opacity-50"
            >
              <option value="">Default (owner / assigned manager)</option>
              {candidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {(c.fullName || c.email) + ` — ${c.role === 'PROPERTY_OWNER' ? 'Owner' : 'Manager'}`}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}
    </div>
  );
}
