import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Coins, History, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { TokenPackCard } from '../components/TokenPackCard';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  getTokenPacks,
  purchaseTokens,
  getPurchaseHistory,
  getTokenBalance,
  type TokenPack,
  type TokenPurchase,
} from '../services/tokens';
import { formatGhc } from '../lib/format';
import { ApiError } from '../lib/api';
import { MARKETPLACE_HOME } from '../lib/marketplaceRoutes';

function recommendedPackId(packs: TokenPack[]): string | null {
  if (packs.length === 0) return null;
  let best = packs[0];
  let bestRatio = Number(best.priceAmount) / Math.max(1, best.tokenCount);
  for (const p of packs) {
    const r = Number(p.priceAmount) / Math.max(1, p.tokenCount);
    if (r < bestRatio - 1e-9) {
      best = p;
      bestRatio = r;
    }
  }
  return best.id;
}

export default function TokensPage() {
  const { tokenBalance, refreshTokenBalance } = useAuth();
  const toast = useToast();
  const [packs, setPacks] = useState<TokenPack[]>([]);
  const [purchases, setPurchases] = useState<TokenPurchase[]>([]);
  const [stats, setStats] = useState<{ totalPurchased: number; totalSpent: number } | null>(null);
  const [loadingPacks, setLoadingPacks] = useState(true);
  const [loadingPurchases, setLoadingPurchases] = useState(false);
  const [purchasingPackId, setPurchasingPackId] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const bestId = useMemo(() => recommendedPackId(packs), [packs]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await getTokenPacks();
        if (!cancelled) setPacks(data);
      } catch (err) {
        console.error(err);
        toast.push('Failed to load token packs.', 'error');
      } finally {
        if (!cancelled) setLoadingPacks(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const b = await getTokenBalance();
        if (!cancelled) setStats({ totalPurchased: b.totalPurchased, totalSpent: b.totalSpent });
      } catch {
        if (!cancelled) setStats(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tokenBalance]);

  useEffect(() => {
    if (!showHistory) return;
    let cancelled = false;
    (async () => {
      setLoadingPurchases(true);
      try {
        const data = await getPurchaseHistory();
        if (!cancelled) setPurchases(data);
      } catch (err) {
        console.error(err);
        toast.push('Could not load purchase history.', 'error');
      } finally {
        if (!cancelled) setLoadingPurchases(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showHistory]);

  const handlePurchase = async (packId: string) => {
    setPurchasingPackId(packId);
    try {
      const result = await purchaseTokens(packId);
      toast.push(`Added ${result.purchase.tokenCount} tokens to your wallet.`, 'success');
      await refreshTokenBalance();
      try {
        const b = await getTokenBalance();
        setStats({ totalPurchased: b.totalPurchased, totalSpent: b.totalSpent });
      } catch {
        /* ignore */
      }
      if (showHistory) {
        const history = await getPurchaseHistory();
        setPurchases(history);
      }
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Purchase failed. Please try again.';
      toast.push(msg, 'error');
    } finally {
      setPurchasingPackId(null);
    }
  };

  useEffect(() => {
    document.title = 'Tokens · Kivah';
  }, []);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white md:text-3xl">Token wallet</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-400">
          Purchase tokens to unlock listing contacts and request viewings.{' '}
          <Link to={MARKETPLACE_HOME} className="text-cyan-400 hover:underline">
            Browse listings
          </Link>
        </p>
      </div>

      <div className="rounded-xl border border-slate-700/50 bg-gradient-to-r from-cyan-500/10 to-indigo-500/10 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-yellow-500/20">
              <Coins className="h-8 w-8 text-yellow-500" />
            </div>
            <div>
              <p className="text-sm text-slate-400">Your balance</p>
              <p className="text-4xl font-bold text-white">{tokenBalance ?? 0}</p>
              <p className="text-sm text-slate-500">
                {(tokenBalance ?? 0) === 1 ? 'token' : 'tokens'} available
              </p>
              {stats ? (
                <p className="mt-1 text-xs text-slate-500">
                  Lifetime purchased {stats.totalPurchased} · spent {stats.totalSpent}
                </p>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="flex items-center gap-2 rounded-lg border border-slate-600 bg-slate-800/80 px-4 py-2 text-sm text-slate-300 hover:border-slate-500 hover:text-white"
          >
            <History className="h-4 w-4 shrink-0" />
            {showHistory ? 'Hide' : 'View'} history
          </button>
        </div>
      </div>

      {showHistory ? (
        <div className="rounded-xl border border-slate-700/50 bg-slate-800/50 p-6">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-white">
            <History className="h-5 w-5 text-slate-500" />
            Purchase history
          </h2>
          {loadingPurchases ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-cyan-500" />
            </div>
          ) : purchases.length === 0 ? (
            <p className="py-4 text-center text-sm text-slate-500">No purchases yet.</p>
          ) : (
            <div className="space-y-3">
              {purchases.map((purchase) => (
                <div
                  key={purchase.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-900/50 p-4"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {purchase.status === 'COMPLETED' ? (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
                    ) : (
                      <AlertCircle className="h-5 w-5 shrink-0 text-amber-400" />
                    )}
                    <div className="min-w-0">
                      <p className="font-medium text-white">{purchase.pack.name}</p>
                      <p className="text-sm text-slate-500">
                        {new Date(purchase.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-medium text-white">+{purchase.tokenCount} tokens</p>
                    <p className="text-sm text-slate-500">
                      {purchase.currency} {formatGhc(purchase.amountPaid)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      <div>
        <h2 className="mb-4 text-lg font-semibold text-white">Available packs</h2>
        {loadingPacks ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-cyan-500" />
          </div>
        ) : packs.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">No token packs are configured yet.</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {packs.map((pack) => (
              <TokenPackCard
                key={pack.id}
                pack={pack}
                onPurchase={handlePurchase}
                loading={purchasingPackId === pack.id}
                recommended={pack.id === bestId}
              />
            ))}
          </div>
        )}
      </div>

      <div className="rounded-lg border border-slate-700/50 bg-slate-800/30 p-4">
        <h3 className="mb-2 text-sm font-semibold text-slate-400">How tokens work</h3>
        <ul className="space-y-1 text-sm text-slate-500">
          <li>• One token unlocks contact details for one room listing.</li>
          <li>• Unlock access lasts for the period shown on the listing after you unlock.</li>
          <li>• You can request a viewing from the listing page once you have unlocked.</li>
          <li>• Tokens stay in your wallet until you use them.</li>
        </ul>
      </div>

      <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-center">
        <p className="text-sm text-amber-200/90">
          <strong className="text-amber-100">Demo mode:</strong> checkout is simulated; no real payment is processed.
        </p>
      </div>
    </div>
  );
}
