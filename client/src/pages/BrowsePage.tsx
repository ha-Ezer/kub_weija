import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Loader2, ChevronLeft, ChevronRight, Link2 } from 'lucide-react';
import { ListingCard } from '../components/ListingCard';
import { ListingFilters } from '../components/ListingFilters';
import { searchListings, type ListingFilters as Filters, type PublicListing } from '../services/listings';
import { Button } from '../components/ui/Button';
import { useToast } from '../context/ToastContext';
import { ApiError } from '../lib/api';
import { RENT_CURRENCY_SET, type RentCurrencyCode } from '../lib/currencies';
import { SeekerWelcomeModal } from '../components/SeekerWelcomeModal';
import { LISTING_BOOLEAN_FILTER_KEYS } from '../lib/propertyCategories';

const SORT_OPTIONS: Filters['sortBy'][] = ['newest', 'price_asc', 'price_desc'];

function filtersNeedRentCurrency(f: Filters): boolean {
  const min = f.minPrice;
  const max = f.maxPrice;
  const hasMin = min !== undefined && min !== null && !Number.isNaN(min);
  const hasMax = max !== undefined && max !== null && !Number.isNaN(max);
  return hasMin || hasMax;
}

function parseRentCurrency(raw: string | null): RentCurrencyCode | undefined {
  if (!raw || !RENT_CURRENCY_SET.has(raw)) return undefined;
  return raw as RentCurrencyCode;
}

function parseSort(raw: string | null): Filters['sortBy'] {
  if (raw && SORT_OPTIONS.includes(raw as Filters['sortBy'])) return raw as Filters['sortBy'];
  return 'newest';
}

