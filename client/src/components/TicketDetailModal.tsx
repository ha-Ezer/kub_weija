import { useEffect, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchTicket, postTicketComment, KANBAN_COLUMNS, type TicketStatus } from '../services/tickets';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { useToast } from '../context/ToastContext';
import { formatDisplayDate } from '../lib/format';

function statusLabel(s: TicketStatus) {
  return KANBAN_COLUMNS.find((c) => c.key === s)?.label ?? s;
}

function priorityTone(p: string) {
  if (p === 'URGENT') return 'text-rose-300 bg-rose-500/15 ring-rose-500/25';
  if (p === 'HIGH') return 'text-amber-200 bg-amber-500/15 ring-amber-500/25';
  if (p === 'MEDIUM') return 'text-slate-200 bg-slate-500/15 ring-slate-500/25';
  return 'text-slate-400 bg-slate-800/40 ring-slate-600/25';
}

type Props = {
  ticketId: string | null;
  onClose: () => void;
};

export function TicketDetailModal({ ticketId, onClose }: Props) {
  const toast = useToast();
  const qc = useQueryClient();
  const [body, setBody] = useState('');
  const [posting, setPosting] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ['ticket', ticketId],
    queryFn: () => fetchTicket(ticketId!),
    enabled: Boolean(ticketId),
  });

  useEffect(() => {
    if (!ticketId) setBody('');
  }, [ticketId]);

  async function onSubmitComment(e: FormEvent) {
    e.preventDefault();
    if (!ticketId || !body.trim()) return;
    setPosting(true);
    try {
      await postTicketComment(ticketId, body.trim());
      setBody('');
      await qc.invalidateQueries({ queryKey: ['ticket', ticketId] });
      await qc.invalidateQueries({ queryKey: ['tickets-my'] });
      await qc.invalidateQueries({ queryKey: ['tickets-grouped'] });
      toast.push('Comment added', 'success');
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not add comment', 'error');
    } finally {
      setPosting(false);
    }
  }

  const open = Boolean(ticketId);

  return (
    <Modal open={open} title={data?.title ?? 'Ticket details'} onClose={onClose} wide>
      {!ticketId ? null : isLoading ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : error ? (
        <p className="text-sm text-red-300">{error instanceof Error ? error.message : 'Failed to load ticket'}</p>
      ) : data ? (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <span className="rounded-full bg-slate-800 px-2.5 py-1 text-[11px] font-semibold uppercase text-slate-300 ring-1 ring-slate-600/40">
              {statusLabel(data.status)}
            </span>
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase ring-1 ${priorityTone(data.priority)}`}
            >
              {data.priority}
            </span>
          </div>

          <div className="text-xs text-slate-500">
            <p>
              {data.room.property.name} · Room {data.room.roomNumber}
            </p>
            <p className="mt-1">
              Opened {formatDisplayDate(data.createdAt)} · Reported by{' '}
              {data.createdBy.fullName?.trim() || data.createdBy.email}
            </p>
            {data.tenancy?.tenant ? (
              <p className="mt-1">Tenant on lease: {data.tenancy.tenant.fullName?.trim() || data.tenancy.tenant.email}</p>
            ) : null}
          </div>

          {data.description ? (
            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Description</h3>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-300">{data.description}</p>
            </div>
          ) : null}

          {data.attachments?.length ? (
            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Attachments</h3>
              <ul className="mt-1 space-y-1">
                {data.attachments.map((url) => (
                  <li key={url}>
                    <a href={url} target="_blank" rel="noreferrer" className="text-sm text-cyan-400 hover:text-cyan-300">
                      {url}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Activity</h3>
            {data.comments.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">No comments yet.</p>
            ) : (
              <ul className="mt-3 space-y-3 border-t border-slate-800/80 pt-3">
                {data.comments.map((c) => (
                  <li key={c.id} className="rounded-xl border border-slate-800/80 bg-slate-950/50 px-3 py-2.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-sm font-medium text-slate-200">
                        {c.author.fullName?.trim() || 'Team member'}
                      </span>
                      <span className="text-[10px] text-slate-500">{formatDisplayDate(c.createdAt)}</span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-slate-400">{c.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <form className="border-t border-slate-800/80 pt-4" onSubmit={(e) => void onSubmitComment(e)}>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Add comment</span>
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={3}
                placeholder="Update the team…"
                className="w-full resize-y rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/40 placeholder:text-slate-600 focus:border-cyan-500/50 focus:ring-2"
              />
            </label>
            <Button variant="primary" type="submit" className="mt-3" disabled={posting || !body.trim()}>
              {posting ? 'Posting…' : 'Post comment'}
            </Button>
          </form>
        </div>
      ) : null}
    </Modal>
  );
}
