import { useCallback, useEffect, useState } from 'react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { useToast } from '../context/ToastContext';
import { fetchJobQueues, fetchQueueStats, runScheduledJobNow } from '../services/admin';

const SCHEDULED_TYPES = [
  'expire-vacancy-ads',
  'send-tenancy-reminders',
  'balance-overdue-reminders',
  'publish-scheduled-announcements',
  'cleanup-old-notifications',
] as const;

export function AdminJobsPage() {
  const toast = useToast();
  const [queues, setQueues] = useState<string[]>([]);
  const [statsByQueue, setStatsByQueue] = useState<Record<string, unknown>>({});
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const q = await fetchJobQueues();
      setQueues(q);
      const stats: Record<string, unknown> = {};
      await Promise.all(
        q.map(async (name) => {
          try {
            stats[name] = await fetchQueueStats(name);
          } catch {
            stats[name] = { error: true };
          }
        }),
      );
      setStatsByQueue(stats);
    } catch (e) {
      toast.push(e instanceof Error ? e.message : 'Failed to load queues', 'error');
      setQueues([]);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(type: string) {
    if (!window.confirm(`Run job “${type}” now?`)) return;
    setRunning(type);
    try {
      await runScheduledJobNow(type);
      toast.push('Job triggered', 'success');
      await load();
    } catch (e) {
      toast.push(e instanceof Error ? e.message : 'Job failed to start', 'error');
    } finally {
      setRunning(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Job queues</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-400">
          BullMQ queue names and rough stats. Scheduled tasks can be triggered manually for support — use with care in
          production.
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {queues.map((q) => (
            <Card key={q}>
              <h2 className="text-sm font-semibold capitalize text-white">{q}</h2>
              <pre className="mt-2 max-h-40 overflow-auto rounded-lg bg-slate-950/80 p-3 text-[10px] leading-relaxed text-slate-400 theme-scrollbar-x">
                {JSON.stringify(statsByQueue[q], null, 2)}
              </pre>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <h2 className="text-sm font-semibold text-white">Run scheduled job</h2>
        <p className="mt-1 text-xs text-slate-500">POST /admin/jobs/run/:type — same types as the worker scheduler.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {SCHEDULED_TYPES.map((t) => (
            <Button
              key={t}
              variant="secondary"
              type="button"
              className="text-xs"
              disabled={running !== null}
              onClick={() => void run(t)}
            >
              {running === t ? '…' : t}
            </Button>
          ))}
        </div>
      </Card>
    </div>
  );
}
