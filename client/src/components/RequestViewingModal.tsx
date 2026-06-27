import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { createViewingRequest, type ViewingRequest } from '../services/viewings';
import { useToast } from '../context/ToastContext';
import { ApiError } from '../lib/api';

function defaultProposedLocal(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(10, 0, 0, 0);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

type Props = {
  open: boolean;
  onClose: () => void;
  roomId: string;
  propertyLabel: string;
  onSuccess?: (viewing: ViewingRequest) => void;
};

export function RequestViewingModal({ open, onClose, roomId, propertyLabel, onSuccess }: Props) {
  const toast = useToast();
  const [proposedLocal, setProposedLocal] = useState(defaultProposedLocal);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState<ViewingRequest | null>(null);

  useEffect(() => {
    if (open) {
      setProposedLocal(defaultProposedLocal());
      setMessage('');
      setSent(null);
    }
  }, [open]);

  const handleClose = () => {
    if (loading) return;
    onClose();
  };

  const submit = async () => {
    const iso = new Date(proposedLocal).toISOString();
    if (Number.isNaN(new Date(proposedLocal).getTime())) {
      toast.push('Choose a valid date and time.', 'error');
      return;
    }
    setLoading(true);
    try {
      const viewing = await createViewingRequest({
        roomId,
        proposedDate: iso,
        message: message.trim() || undefined,
      });
      setSent(viewing);
      onSuccess?.(viewing);
      toast.push('Viewing request sent — track it under Viewings.', 'success');
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'Could not send request.';
      toast.push(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open={open} onClose={handleClose} title={sent ? 'Request sent' : 'Request a viewing'} wide>
      {sent ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-400" />
            <div>
              <p className="font-medium text-emerald-50">Your viewing request was sent</p>
              <p className="mt-1 text-sm text-emerald-100/80">
                The listing contact will be notified. You can review status and responses anytime on the Viewings page.
              </p>
            </div>
          </div>
          <dl className="grid gap-2 text-sm text-slate-300">
            <div>
              <dt className="text-xs uppercase tracking-wide text-slate-500">Property</dt>
              <dd className="text-white">{propertyLabel}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-slate-500">Proposed time</dt>
              <dd>{new Date(sent.proposedDate).toLocaleString()}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-slate-500">Status</dt>
              <dd className="font-medium text-amber-200">Pending host response</dd>
            </div>
          </dl>
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Link
              to={`/viewings?highlight=${encodeURIComponent(sent.id)}`}
              className="inline-flex items-center justify-center rounded-lg bg-gradient-to-r from-cyan-500 to-indigo-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-cyan-500/15 hover:brightness-110"
              onClick={handleClose}
            >
              View my requests
            </Link>
            <Button variant="secondary" type="button" onClick={handleClose}>
              Done
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-slate-400">{propertyLabel}</p>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-400">Preferred date &amp; time</label>
            <input
              type="datetime-local"
              value={proposedLocal}
              onChange={(e) => setProposedLocal(e.target.value)}
              className="w-full max-w-md rounded-lg border border-slate-600 bg-slate-900/50 px-3 py-2 text-sm text-white focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-400">Message (optional)</label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={3}
              maxLength={500}
              placeholder="Introduce yourself or suggest alternatives…"
              className="w-full rounded-lg border border-slate-600 bg-slate-900/50 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={handleClose} disabled={loading}>
              Cancel
            </Button>
            <Button onClick={() => void submit()} disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Sending…
                </>
              ) : (
                'Send request'
              )}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
