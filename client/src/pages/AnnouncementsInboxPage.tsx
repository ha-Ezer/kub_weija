import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchAnnouncementsInbox } from '../services/announcements';
import { Card } from '../components/ui/Card';
import { formatDisplayDate } from '../lib/format';

export function AnnouncementsInboxPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['announcements-inbox'],
    queryFn: fetchAnnouncementsInbox,
  });

  useEffect(() => {
    document.title = 'Bulletins · Kivah';
  }, []);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">Bulletins</h1>
        <p className="mt-1 text-sm text-slate-400">Updates from your property team.</p>
      </header>

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : error ? (
        <Card className="border-red-900/40 bg-red-950/20 p-6 text-sm text-red-200">
          {error instanceof Error ? error.message : 'Could not load bulletins'}
        </Card>
      ) : !data?.length ? (
        <Card className="border-slate-800/80 p-8 text-center text-sm text-slate-400">No bulletins yet.</Card>
      ) : (
        <ul className="space-y-3">
          {data.map((row) => (
            <li key={row.id}>
              <Link to={`/announcements/${row.id}`}>
                <Card className="border-slate-800/80 p-4 transition hover:border-cyan-500/30 hover:bg-slate-900/40">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="font-medium text-white">{row.subject}</p>
                    {!row.isRead ? (
                      <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase text-cyan-200">
                        New
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs text-slate-400">{row.body}</p>
                  <p className="mt-2 text-[11px] text-slate-500">
                    {row.sender.fullName ?? 'Team'} · {formatDisplayDate(row.publishAt)}
                  </p>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
