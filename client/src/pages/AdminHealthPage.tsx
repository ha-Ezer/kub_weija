import { useCallback, useEffect, useState } from 'react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { useToast } from '../context/ToastContext';
import { fetchSystemHealth, type SystemHealthSnapshot } from '../services/admin';

export function AdminHealthPage() {
  const toast = useToast();
  const [data, setData] = useState<SystemHealthSnapshot | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await fetchSystemHealth());
    } catch (e) {
      toast.push(e instanceof Error ? e.message : 'Failed to load health', 'error');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">System health</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-400">
            Lightweight probes: PostgreSQL and BullMQ/Redis queue reachability. Use your host metrics for CPU and
            memory.
          </p>
        </div>
        <Button variant="secondary" type="button" className="text-xs" onClick={() => void load()} disabled={loading}>
          Refresh
        </Button>
      </div>

      {loading && !data ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : data ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <h2 className="text-sm font-semibold text-white">Database</h2>
            <p
              className={`mt-2 text-2xl font-bold ${
                data.database === 'ok' ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {data.database === 'ok' ? 'Healthy' : 'Unreachable'}
            </p>
            <p className="mt-2 text-xs text-slate-500">Raw query: SELECT 1</p>
          </Card>
          <Card>
            <h2 className="text-sm font-semibold text-white">Job queues (Redis)</h2>
            <ul className="mt-3 space-y-1.5 text-sm">
              {Object.entries(data.redisQueues).map(([name, st]) => (
                <li key={name} className="flex justify-between gap-4 text-slate-300">
                  <span className="font-mono text-xs text-cyan-200/90">{name}</span>
                  <span className={st === 'ok' ? 'text-emerald-300' : 'text-rose-300'}>{st}</span>
                </li>
              ))}
            </ul>
          </Card>
          <Card className="md:col-span-2">
            <h2 className="text-sm font-semibold text-white">Process</h2>
            <dl className="mt-3 grid gap-2 text-xs text-slate-400 sm:grid-cols-3">
              <div>
                <dt className="text-slate-500">Uptime</dt>
                <dd className="font-mono text-slate-200">{data.uptimeSeconds}s</dd>
              </div>
              <div>
                <dt className="text-slate-500">NODE_ENV</dt>
                <dd className="font-mono text-slate-200">{data.nodeEnv}</dd>
              </div>
              <div>
                <dt className="text-slate-500">UTC</dt>
                <dd className="font-mono text-slate-200">{data.timeUtc}</dd>
              </div>
            </dl>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
