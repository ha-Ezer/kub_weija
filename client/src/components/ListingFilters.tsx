import { useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import type { ListingFilters as Filters, PropertyCategory } from '../services/listings';
import { RENT_CURRENCY_CODES } from '../lib/currencies';

const categories: { value: PropertyCategory; label: string }[] = [
  { value: 'APARTMENT', label: 'Apartment' },
  { value: 'HOUSE', label: 'House' },
  { value: 'STUDIO', label: 'Studio' },
  { value: 'OFFICE', label: 'Office' },
  { value: 'SHOP', label: 'Shop' },
  { value: 'EVENT_CENTER', label: 'Event Center' },
  { value: 'WAREHOUSE', label: 'Warehouse' },
  { value: 'HOSTEL', label: 'Hostel' },
  { value: 'LAND', label: 'Land' },
  { value: 'SHORT_STAY', label: 'Short Stay' },
];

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

        <select
          value={filters.category ?? ''}
          onChange={(e) =>
            updateFilter('category', (e.target.value || undefined) as PropertyCategory | undefined)
          }
          className="rounded-lg border border-slate-600 bg-slate-900/50 px-4 py-2.5 text-sm text-white focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500"
        >
          <option value="">All Categories</option>
          {categories.map((cat) => (
            <option key={cat.value} value={cat.value}>
              {cat.label}
            </option>
          ))}
        </select>

        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <select
            value={filters.rentCurrency ?? ''}
            onChange={(e) =>
              updateFilter('rentCurrency', (e.target.value || undefined) as Filters['rentCurrency'])
            }
            title="Currency for the monthly rent range (required when min or max rent is set)"
            className="min-w-[7.5rem] shrink-0 rounded-lg border border-slate-600 bg-slate-900/50 px-3 py-2.5 text-sm text-white focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500"
          >
            <option value="">Rent currency</option>
            {RENT_CURRENCY_CODES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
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
        <div className="mt-4 grid grid-cols-2 gap-4 border-t border-slate-700 pt-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          <div>
            <label className="mb-1 block text-xs text-slate-400">Min bedrooms</label>
            <select
              value={filters.bedrooms ?? ''}
              onChange={(e) => updateFilter('bedrooms', e.target.value ? Number(e.target.value) : undefined)}
              className="w-full rounded-lg border border-slate-600 bg-slate-900/50 px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
            >
              <option value="">Any</option>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n}+
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">Min bathrooms</label>
            <select
              value={filters.bathrooms ?? ''}
              onChange={(e) => updateFilter('bathrooms', e.target.value ? Number(e.target.value) : undefined)}
              className="w-full rounded-lg border border-slate-600 bg-slate-900/50 px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
            >
              <option value="">Any</option>
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {n}+
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">Furnished</label>
            <select
              value={filters.furnished === undefined ? '' : filters.furnished ? 'true' : 'false'}
              onChange={(e) =>
                updateFilter('furnished', e.target.value === '' ? undefined : e.target.value === 'true')
              }
              className="w-full rounded-lg border border-slate-600 bg-slate-900/50 px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
            >
              <option value="">Any</option>
              <option value="true">Yes</option>
              <option value="false">No</option>
            </select>
          </div>

          {(
            [
              ['internetReady', 'Internet ready'],
              ['parking', 'Parking'],
              ['security', 'Security'],
              ['backupPower', 'Backup power'],
              ['airConditioning', 'Air conditioning'],
              ['petAllowed', 'Pet allowed'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={filters[key] === true}
                onChange={(e) => updateFilter(key, e.target.checked ? true : undefined)}
                className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-cyan-500 focus:ring-cyan-500"
              />
              <span className="text-sm text-slate-300">{label}</span>
            </label>
          ))}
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
