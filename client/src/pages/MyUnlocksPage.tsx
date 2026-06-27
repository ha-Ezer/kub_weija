import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { KeyRound, Loader2, MapPin, ExternalLink } from 'lucide-react';
import { getMyUnlocks } from '../services/unlocks';
import { Card } from '../components/ui/Card';
import { formatDisplayDate, formatMoney } from '../lib/format';
import { listingPath, MARKETPLACE_HOME } from '../lib/marketplaceRoutes';

export function MyUnlocksPage() {
  const { data: unlocks = [], isLoading, error, refetch } = useQuery({
    queryKey: ['my-unlocks'],
    queryFn: getMyUnlocks,
  });

  useEffect(() => {
    document.title = 'My unlocks · Kivah';
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">My unlocks</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-400">
          Active listing unlocks (contact access). When an unlock expires, request a new one from the listing page.
        </p>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-cyan-500" />
        </div>
      ) : error ? (
        <Card className="border-red-900/40 bg-red-950/20 text-sm text-red-200">
          {error instanceof Error ? error.message : 'Could not load unlocks.'}
        </Card>
      ) : unlocks.length === 0 ? (
        <Card className="border-slate-800/80 p-8 text-center text-sm text-slate-400">
          <p>You don&apos;t have any active unlocks.</p>
          <p className="mt-3">
            <Link to={MARKETPLACE_HOME} className="text-cyan-400 hover:underline">
              Browse listings
            </Link>{' '}
            and unlock a room when you are ready to contact the host.
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {unlocks.map((u) => {
            const loc = [u.room.district, u.room.city].filter(Boolean).join(', ');
            return (
              <Card key={u.id} className="border-slate-800/80 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cyan-500/15">
                      <KeyRound className="h-5 w-5 text-cyan-400" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-white">{u.room.propertyName}</p>
                      <p className="text-sm text-slate-400">Room {u.room.roomNumber}</p>
                      {loc ? (
                        <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{loc}</span>
                        </p>
                      ) : null}
                      <p className="mt-2 text-xs text-slate-500">
                        Unlocked {formatDisplayDate(u.unlockedAt)} · Expires {formatDisplayDate(u.expiresAt)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Rent from {formatMoney(u.room.monthlyRent, u.room.currency)} · {u.tokensSpent} token
                        {u.tokensSpent === 1 ? '' : 's'} spent
                      </p>
                    </div>
                  </div>
                  <Link
                    to={listingPath(u.roomId)}
                    className="flex shrink-0 items-center gap-1 text-xs font-medium text-cyan-400 hover:underline"
                  >
                    Open
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <p className="text-center text-xs text-slate-600">
        <button type="button" className="text-slate-400 underline hover:text-slate-300" onClick={() => void refetch()}>
          Refresh
        </button>
      </p>
    </div>
  );
}
