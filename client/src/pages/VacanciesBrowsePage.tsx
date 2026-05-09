import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { searchPublicVacancies } from '../services/publicVacancies';
import { formatGhc } from '../lib/format';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Field } from '../components/ui/Field';

export function VacanciesBrowsePage() {
  const [city, setCity] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading, error } = useQuery({
    queryKey: ['public-vacancies', city, page],
    queryFn: () => searchPublicVacancies({ city: city.trim() || undefined, page, limit: 12 }),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">Vacancy marketplace</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-400">
          Active listings from organizations using Tenancy 360. Sign in as an agent to place bids.
        </p>
      </div>

      <Card className="border-slate-800/80 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Field
            label="City (optional)"
            value={city}
            onChange={(e) => {
              setCity(e.target.value);
              setPage(1);
            }}
            placeholder="e.g. Accra"
          />
          <Button type="button" variant="secondary" className="sm:mb-0.5" onClick={() => setPage(1)}>
            Apply
          </Button>
        </div>
      </Card>

      {isLoading ? (
        <div className="py-16 text-center text-sm text-slate-500">Loading listings…</div>
      ) : error ? (
        <Card className="border-red-900/40 bg-red-950/20 p-6 text-sm text-red-200">
          {error instanceof Error ? error.message : 'Failed to load vacancies'}
        </Card>
      ) : !data?.vacancies.length ? (
        <Card className="border-slate-800/80 p-8 text-center text-sm text-slate-400">No vacancies match your filters.</Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {data.vacancies.map((v) => (
              <Link key={v.id} to={`/vacancies/${v.id}`} className="group block">
                <Card className="h-full border-slate-800/80 p-5 transition group-hover:border-cyan-500/30 group-hover:bg-slate-900/40">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-cyan-400/80">Asking</p>
                      <p className="text-xl font-bold text-white">₵ {formatGhc(v.askingRent)}</p>
                    </div>
                    {v.allowBidding ? (
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-300">
                        Bidding
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-3 text-sm font-semibold text-slate-100">{v.room.property.name}</p>
                  <p className="text-xs text-slate-500">
                    Room {v.room.roomNumber}
                    {v.room.property.city ? ` · ${v.room.property.city}` : ''}
                  </p>
                  <p className="mt-2 text-xs text-slate-500">
                    {v.room.bedrooms} bed · {v.room.bathrooms} bath
                  </p>
                </Card>
              </Link>
            ))}
          </div>

          {data.pagination.totalPages > 1 ? (
            <div className="flex items-center justify-center gap-3">
              <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                Previous
              </Button>
              <span className="text-xs text-slate-500">
                Page {data.pagination.page} of {data.pagination.totalPages}
              </span>
              <Button
                variant="secondary"
                disabled={page >= data.pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
