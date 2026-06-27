import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Loader2,
  MapPin,
  ExternalLink,
  User,
  Mail,
  Phone,
} from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { resolveAppRole } from '../lib/nav';
import {
  getMyViewings,
  getReceivedViewings,
  respondToViewing,
  cancelViewing,
  completeViewing,
  type ViewingRequest,
  type ViewingStatus,
} from '../services/viewings';
import { ApiError } from '../lib/api';
import { listingPath } from '../lib/marketplaceRoutes';

function statusStyles(status: ViewingStatus): string {
  switch (status) {
    case 'PENDING':
      return 'bg-amber-500/15 text-amber-200 ring-1 ring-amber-500/30';
    case 'CONFIRMED':
      return 'bg-emerald-500/15 text-emerald-200 ring-1 ring-emerald-500/30';
    case 'DECLINED':
      return 'bg-rose-500/15 text-rose-200 ring-1 ring-rose-500/30';
    case 'COMPLETED':
      return 'bg-cyan-500/15 text-cyan-200 ring-1 ring-cyan-500/30';
    case 'CANCELLED':
    default:
      return 'bg-slate-600/40 text-slate-300 ring-1 ring-slate-600/50';
  }
}

function statusLabel(status: ViewingStatus): string {
  switch (status) {
    case 'PENDING':
      return 'Pending';
    case 'CONFIRMED':
      return 'Confirmed';
    case 'DECLINED':
      return 'Declined';
    case 'COMPLETED':
      return 'Completed';
    case 'CANCELLED':
      return 'Cancelled';
    default:
      return status;
  }
}

function propertyLine(v: ViewingRequest): string {
  const p = v.room.property;
  const loc = [p.district, p.city].filter(Boolean).join(', ');
  return loc ? `${p.name} · ${loc}` : p.name;
}

type RespondState = {
  viewing: ViewingRequest;
  decision: 'CONFIRMED' | 'DECLINED';
};

