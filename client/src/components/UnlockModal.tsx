import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Unlock as UnlockIcon, AlertCircle, Coins, Loader2 } from 'lucide-react';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { useAuth } from '../context/AuthContext';

type UnlockModalProps = {
  open: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  roomName: string;
  propertyName: string;
};

export function UnlockModal({ open, onClose, onConfirm, roomName, propertyName }: UnlockModalProps) {
  const { tokenBalance, refreshTokenBalance } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) void refreshTokenBalance();
  }, [open, refreshTokenBalance]);

  const hasEnoughTokens = tokenBalance !== null && tokenBalance >= 1;

  const handleConfirm = async () => {
    setError(null);
    setLoading(true);
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to unlock. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Unlock contact information">
      <div className="space-y-4">
        <div className="rounded-lg bg-slate-800 p-4">
          <p className="text-sm text-slate-300">Unlock contact information for:</p>
          <p className="mt-1 font-medium text-white">
            {roomName} at {propertyName}
          </p>
        </div>

        <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 p-4">
          <h4 className="mb-2 text-sm font-medium text-cyan-400">What you&apos;ll unlock</h4>
          <ul className="space-y-1 text-sm text-slate-300">
            <li>• Contact name, phone &amp; email</li>
            <li>• Exact property address</li>
            <li>• Location on a map</li>
            <li>• Protected photos</li>
            <li>• Additional property details</li>
          </ul>
          <p className="mt-2 text-xs text-slate-400">Access length follows your unlock expiry in the app.</p>
        </div>

        <div className="flex items-center justify-between rounded-lg bg-slate-800 p-4">
          <div className="flex items-center gap-2">
            <Coins className="h-5 w-5 text-yellow-500" />
            <span className="text-sm text-slate-300">Your balance</span>
          </div>
          <span className="font-bold text-white">
            {tokenBalance === null ? '…' : tokenBalance}{' '}
            {tokenBalance === 1 ? 'token' : 'tokens'}
          </span>
        </div>

        <div className="flex items-center justify-between border-t border-slate-700 pt-4">
          <span className="text-slate-300">Cost to unlock</span>
          <span className="text-lg font-bold text-cyan-400">1 token</span>
        </div>

        {!hasEnoughTokens ? (
          <div className="flex items-start gap-2 rounded-lg bg-red-500/10 p-3 text-red-400">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="text-sm font-medium">Insufficient tokens</p>
              <p className="mt-1 text-xs">
                You need at least 1 token to unlock this listing.{' '}
                <Link to="/tokens" className="underline hover:text-red-300">
                  Purchase tokens
                </Link>
              </p>
            </div>
          </div>
        ) : null}

        {error ? (
          <div className="flex items-start gap-2 rounded-lg bg-red-500/10 p-3 text-red-400">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <p className="text-sm">{error}</p>
          </div>
        ) : null}

        <div className="flex gap-3 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={loading} className="flex-1">
            Cancel
          </Button>
          <Button onClick={handleConfirm} disabled={loading || !hasEnoughTokens} className="flex-1">
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Unlocking…
              </>
            ) : (
              <>
                <UnlockIcon className="mr-2 h-4 w-4" />
                Unlock for 1 token
              </>
            )}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
