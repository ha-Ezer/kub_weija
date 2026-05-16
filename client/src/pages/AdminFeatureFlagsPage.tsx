import { useCallback, useEffect, useState } from 'react';
import { Card } from '../components/ui/Card';
import { useToast } from '../context/ToastContext';
import { fetchFeatureFlags, patchFeatureFlag, type FeatureFlagRow } from '../services/admin';
import { formatDisplayDate } from '../lib/format';

export function AdminFeatureFlagsPage() {
  const toast = useToast();
  const [rows, setRows] = useState<FeatureFlagRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await fetchFeatureFlags());
    } catch (e) {
      toast.push(e instanceof Error ? e.message : 'Failed to load flags', 'error');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggle(row: FeatureFlagRow) {
    setPending(row.key);
    try {
      const updated = await patchFeatureFlag(row.key, !row.enabled);
      setRows((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      toast.push(`Updated ${row.key}`, 'success');
    } catch (e) {
      toast.push(e instanceof Error ? e.message : 'Update failed', 'error');
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Feature flags</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-400">
          Toggle platform behaviour. <span className="text-slate-300">Public vacancy browse</span> and{' '}
          <span className="text-slate-300">agent bidding</span> are enforced in the API today; add{' '}
          <code className="rounded bg-slate-900 px-1 py-0.5 font-mono text-[11px] text-cyan-200/90">
            FeatureFlagsService
          </code>{' '}
          checks for other routes as needed.
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : rows.length === 0 ? (
        <Card>
          <p className="text-sm text-slate-500">No flags defined. Run the database seed to create defaults.</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {rows.map((row) => (
            <Card key={row.id}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <h2 className="font-mono text-sm font-semibold text-cyan-200/90">{row.key}</h2>
                  <p className="mt-1 text-sm text-slate-400">{row.description ?? '—'}</p>
                  <p className="mt-2 text-[10px] text-slate-600">
                    Updated {formatDisplayDate(row.updatedAt)}
                    {row.updatedById ? ` · by ${row.updatedById.slice(0, 8)}…` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={pending === row.key}
                  onClick={() => void toggle(row)}
                  className={`shrink-0 rounded-xl px-4 py-2 text-xs font-semibold uppercase tracking-wide transition ${
                    row.enabled
                      ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-500/35 hover:bg-emerald-500/30'
                      : 'bg-slate-800 text-slate-400 ring-1 ring-slate-700 hover:bg-slate-700/80'
                  }`}
                >
                  {pending === row.key ? '…' : row.enabled ? 'On' : 'Off'}
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
