import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { fetchAnnouncement } from '../services/announcements';
import { Card } from '../components/ui/Card';
import { formatDisplayDate } from '../lib/format';

export function AnnouncementDetailPage() {
  const { id } = useParams<{ id: string }>();

  const { data, isLoading, error } = useQuery({
    queryKey: ['announcement', id],
    queryFn: () => fetchAnnouncement(id!),
    enabled: Boolean(id),
  });

  useEffect(() => {
    document.title = data?.subject ? `${data.subject} · Kivah` : 'Announcement · Kivah';
  }, [data?.subject]);

  if (!id) {
    return null;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link
        to="/announcements"
        className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-300"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to bulletins
      </Link>

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : error ? (
        <Card className="border-red-900/40 bg-red-950/20 p-6 text-sm text-red-200">
          {error instanceof Error ? error.message : 'Could not load announcement'}
        </Card>
      ) : data ? (
        <Card className="border-slate-800/80 p-6">
          <p className="text-xs uppercase tracking-wider text-slate-500">{data.organization.name}</p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-white">{data.subject}</h1>
          <p className="mt-2 text-xs text-slate-500">
            From {data.sender.fullName?.trim() || 'Team'} · {formatDisplayDate(data.sentAt)}
          </p>
          <div className="mt-6 whitespace-pre-wrap text-sm leading-relaxed text-slate-300">{data.body}</div>
          {data.attachments?.length ? (
            <div className="mt-6 border-t border-slate-800/80 pt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Attachments</p>
              <ul className="mt-2 space-y-1">
                {data.attachments.map((url) => (
                  <li key={url}>
                    <a
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm text-cyan-400 hover:text-cyan-300"
                    >
                      {url.split('/').pop() || 'File'}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}