export function ViewingsPage() {
  const { user, ready } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [searchParams] = useSearchParams();
  const highlightId = searchParams.get('highlight');
  const [tab, setTab] = useState<'mine' | 'received'>('mine');
  const appRole = ready && user ? resolveAppRole(user) : null;
  const showHostingTab = appRole !== null && appRole !== 'TENANT';
  const [respond, setRespond] = useState<RespondState | null>(null);
  const [responseMessage, setResponseMessage] = useState('');
  const [counterLocal, setCounterLocal] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const mineQ = useQuery({
    queryKey: ['viewings', 'mine'],
    queryFn: getMyViewings,
  });

  const recvQ = useQuery({
    queryKey: ['viewings', 'received'],
    queryFn: getReceivedViewings,
    enabled: showHostingTab,
  });

  const mine = mineQ.data ?? [];
  const received = recvQ.data ?? [];

  useEffect(() => {
    document.title = 'Viewings · Kivah';
  }, []);

  useEffect(() => {
    if (!highlightId || !mineQ.data) return;
    if (mineQ.data.some((v) => v.id === highlightId)) {
      setTab('mine');
      return;
    }
    if (!showHostingTab || !recvQ.data) return;
    if (recvQ.data.some((v) => v.id === highlightId)) setTab('received');
  }, [highlightId, mineQ.data, recvQ.data, showHostingTab]);

  useEffect(() => {
    if (!showHostingTab && tab === 'received') setTab('mine');
  }, [showHostingTab, tab]);

  useEffect(() => {
    if (!highlightId) return;
    const id = requestAnimationFrame(() => {
      document.getElementById(`viewing-${highlightId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    return () => cancelAnimationFrame(id);
  }, [highlightId, tab, mineQ.data, recvQ.data]);

  useEffect(() => {
    if (!respond) return;
    setResponseMessage('');
    setCounterLocal('');
  }, [respond]);

  async function invalidateViewings() {
    await qc.invalidateQueries({ queryKey: ['viewings'] });
  }

  async function onCancelMine(v: ViewingRequest) {
    if (v.status === 'COMPLETED' || v.status === 'CANCELLED') return;
    if (!window.confirm('Cancel this viewing request?')) return;
    try {
      await cancelViewing(v.id);
      toast.push('Viewing request cancelled.', 'success');
      await invalidateViewings();
    } catch (e) {
      toast.push(e instanceof ApiError ? e.message : 'Could not cancel.', 'error');
    }
  }

  async function onComplete(v: ViewingRequest) {
    try {
      await completeViewing(v.id);
      toast.push('Marked as completed.', 'success');
      await invalidateViewings();
    } catch (e) {
      toast.push(e instanceof ApiError ? e.message : 'Could not complete.', 'error');
    }
  }

  async function submitRespond() {
    if (!respond) return;
    setSubmitting(true);
    try {
      let counterDate: string | undefined;
      if (respond.decision === 'CONFIRMED' && counterLocal.trim()) {
        const d = new Date(counterLocal);
        if (Number.isNaN(d.getTime())) {
          toast.push('Counter date is invalid.', 'error');
          return;
        }
        counterDate = d.toISOString();
      }
      await respondToViewing(respond.viewing.id, {
        status: respond.decision,
        responseMessage: responseMessage.trim() || undefined,
        counterDate,
      });
      toast.push(respond.decision === 'CONFIRMED' ? 'Viewing confirmed.' : 'Request declined.', 'success');
      setRespond(null);
      await invalidateViewings();
    } catch (e) {
      toast.push(e instanceof ApiError ? e.message : 'Could not update request.', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">Viewings</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-400">
          {showHostingTab
            ? 'Requests you have sent, and requests from seekers where you are the listing contact.'
            : 'Viewing requests you have sent for listings you are interested in.'}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('mine')}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
            tab === 'mine'
              ? 'bg-cyan-500/20 text-white ring-1 ring-cyan-500/40'
              : 'bg-slate-800/80 text-slate-400 hover:text-white'
          }`}
        >
          My requests
          <span className="ml-1.5 tabular-nums text-xs text-slate-500">({mine.length})</span>
        </button>
        {showHostingTab ? (
          <button
            type="button"
            onClick={() => setTab('received')}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
              tab === 'received'
                ? 'bg-cyan-500/20 text-white ring-1 ring-cyan-500/40'
                : 'bg-slate-800/80 text-slate-400 hover:text-white'
            }`}
          >
            Hosting
            <span className="ml-1.5 tabular-nums text-xs text-slate-500">({received.length})</span>
          </button>
        ) : null}
      </div>

      {tab === 'mine' || !showHostingTab ? (
        mineQ.isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-cyan-500" />
          </div>
        ) : mineQ.isError ? (
          <Card className="border-red-900/40 bg-red-950/20 text-sm text-red-200">
            {mineQ.error instanceof Error ? mineQ.error.message : 'Failed to load.'}
          </Card>
        ) : mine.length === 0 ? (
          <Card className="border-slate-800/80 p-8 text-center text-sm text-slate-400">
            No viewing requests yet. Unlock a listing, then use &quot;Request viewing&quot; on the detail page.
          </Card>
        ) : (
          <div className="space-y-3">
            {mine.map((v) => (
              <Card key={v.id} id={`viewing-${v.id}`} className="border-slate-800/80 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusStyles(v.status)}`}>
                        {statusLabel(v.status)}
                      </span>
                      <span className="text-sm text-slate-500">
                        {new Date(v.proposedDate).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-2 font-medium text-white">{v.room.property.name}</p>
                    <p className="text-sm text-slate-400">
                      Room {v.room.roomNumber}
                      <span className="mx-1.5 text-slate-600">·</span>
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        <MapPin className="h-3.5 w-3.5" />
                        {propertyLine(v)}
                      </span>
                    </p>
                    {v.message ? (
                      <p className="mt-2 text-sm text-slate-400">&ldquo;{v.message}&rdquo;</p>
                    ) : null}
                    {v.counterDate ? (
                      <p className="mt-2 text-xs text-cyan-400/90">
                        Counter-proposed: {new Date(v.counterDate).toLocaleString()}
                      </p>
                    ) : null}
                    {v.responseMessage ? (
                      <p className="mt-1 text-xs text-slate-500">Host: {v.responseMessage}</p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center">
                    <Link
                      to={listingPath(v.roomId)}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-600/80 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800/80"
                    >
                      Listing
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                    {v.status === 'PENDING' || v.status === 'CONFIRMED' ? (
                      <Button variant="ghost" className="py-2 text-xs text-rose-300 hover:text-rose-200" type="button" onClick={() => void onCancelMine(v)}>
                        Cancel
                      </Button>
                    ) : null}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )
      ) : showHostingTab ? (
        recvQ.isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-cyan-500" />
          </div>
        ) : recvQ.isError ? (
          <Card className="border-red-900/40 bg-red-950/20 text-sm text-red-200">
            {recvQ.error instanceof Error ? recvQ.error.message : 'Failed to load.'}
          </Card>
        ) : received.length === 0 ? (
          <Card className="border-slate-800/80 p-8 text-center text-sm text-slate-400">
            No incoming viewing requests. You will see them here when you are the listing contact for a room someone
            unlocked.
          </Card>
        ) : (
          <div className="space-y-3">
            {received.map((v) => (
              <Card key={v.id} id={`viewing-${v.id}`} className="border-slate-800/80 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusStyles(v.status)}`}>
                        {statusLabel(v.status)}
                      </span>
                      <span className="text-sm text-slate-500">{new Date(v.proposedDate).toLocaleString()}</span>
                    </div>
                    <p className="mt-2 font-medium text-white">{v.room.property.name}</p>
                    <p className="text-sm text-slate-400">
                      Room {v.room.roomNumber} · {propertyLine(v)}
                    </p>
                    {v.seeker ? (
                      <div className="mt-3 space-y-1 text-sm text-slate-300">
                        <p className="flex items-center gap-2">
                          <User className="h-4 w-4 shrink-0 text-slate-500" />
                          {v.seeker.fullName || 'Seeker'}
                        </p>
                        <p className="flex items-center gap-2">
                          <Mail className="h-4 w-4 shrink-0 text-slate-500" />
                          <a href={`mailto:${v.seeker.email}`} className="text-cyan-400 hover:underline">
                            {v.seeker.email}
                          </a>
                        </p>
                        {v.seeker.phone ? (
                          <p className="flex items-center gap-2">
                            <Phone className="h-4 w-4 shrink-0 text-slate-500" />
                            <a href={`tel:${v.seeker.phone}`} className="text-cyan-400 hover:underline">
                              {v.seeker.phone}
                            </a>
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                    {v.message ? <p className="mt-2 text-sm text-slate-400">&ldquo;{v.message}&rdquo;</p> : null}
                  </div>
                  <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
                    <Link
                      to={listingPath(v.roomId)}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-600/80 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800/80"
                    >
                      Listing
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                    {v.status === 'PENDING' ? (
                      <>
                        <Button
                          type="button"
                          className="py-2 text-xs"
                          onClick={() => setRespond({ viewing: v, decision: 'CONFIRMED' })}
                        >
                          Confirm
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          className="py-2 text-xs"
                          onClick={() => setRespond({ viewing: v, decision: 'DECLINED' })}
                        >
                          Decline
                        </Button>
                      </>
                    ) : null}
                    {v.status === 'CONFIRMED' ? (
                      <Button
                        type="button"
                        variant="secondary"
                        className="py-2 text-xs"
                        onClick={() => void onComplete(v)}
                      >
                        Mark complete
                      </Button>
                    ) : null}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )
      ) : null}

      <Modal
        open={Boolean(respond)}
        onClose={() => {
          if (!submitting) setRespond(null);
        }}
        title={respond?.decision === 'CONFIRMED' ? 'Confirm viewing' : 'Decline viewing'}
      >
        {respond ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-400">
              {respond.viewing.room.property.name} · Room {respond.viewing.room.roomNumber}
            </p>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">Message to seeker (optional)</label>
              <textarea
                value={responseMessage}
                onChange={(e) => setResponseMessage(e.target.value)}
                rows={3}
                maxLength={500}
                className="w-full rounded-lg border border-slate-600 bg-slate-900/50 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
                placeholder="Add context or directions…"
              />
            </div>
            {respond.decision === 'CONFIRMED' ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-400">
                  Counter-proposed time (optional)
                </label>
                <input
                  type="datetime-local"
                  value={counterLocal}
                  onChange={(e) => setCounterLocal(e.target.value)}
                  className="w-full max-w-xs rounded-lg border border-slate-600 bg-slate-900/50 px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
                />
                <p className="mt-1 text-xs text-slate-500">Leave empty to accept their proposed time.</p>
              </div>
            ) : null}
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" type="button" disabled={submitting} onClick={() => setRespond(null)}>
                Back
              </Button>
              <Button type="button" disabled={submitting} variant={respond.decision === 'DECLINED' ? 'danger' : 'primary'} onClick={() => void submitRespond()}>
                {submitting ? 'Saving…' : respond.decision === 'CONFIRMED' ? 'Confirm' : 'Decline'}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
