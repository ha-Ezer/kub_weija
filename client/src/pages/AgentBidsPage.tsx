import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { fetchMyBids } from '../services/bids';
import { formatDisplayDate, formatGhc } from '../lib/format';
import { Card } from '../components/ui/Card';
import { listingPath, MARKETPLACE_HOME } from '../lib/marketplaceRoutes';

const statusTone: Record<string, string> = {
  PENDING: 'bg-amber-500/15 text-amber-200',
  ACCEPTED: 'bg-emerald-500/15 text-emerald-200',
  REJECTED: 'bg-red-500/15 text-red-200',
  WITHDRAWN: 'bg-slate-500/15 text-slate-300',
  EXPIRED: 'bg-slate-500/15 text-slate-400',
};

export function AgentBidsPage() {
  const [searchParams] = useSearchParams();
  const highlightId = searchParams.get('highlight');
  const rowRefMap = useRef(new Map<string, HTMLDivElement>());

  const { data, isLoading, error } = useQuery({
    queryKey: ['my-bids'],
    queryFn: () => fetchMyBids(1),
  });

  useEffect(() => {
    if (!highlightId || !data?.bids.length) return;
    const el = rowRefMap.current.get(highlightId);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('ring-2', 'ring-cyan-500/40', 'rounded-xl');
    const t = window.setTimeout(() => {
      el.classList.remove('ring-2', 'ring-cyan-500/40', 'rounded-xl');
    }, 2800);
    return () => window.clearTimeout(t);
  }, [highlightId, data?.bids]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">My bids</h1>
        <p className="mt-1 text-sm text-slate-400">Track proposals you have submitted on vacancy ads.</p>
      </div>

      {isLoading ? (
        <div className="py-16 text-center text-sm text-slate-500">Loading…</div>
      ) : error ? (
        <Card className="border-red-900/40 bg-red-950/20 p-6 text-sm text-red-200">
          {error instanceof Error ? error.message : 'Failed to load bids'}
        </Card>
      ) : !data?.bids.length ? (
        <Card className="border-slate-800/80 p-8 text-center text-sm text-slate-400">
          No bids yet.{' '}
          <Link to={MARKETPLACE_HOME} className="text-cyan-400 hover:text-cyan-300">
            Browse listings
          </Link>
        </Card>
      ) : (
        <Card className="overflow-hidden border-slate-800/80 p-0">
          <div className="divide-y divide-slate-800/80">
            {data.bids.map((b) => {
              const ad = b.vacancyAd;
              const tone = statusTone[b.status] ?? 'bg-slate-500/15 text-slate-300';
              return (
                <div
                  key={b.id}
                  ref={(el) => {
                    if (el) rowRefMap.current.set(b.id, el);
                    else rowRefMap.current.delete(b.id);
                  }}
                  className="flex flex-col gap-2 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">
                      {ad?.room.property.name ?? 'Listing'} · Room {ad?.room.roomNumber ?? '—'}
                    </p>
                    <p className="text-xs text-slate-500">
                      Proposed ₵ {formatGhc(b.proposedRent)} · Move-in {formatDisplayDate(b.proposedMoveIn)} · Submitted{' '}
                      {formatDisplayDate(b.createdAt)}
                    </p>
                    {ad?.room?.id ? (
                      <Link
                        to={listingPath(ad.room.id)}
                        className="mt-1 inline-block text-xs text-cyan-400 hover:text-cyan-300"
                      >
                        View listing
                      </Link>
                    ) : null}
                  </div>
                  <span className={`shrink-0 self-start rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase ${tone}`}>
                    {b.status.replace(/_/g, ' ')}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
