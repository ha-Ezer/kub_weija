import { useMemo, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import type { ListingFilters as Filters, PropertyCategory } from '../services/listings';
import { RENT_CURRENCY_CODES } from '../lib/currencies';
import {
  LISTING_CONDITION_OPTIONS,
  LISTING_SUBTYPE_OPTIONS,
  PROPERTY_CATEGORY_OPTIONS,
  ROOM_BOOLEAN_ATTRIBUTES,
} from '../lib/propertyCategories';
import { Select } from './ui/Select';

type ListingFiltersProps = {
  filters: Filters;
  onChange: (filters: Filters) => void;
  onSearch: () => void;
  /** Resets filters and URL together so “Clear” does not leave stale query params. */
  onClearFilters?: () => void;
};

export function ListingFilters({ filters, onChange, onSearch, onClearFilters }: ListingFiltersProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);

  const updateFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    onChange({ ...filters, [key]: value, page: 1 });
  };

  const clearFilters = () => {
    if (onClearFilters) onClearFilters();
    else onChange({ page: 1, limit: 20, sortBy: 'newest' });
  };

  const hasActiveFilters = Object.entries(filters).some(([key, value]) => {
    if (['page', 'limit', 'sortBy'].includes(key)) return false;
    if (value === undefined || value === null || value === '') return false;
    return true;
  });

  const categoryOptions = useMemo(
    () => [{ value: '', label: 'All types' }, ...PROPERTY_CATEGORY_OPTIONS.map((o) => ({ value: o.value, label: o.label }))],
    [],
  );

  const rentCurrencyOptions = useMemo(
    () => [{ value: '', label: 'Rent currency' }, ...RENT_CURRENCY_CODES.map((c) => ({ value: c, label: c }))],
    [],
  );

  const bedroomOptions = useMemo(
    () => [
      { value: '', label: 'Any bedrooms' },
      ...[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: `${n}+` })),
    ],
    [],
  );

  const bathroomOptions = useMemo(
    () => [
      { value: '', label: 'Any bathrooms' },
      ...[1, 2, 3, 4].map((n) => ({ value: String(n), label: `${n}+` })),
    ],
    [],
  );

  const furnishedOptions = useMemo(
    () => [
      { value: '', label: 'Any' },
      { value: 'true', label: 'Furnished' },
      { value: 'false', label: 'Unfurnished' },
    ],
    [],
  );

  const subtypeFilterOptions = useMemo(
    () => [{ value: '', label: 'Any layout' }, ...LISTING_SUBTYPE_OPTIONS.filter((o) => o.value !== '')],
    [],
  );

  const conditionFilterOptions = useMemo(
    () => [{ value: '', label: 'Any condition' }, ...LISTING_CONDITION_OPTIONS.filter((o) => o.value !== '')],
    [],
  );

  return (
    <div className="rounded-xl border border-slate-700/50 bg-slate-800/50 p-4">
      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-[160px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            placeholder="District (optional)"
            value={filters.district ?? ''}
            onChange={(e) => updateFilter('district', e.target.value.trim() || undefined)}
            className="w-full rounded-lg border border-slate-600 bg-slate-900/50 py-2.5 pl-10 pr-4 text-sm text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500"
          />
        </div>
        <div className="relative min-w-[160px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            placeholder="City (optional)"
            value={filters.city ?? ''}
            onChange={(e) => updateFilter('city', e.target.value.trim() || undefined)}
            className="w-full rounded-lg border border-slate-600 bg-slate-900/50 py-2.5 pl-10 pr-4 text-sm text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500"
          />
        </div>

        <div className="min-w-[11rem] max-w-[14rem] flex-1">
          <Select
            aria-label="Property type"
            value={filters.category ?? ''}
            onChange={(v) => updateFilter('category', (v || undefined) as PropertyCategory | undefined)}
            options={categoryOptions}
            triggerClassName="rounded-lg"
          />
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <div className="min-w-[7.5rem] shrink-0">
            <Select
              aria-label="Rent currency"
              value={filters.rentCurrency ?? ''}
              onChange={(v) => updateFilter('rentCurrency', (v || undefined) as Filters['rentCurrency'])}
              options={rentCurrencyOptions}
              triggerClassName="rounded-lg"
            />
          </div>
          <input
            type="number"
            inputMode="decimal"
            placeholder="Min / mo"
            title="Minimum monthly rent in the selected currency"
            value={filters.minPrice ?? ''}
            onChange={(e) => updateFilter('minPrice', e.target.value ? Number(e.target.value) : undefined)}
            className="min-w-[8rem] max-w-[11rem] flex-1 rounded-lg border border-slate-600 bg-slate-900/50 px-3 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500"
          />
          <span className="shrink-0 text-slate-500">–</span>
          <input
            type="number"
            inputMode="decimal"
            placeholder="Max / mo"
            title="Maximum monthly rent in the selected currency"
            value={filters.maxPrice ?? ''}
            onChange={(e) => updateFilter('maxPrice', e.target.value ? Number(e.target.value) : undefined)}
            className="min-w-[8rem] max-w-[11rem] flex-1 rounded-lg border border-slate-600 bg-slate-900/50 px-3 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500"
          />
        </div>

        <button
          type="button"
          onClick={() => setShowAdvanced(!showAdvanced)}
          className="flex items-center gap-2 rounded-lg border border-slate-600 bg-slate-900/50 px-4 py-2.5 text-sm text-slate-300 hover:border-slate-500 hover:text-white"
        >
          <SlidersHorizontal className="h-4 w-4" />
          {showAdvanced ? 'Less' : 'More'} filters
        </button>

        <button
          type="button"
          onClick={onSearch}
          className="rounded-lg bg-cyan-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-cyan-500"
        >
          Search
        </button>
      </div>

      {showAdvanced ? (
        <div className="mt-4 space-y-4 border-t border-slate-700 pt-4">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            <div>
              <span id="flt-bed" className="mb-1 block text-xs text-slate-400">
                Min bedrooms
              </span>
              <Select
                aria-labelledby="flt-bed"
                value={filters.bedrooms !== undefined ? String(filters.bedrooms) : ''}
                onChange={(v) => updateFilter('bedrooms', v ? Number(v) : undefined)}
                options={bedroomOptions}
                triggerClassName="rounded-lg"
              />
            </div>

            <div>
              <span id="flt-bath" className="mb-1 block text-xs text-slate-400">
                Min bathrooms
              </span>
              <Select
                aria-labelledby="flt-bath"
                value={filters.bathrooms !== undefined ? String(filters.bathrooms) : ''}
                onChange={(v) => updateFilter('bathrooms', v ? Number(v) : undefined)}
                options={bathroomOptions}
                triggerClassName="rounded-lg"
              />
            </div>

            <div>
              <span id="flt-furn" className="mb-1 block text-xs text-slate-400">
                Furnished
              </span>
              <Select
                aria-labelledby="flt-furn"
                value={filters.furnished === undefined ? '' : filters.furnished ? 'true' : 'false'}
                onChange={(v) =>
                  updateFilter('furnished', v === '' ? undefined : v === 'true')
                }
                options={furnishedOptions}
                triggerClassName="rounded-lg"
              />
            </div>

            <div className="lg:col-span-2">
              <span id="flt-subtype" className="mb-1 block text-xs text-slate-400">
                Layout (optional)
              </span>
              <Select
                aria-labelledby="flt-subtype"
                value={filters.listingSubtype ?? ''}
                onChange={(v) => updateFilter('listingSubtype', v.trim() || undefined)}
                options={subtypeFilterOptions}
                triggerClassName="rounded-lg"
              />
            </div>

            <div className="lg:col-span-2">
              <span id="flt-cond" className="mb-1 block text-xs text-slate-400">
                Condition (optional)
              </span>
              <Select
                aria-labelledby="flt-cond"
                value={filters.listingCondition ?? ''}
                onChange={(v) => updateFilter('listingCondition', v.trim() || undefined)}
                options={conditionFilterOptions}
                triggerClassName="rounded-lg"
              />
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">Facilities &amp; finish</p>
            <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {ROOM_BOOLEAN_ATTRIBUTES.map(({ key, label }) => (
                <label key={key} className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={filters[key as keyof Filters] === true}
                    onChange={(e) =>
                      updateFilter(key as keyof Filters, e.target.checked ? true : undefined)
                    }
                    className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-cyan-500 focus:ring-cyan-500"
                  />
                  <span className="text-sm text-slate-300">{label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {hasActiveFilters ? (
        <div className="mt-3 flex items-center gap-2">
          <span className="text-xs text-slate-500">Active filters</span>
          <button
            type="button"
            onClick={clearFilters}
            className="flex items-center gap-1 rounded bg-slate-700 px-2 py-1 text-xs text-slate-300 hover:bg-slate-600"
          >
            <X className="h-3 w-3" />
            Clear all
          </button>
        </div>
      ) : null}
    </div>
  );
}
