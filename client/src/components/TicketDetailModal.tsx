import { useEffect, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Trash2 } from 'lucide-react';
import {
  fetchTicket,
  postTicketComment,
  deleteTicketComment,
  updateTicket,
  KANBAN_COLUMNS,
  type TicketStatus,
  type TicketDetail,
  type TicketComment,
} from '../services/tickets';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { resolveAppRole } from '../lib/nav';
import type { User } from '../types';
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

function canEditTicketDetails(user: User | null, data: TicketDetail, appRole: string): boolean {
  if (!user) return false;
  if (user.isSuperAdmin) return true;
  if (appRole !== 'TENANT') return true;
  return data.createdBy.id === user.id;
}

function canDeleteComment(user: User | null, ticketOrgId: string, authorId: string): boolean {
  if (!user) return false;
  if (user.isSuperAdmin) return true;
  if (authorId === user.id) return true;
  return user.memberships?.some((m) => m.organization.id === ticketOrgId && m.role === 'PROPERTY_OWNER') ?? false;
}

type Props = {
  ticketId: string | null;
  onClose: () => void;
};

export function TicketDetailModal({ ticketId, onClose }: Props) {
  const { user } = useAuth();
  const appRole = resolveAppRole(user);
  const toast = useToast();
  const qc = useQueryClient();
  const [body, setBody] = useState('');
  const [posting, setPosting] = useState(false);
  const [editingDetails, setEditingDetails] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [descDraft, setDescDraft] = useState('');
  const [savingDetails, setSavingDetails] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['ticket', ticketId],
    queryFn: () => fetchTicket(ticketId!),
    enabled: Boolean(ticketId),
  });

  useEffect(() => {
    if (!ticketId) {
      setBody('');
      setEditingDetails(false);
    }
  }, [ticketId]);

  useEffect(() => {
    if (data && !editingDetails) {
      setTitleDraft(data.title);
      setDescDraft(data.description ?? '');
    }
  }, [data, editingDetails]);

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

  async function onSaveDetails() {
    if (!ticketId || !data) return;
    const title = titleDraft.trim();
    if (!title) {
      toast.push('Title is required', 'error');
      return;
    }
    setSavingDetails(true);
    try {
      await updateTicket(ticketId, {
        title,
        description: descDraft.trim(),
      });
      await qc.invalidateQueries({ queryKey: ['ticket', ticketId] });
      await qc.invalidateQueries({ queryKey: ['tickets-my'] });
      await qc.invalidateQueries({ queryKey: ['tickets-grouped'] });
      setEditingDetails(false);
      toast.push('Ticket updated', 'success');
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not save', 'error');
    } finally {
      setSavingDetails(false);
    }
  }

  async function onDeleteComment(c: TicketComment) {
    if (!ticketId) return;
    if (!window.confirm('Remove this comment?')) return;
    setDeletingId(c.id);
    try {
      await deleteTicketComment(ticketId, c.id);
      await qc.invalidateQueries({ queryKey: ['ticket', ticketId] });
      await qc.invalidateQueries({ queryKey: ['tickets-my'] });
      await qc.invalidateQueries({ queryKey: ['tickets-grouped'] });
      toast.push('Comment removed', 'success');
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not delete', 'error');
    } finally {
      setDeletingId(null);
    }
  }

  const open = Boolean(ticketId);
  const showEdit = data && user && canEditTicketDetails(user, data, appRole);

  return (
    <Modal open={open} title={data?.title ?? 'Ticket details'} onClose={onClose} wide>
      {!ticketId ? null : isLoading ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : error ? (
        <p className="text-sm text-red-300">{error instanceof Error ? error.message : 'Failed to load ticket'}</p>
      ) : data ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-slate-800 px-2.5 py-1 text-[11px] font-semibold uppercase text-slate-300 ring-1 ring-slate-600/40">
              {statusLabel(data.status)}
            </span>
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase ring-1 ${priorityTone(data.priority)}`}
            >
              {data.priority}
            </span>
            {showEdit && !editingDetails ? (
              <Button variant="secondary" type="button" className="ml-auto gap-1.5 py-1.5 text-xs" onClick={() => setEditingDetails(true)}>
                <Pencil className="h-3.5 w-3.5" />
                Edit details
              </Button>
            ) : null}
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

          {editingDetails ? (
            <div className="space-y-3 rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Title</span>
                <input
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  className="w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/40 focus:ring-2"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Description</span>
                <textarea
                  value={descDraft}
                  onChange={(e) => setDescDraft(e.target.value)}
                  rows={4}
                  className="w-full resize-y rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/40 focus:ring-2"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" type="button" disabled={savingDetails} onClick={() => void onSaveDetails()}>
                  {savingDetails ? 'Saving…' : 'Save'}
                </Button>
                <Button
                  variant="ghost"
                  type="button"
                  disabled={savingDetails}
                  onClick={() => {
                    setEditingDetails(false);
                    setTitleDraft(data.title);
                    setDescDraft(data.description ?? '');
                  }}
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : data.description ? (
            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Description</h3>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-300">{data.description}</p>
            </div>
          ) : showEdit ? (
            <p className="text-sm text-slate-500">No description — use Edit details to add one.</p>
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
                {data.comments.map((c) => {
                  const showDel = user && canDeleteComment(user, data.room.property.organizationId, c.author.id);
                  return (
                    <li key={c.id} className="rounded-xl border border-slate-800/80 bg-slate-950/50 px-3 py-2.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-sm font-medium text-slate-200">
                          {c.author.fullName?.trim() || 'Team member'}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-slate-500">{formatDisplayDate(c.createdAt)}</span>
                          {showDel ? (
                            <button
                              type="button"
                              className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-rose-300"
                              title="Delete comment"
                              disabled={deletingId === c.id}
                              onClick={() => void onDeleteComment(c)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          ) : null}
                        </div>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-slate-400">{c.body}</p>
                    </li>
                  );
                })}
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
