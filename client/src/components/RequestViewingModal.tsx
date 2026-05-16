import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { createViewingRequest } from '../services/viewings';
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
};

export function RequestViewingModal({ open, onClose, roomId, propertyLabel }: Props) {
  const toast = useToast();
  const [proposedLocal, setProposedLocal] = useState(defaultProposedLocal);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open) {
      setProposedLocal(defaultProposedLocal());
      setMessage('');
    }
  }, [open]);

  const submit = async () => {
    const iso = new Date(proposedLocal).toISOString();
    if (Number.isNaN(new Date(proposedLocal).getTime())) {
      toast.push('Choose a valid date and time.', 'error');
      return;
    }
    setLoading(true);
    try {
      await createViewingRequest({
        roomId,
        proposedDate: iso,
        message: message.trim() || undefined,
      });
      toast.push('Viewing request sent.', 'success');
      setMessage('');
      setProposedLocal(defaultProposedLocal());
      onClose();
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'Could not send request.';
      toast.push(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Request a viewing" wide>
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
          <Button variant="secondary" onClick={onClose} disabled={loading}>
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
    </Modal>
  );
}
