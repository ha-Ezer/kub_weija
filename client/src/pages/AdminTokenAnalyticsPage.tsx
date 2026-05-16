import { useCallback, useEffect, useState } from 'react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { useToast } from '../context/ToastContext';
import { fetchTokenAnalyticsSummary, type TokenAnalyticsSummary } from '../services/admin';

function fmtMoney(amount: string, currency: string): string {
  const n = Number(amount);
  if (!Number.isFinite(n)) return amount;
  try {
    return new Intl.NumberFormat('en-GH', { style: 'currency', currency, maximumFractionDigits: 2 }).format(n);
  } catch {
    return `${currency} ${n.toFixed(2)}`;
  }
}

export function AdminTokenAnalyticsPage() {
  const toast = useToast();
  const [data, setData] = useState<TokenAnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await fetchTokenAnalyticsSummary());
    } catch (e) {
      toast.push(e instanceof Error ? e.message : 'Failed to load token analytics', 'error');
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
          <h1 className="text-2xl font-bold tracking-tight text-white">Token analytics</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-400">
            Completed token purchases, revenue by currency, contact-unlock volume, and a 14-day activity strip (GHS
            revenue in the daily table is completed purchases in Ghana Cedis only).
          </p>
        </div>
        <Button variant="secondary" type="button" className="text-xs" onClick={() => void load()} disabled={loading}>
          Refresh
        </Button>
      </div>

      {loading && !data ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : data ? (
        <>
          <p className="text-xs text-slate-500">
            Snapshot <span className="font-mono text-slate-400">{data.generatedAt}</span>
          </p>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Purchases (completed)</h2>
              <p className="mt-2 text-2xl font-bold text-white">{data.purchases.completed}</p>
              <p className="mt-1 text-xs text-slate-500">
                Last 30 days: <span className="text-slate-300">{data.purchases.completedLast30Days}</span> · All rows{' '}
                <span className="font-mono text-slate-400">{data.purchases.totalRows}</span>
              </p>
            </Card>
            <Card>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Tokens delivered</h2>
              <p className="mt-2 text-2xl font-bold text-emerald-300">{data.tokensDelivered.allTime}</p>
              <p className="mt-1 text-xs text-slate-500">
                Last 30 days: <span className="text-slate-300">{data.tokensDelivered.last30Days}</span>
              </p>
            </Card>
            <Card>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Contact unlocks</h2>
              <p className="mt-2 text-2xl font-bold text-cyan-300">{data.unlocks.allTime}</p>
              <p className="mt-1 text-xs text-slate-500">
                Last 30 days: <span className="text-slate-300">{data.unlocks.last30Days}</span> · Tokens spent (all){' '}
                <span className="text-slate-300">{data.unlocks.tokensSpentAllTime}</span>
              </p>
            </Card>
            <Card>
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Purchase pipeline</h2>
              <ul className="mt-2 space-y-1 text-xs text-slate-400">
                <li>
                  Pending <span className="font-mono text-amber-200/90">{data.purchases.pending}</span>
                </li>
                <li>
                  Failed <span className="font-mono text-rose-300/90">{data.purchases.failed}</span>
                </li>
                <li>
                  Refunded <span className="font-mono text-slate-300">{data.purchases.refunded}</span>
                </li>
              </ul>
            </Card>
          </div>

          <Card>
            <h2 className="text-sm font-semibold text-white">Revenue by currency</h2>
            <p className="mt-1 text-xs text-slate-500">Completed purchases only. Right columns: rolling last 30 days.</p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-800 text-xs uppercase tracking-wide text-slate-500">
                    <th className="py-2 pr-4 font-medium">Currency</th>
                    <th className="py-2 pr-4 font-medium">All-time revenue</th>
                    <th className="py-2 pr-4 font-medium">All-time count</th>
                    <th className="py-2 pr-4 font-medium">30d revenue</th>
                    <th className="py-2 font-medium">30d count</th>
                  </tr>
                </thead>
                <tbody className="text-slate-300">
                  {data.revenueByCurrency.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-500">
                        No completed purchases yet.
                      </td>
                    </tr>
                  ) : (
                    data.revenueByCurrency.map((row) => (
                      <tr key={row.currency} className="border-b border-slate-800/80">
                        <td className="py-2.5 pr-4 font-mono text-cyan-200/90">{row.currency}</td>
                        <td className="py-2.5 pr-4">{fmtMoney(row.completedTotal, row.currency)}</td>
                        <td className="py-2.5 pr-4">{row.purchaseCount}</td>
                        <td className="py-2.5 pr-4">
                          {fmtMoney(row.last30Days.completedTotal, row.last30Days.currency)}
                        </td>
                        <td className="py-2.5">{row.last30Days.purchaseCount}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <h2 className="text-sm font-semibold text-white">Top packs (completed)</h2>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-800 text-xs uppercase tracking-wide text-slate-500">
                      <th className="py-2 pr-3 font-medium">Pack</th>
                      <th className="py-2 pr-3 font-medium">Sales</th>
                      <th className="py-2 font-medium">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="text-slate-300">
                    {data.topPacks.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-6 text-center text-slate-500">
                          No pack sales yet.
                        </td>
                      </tr>
                    ) : (
                      data.topPacks.map((p) => (
                        <tr key={p.packId} className="border-b border-slate-800/80">
                          <td className="py-2.5 pr-3">{p.packName}</td>
                          <td className="py-2.5 pr-3 font-mono">{p.purchaseCount}</td>
                          <td className="py-2.5">{fmtMoney(p.revenueTotal, p.currency)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card>
              <h2 className="text-sm font-semibold text-white">Unlock tokens (30 days)</h2>
              <p className="mt-2 text-3xl font-bold text-white">{data.unlocks.tokensSpentLast30Days}</p>
              <p className="mt-1 text-xs text-slate-500">
                Sum of <span className="font-mono">tokensSpent</span> on unlocks with{' '}
                <span className="font-mono">unlockedAt</span> in the last 30 days (all-time:{' '}
                {data.unlocks.tokensSpentAllTime}).
              </p>
            </Card>
          </div>

          <Card>
            <h2 className="text-sm font-semibold text-white">Last 14 days (UTC days)</h2>
            <p className="mt-1 text-xs text-slate-500">
              Completed purchases count, GHS revenue only, and unlock count per calendar day (UTC).
            </p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[480px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-800 text-xs uppercase tracking-wide text-slate-500">
                    <th className="py-2 pr-4 font-medium">Date</th>
                    <th className="py-2 pr-4 font-medium">Purchases</th>
                    <th className="py-2 pr-4 font-medium">Revenue (GHS)</th>
                    <th className="py-2 font-medium">Unlocks</th>
                  </tr>
                </thead>
                <tbody className="font-mono text-xs text-slate-300">
                  {[...data.dailySeriesLast14Days].reverse().map((d) => (
                    <tr key={d.date} className="border-b border-slate-800/80">
                      <td className="py-2 pr-4 text-slate-400">{d.date}</td>
                      <td className="py-2 pr-4">{d.purchases}</td>
                      <td className="py-2 pr-4">{d.revenueGhs.toFixed(2)}</td>
                      <td className="py-2">{d.unlocks}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      ) : null}
    </div>
  );
}
