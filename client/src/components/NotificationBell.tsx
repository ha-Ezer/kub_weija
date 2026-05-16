import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Loader2, Trash2 } from 'lucide-react';
import {
  clearAllNotifications,
  fetchNotifications,
  fetchUnreadNotificationCount,
  markAllNotificationsRead,
  markNotificationRead,
  type AppNotification,
} from '../services/notifications';
import { hrefForNotification } from '../lib/notificationNav';
import { formatNotificationBody } from '../lib/notificationDisplay';
import { formatDisplayDate } from '../lib/format';
import { useToast } from '../context/ToastContext';

export function NotificationBell() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  const { data: count = 0 } = useQuery({
    queryKey: ['notifications-count'],
    queryFn: () => fetchUnreadNotificationCount(),
    refetchInterval: 45_000,
  });

  const { data: items = [], isLoading } = useQuery({
    queryKey: ['notifications-panel', open],
    queryFn: () => fetchNotifications(false),
    enabled: open,
  });

  const markReadMu = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['notifications-count'] });
      void qc.invalidateQueries({ queryKey: ['notifications-panel'] });
    },
  });

  const markAllMu = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => {
      toast.push('All marked read', 'success');
      void qc.invalidateQueries({ queryKey: ['notifications-count'] });
      void qc.invalidateQueries({ queryKey: ['notifications-panel'] });
    },
    onError: (e: unknown) => toast.push(e instanceof Error ? e.message : 'Failed', 'error'),
  });

  const clearMu = useMutation({
    mutationFn: clearAllNotifications,
    onSuccess: (res) => {
      toast.push(`Cleared ${res.deleted} notification(s)`, 'success');
      setOpen(false);
      void qc.invalidateQueries({ queryKey: ['notifications-count'] });
      void qc.invalidateQueries({ queryKey: ['notifications-panel'] });
    },
    onError: (e: unknown) => toast.push(e instanceof Error ? e.message : 'Failed', 'error'),
  });

  useEffect(() => {
    if (!open) return;
    const fn = (e: MouseEvent) => {
      if (wrapRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', fn);
    return () => document.removeEventListener('mousedown', fn);
  }, [open]);

  const onItemClick = useCallback(
    async (n: AppNotification) => {
      const href = hrefForNotification(n.type, n.data);
      if (!n.readAt) {
        try {
          await markReadMu.mutateAsync(n.id);
        } catch {
          /* still navigate */
        }
      }
      setOpen(false);
      navigate(href);
    },
    [markReadMu, navigate],
  );

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-900/60 text-slate-200 transition hover:bg-slate-800/80 hover:text-white"
        aria-label="Notifications"
        aria-expanded={open}
      >
        <Bell className="h-4 w-4" />
        {count > 0 ? (
          <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-cyan-500 px-1 text-[10px] font-bold text-slate-950 ring-2 ring-slate-950">
            {count > 99 ? '99+' : count}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 top-full z-50 mt-2 flex max-h-[min(calc(100dvh-5rem),28rem)] w-[min(100vw-2rem,22rem)] flex-col overflow-hidden rounded-xl border border-slate-700/80 bg-slate-900 shadow-2xl shadow-black/40">
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-800/80 px-3 py-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Notifications</span>
            <div className="flex flex-wrap justify-end gap-1">
              <button
                type="button"
                className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-slate-200 disabled:opacity-40"
                title="Mark all read"
                disabled={markAllMu.isPending || count === 0}
                onClick={() => markAllMu.mutate()}
              >
                <CheckCheck className="h-4 w-4" />
              </button>
              <button
                type="button"
                className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-rose-300 disabled:opacity-40"
                title="Clear all"
                disabled={clearMu.isPending || items.length === 0}
                onClick={() => {
                  if (!window.confirm('Delete all notifications? This cannot be undone.')) return;
                  clearMu.mutate();
                }}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {isLoading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading…
              </div>
            ) : items.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-slate-500">You&apos;re all caught up.</p>
            ) : (
              <ul className="divide-y divide-slate-800/80">
                {items.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => void onItemClick(n)}
                      className={`flex w-full flex-col gap-0.5 px-3 py-2.5 text-left transition hover:bg-slate-800/40 ${
                        n.readAt ? 'opacity-75' : 'bg-cyan-500/5'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-medium text-slate-100">{n.title}</span>
                        {!n.readAt ? <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-cyan-400" /> : null}
                      </div>
                      <p className="line-clamp-2 text-xs text-slate-400">
                        {formatNotificationBody(n.type, n.body)}
                      </p>
                      <p className="text-[10px] text-slate-600">{formatDisplayDate(n.createdAt)}</p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