export default function BrowsePage() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [listings, setListings] = useState<PublicListing[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const getFiltersFromParams = useCallback((): Filters => {
    const filters: Filters = {
      page: Number(searchParams.get('page')) || 1,
      limit: 20,
      sortBy: parseSort(searchParams.get('sortBy')),
    };

    const category = searchParams.get('category');
    if (category) filters.category = category as Filters['category'];

    const district = searchParams.get('district');
    if (district) filters.district = district;

    const city = searchParams.get('city');
    if (city) filters.city = city;

    const minPrice = searchParams.get('minPrice');
    if (minPrice) filters.minPrice = Number(minPrice);

    const maxPrice = searchParams.get('maxPrice');
    if (maxPrice) filters.maxPrice = Number(maxPrice);

    const rentCurrency = parseRentCurrency(searchParams.get('rentCurrency'));
    if (rentCurrency) filters.rentCurrency = rentCurrency;

    const bedrooms = searchParams.get('bedrooms');
    if (bedrooms) filters.bedrooms = Number(bedrooms);

    const bathrooms = searchParams.get('bathrooms');
    if (bathrooms) filters.bathrooms = Number(bathrooms);

    for (const key of LISTING_BOOLEAN_FILTER_KEYS) {
      if (searchParams.get(key) === 'true') (filters as Record<string, unknown>)[key] = true;
    }

    const furn = searchParams.get('furnished');
    if (furn === 'true') filters.furnished = true;
    else if (furn === 'false') filters.furnished = false;

    const listingSubtype = searchParams.get('listingSubtype');
    if (listingSubtype) filters.listingSubtype = listingSubtype;

    const listingCondition = searchParams.get('listingCondition');
    if (listingCondition) filters.listingCondition = listingCondition;

    return filters;
  }, [searchParams]);

  const [filters, setFilters] = useState<Filters>(getFiltersFromParams);

  const syncFiltersToUrl = useCallback(
    (newFilters: Filters) => {
      const params = new URLSearchParams();
      Object.entries(newFilters).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '' && key !== 'limit') {
          params.set(key, String(value));
        }
      });
      setSearchParams(params, { replace: true });
    },
    [setSearchParams],
  );

  const fetchListings = useCallback(async (filterParams: Filters) => {
    setLoading(true);
    setError(null);
    try {
      const result = await searchListings(filterParams);
      setListings(result.listings);
      setTotal(result.total);
      setPages(result.pages);
    } catch (err) {
      const msg =
        err instanceof ApiError && err.status === 400
          ? err.message
          : 'Failed to load listings. Please try again.';
      setError(msg);
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const urlFilters = getFiltersFromParams();
    setFilters(urlFilters);
    void fetchListings(urlFilters);
  }, [searchParams, getFiltersFromParams, fetchListings]);

  const handleFilterChange = (newFilters: Filters) => {
    setFilters(newFilters);
  };

  const handleSearch = () => {
    if (filtersNeedRentCurrency(filters) && !filters.rentCurrency) {
      toast.push('Choose a rent currency when using minimum or maximum monthly rent.', 'error');
      return;
    }
    syncFiltersToUrl(filters);
  };

  const handleClearFilters = () => {
    const cleared: Filters = { page: 1, limit: 20, sortBy: 'newest' };
    setFilters(cleared);
    syncFiltersToUrl(cleared);
  };

  const goToPage = (page: number) => {
    const newFilters = { ...filters, page };
    if (filtersNeedRentCurrency(newFilters) && !newFilters.rentCurrency) {
      toast.push('Choose a rent currency when using minimum or maximum monthly rent.', 'error');
      return;
    }
    setFilters(newFilters);
    syncFiltersToUrl(newFilters);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSortChange = (sortBy: Filters['sortBy']) => {
    const newFilters = { ...filters, sortBy, page: 1 };
    if (filtersNeedRentCurrency(newFilters) && !newFilters.rentCurrency) {
      toast.push('Choose a rent currency when using minimum or maximum monthly rent.', 'error');
      return;
    }
    setFilters(newFilters);
    syncFiltersToUrl(newFilters);
  };

  useEffect(() => {
    document.title = 'Find your next property · Kivah';
  }, []);

  const copySearchLink = () => {
    const url = window.location.href;
    void navigator.clipboard.writeText(url).then(
      () => toast.push('Search link copied — share filters as they appear in the address bar', 'success'),
      () => toast.push('Could not copy link', 'error'),
    );
  };

  const currentPage = filters.page ?? 1;

  return (
    <>
      <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">Find your next property</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-400">
          Browse listed rooms. Unlock contact details with tokens when you are ready to move forward.
        </p>
      </div>

      <ListingFilters
        filters={filters}
        onChange={handleFilterChange}
        onSearch={handleSearch}
        onClearFilters={handleClearFilters}
      />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-slate-400">
          {loading ? 'Loading…' : `${total.toLocaleString()} ${total === 1 ? 'property' : 'properties'} found`}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" type="button" className="text-xs" onClick={copySearchLink}>
            <Link2 className="mr-1.5 h-3.5 w-3.5" />
            Copy search link
          </Button>
          <label className="text-sm text-slate-400">Sort by</label>
          <select
            value={filters.sortBy ?? 'newest'}
            onChange={(e) => handleSortChange(e.target.value as Filters['sortBy'])}
            className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-sm text-white focus:border-cyan-500 focus:outline-none"
          >
            <option value="newest">Newest first</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-cyan-500" />
        </div>
      ) : null}

      {error && !loading ? (
        <div className="rounded-lg border border-red-500/50 bg-red-500/10 p-6 text-center">
          <p className="text-red-400">{error}</p>
          <button
            type="button"
            onClick={() => void fetchListings(filters)}
            className="mt-3 rounded-lg bg-red-600 px-4 py-2 text-sm text-white hover:bg-red-500"
          >
            Try again
          </button>
        </div>
      ) : null}

      {!loading && !error && listings.length === 0 ? (
        <div className="rounded-lg border border-slate-700/50 bg-slate-800/50 p-10 text-center">
          <p className="text-lg text-slate-300">No properties found</p>
          <p className="mt-1 text-sm text-slate-500">Try adjusting your search filters.</p>
        </div>
      ) : null}

      {!loading && !error && listings.length > 0 ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {listings.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>

          {pages > 1 ? (
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage <= 1}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-600 bg-slate-800 text-white hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <span className="px-4 text-sm text-slate-400">
                Page {currentPage} of {pages}
              </span>
              <button
                type="button"
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage >= pages}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-600 bg-slate-800 text-white hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
      <SeekerWelcomeModal />
    </>
  );
}
