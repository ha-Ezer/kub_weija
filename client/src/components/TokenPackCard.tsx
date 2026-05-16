import { Check, Coins } from 'lucide-react';
import { Button } from './ui/Button';
import { formatGhc } from '../lib/format';
import type { TokenPack } from '../services/tokens';

type TokenPackCardProps = {
  pack: TokenPack;
  onPurchase: (packId: string) => void;
  loading?: boolean;
  recommended?: boolean;
};

export function TokenPackCard({ pack, onPurchase, loading, recommended }: TokenPackCardProps) {
  const price = Number(pack.priceAmount);
  const pricePerToken = pack.tokenCount > 0 ? price / pack.tokenCount : 0;
  const regularPrice = pack.tokenCount * 5;
  const savings = regularPrice - price;
  const savingsPercent =
    regularPrice > 0 && savings > 0 ? Math.round((savings / regularPrice) * 100) : 0;

  return (
    <div
      className={`relative overflow-hidden rounded-xl border p-6 ${
        recommended ? 'border-cyan-500 bg-cyan-500/10' : 'border-slate-700/50 bg-slate-800/50'
      }`}
    >
      {recommended ? (
        <div className="absolute -right-8 top-4 rotate-45 bg-cyan-500 px-10 py-1 text-xs font-bold text-white">
          Best value
        </div>
      ) : null}

      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-yellow-500/20">
          <Coins className="h-6 w-6 text-yellow-500" />
        </div>
        <div>
          <p className="text-2xl font-bold text-white">{pack.tokenCount}</p>
          <p className="text-sm text-slate-400">{pack.tokenCount === 1 ? 'Token' : 'Tokens'}</p>
        </div>
      </div>

      <h3 className="mb-2 text-lg font-semibold text-white">{pack.name}</h3>

      {pack.description ? <p className="mb-4 text-sm text-slate-400">{pack.description}</p> : null}

      <div className="mb-4">
        <p className="text-3xl font-bold text-white">
          {pack.priceCurrency} {formatGhc(pack.priceAmount)}
        </p>
        <p className="text-sm text-slate-500">
          {pack.priceCurrency} {formatGhc(pricePerToken)} per token
        </p>
      </div>

      {savingsPercent > 0 ? (
        <div className="mb-4 flex items-center gap-2 text-emerald-400">
          <Check className="h-4 w-4 shrink-0" />
          <span className="text-sm font-medium">Save {savingsPercent}%</span>
        </div>
      ) : null}

      <Button
        type="button"
        onClick={() => onPurchase(pack.id)}
        disabled={loading}
        className="w-full"
        variant={recommended ? 'primary' : 'secondary'}
      >
        {loading ? 'Processing…' : 'Purchase'}
      </Button>
    </div>
  );
}
