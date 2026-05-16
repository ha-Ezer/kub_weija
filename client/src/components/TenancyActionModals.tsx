import { type FormEvent, useEffect, useState } from 'react';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { useToast } from '../context/ToastContext';
import { recordTenancyPayment, renewTenancy, terminateTenancy } from '../services/tenancies';
import { formatDisplayDate } from '../lib/format';

type RecordPaymentProps = {
  open: boolean;
  onClose: () => void;
  tenancyId: string;
  onRecorded: () => void;
};

export function RecordPaymentModal({ open, onClose, tenancyId, onRecorded }: RecordPaymentProps) {
  const toast = useToast();
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) {
      setAmount('');
      setReference('');
      setNotes('');
    }
  }, [open]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const n = parseFloat(amount);
    if (!Number.isFinite(n) || n < 0.01) {
      toast.push('Enter a valid amount (at least 0.01)', 'error');
      return;
    }
    setBusy(true);
    try {
      await recordTenancyPayment(tenancyId, {
        amount: n,
        reference: reference.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      toast.push('Payment recorded', 'success');
      onRecorded();
      onClose();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not record payment', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="Record payment" onClose={() => !busy && onClose()}>
      <form className="space-y-4" onSubmit={(e) => void onSubmit(e)}>
        <p className="text-sm text-slate-400">
          Log money received outside the app (cash, MoMo, bank, etc.). This increases <strong className="text-slate-200">total paid</strong> and
          updates the lease balance.
        </p>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Amount</span>
          <input
            required
            type="number"
            min={0.01}
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/30 focus:ring-2"
            placeholder="0.00"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Reference (optional)</span>
          <input
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            className="w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/30 focus:ring-2"
            placeholder="Transaction ID, receipt #, …"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Note (optional)</span>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            className="w-full resize-y rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/30 focus:ring-2"
          />
        </label>
        <div className="flex flex-wrap gap-2 pt-2">
          <Button variant="primary" type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Record payment'}
          </Button>
          <Button variant="ghost" type="button" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  );
}

type RenewProps = {
  open: boolean;
  onClose: () => void;
  tenancyId: string;
  currentEndDate: string;
  onRenewed: () => void;
};

export function RenewTenancyModal({ open, onClose, tenancyId, currentEndDate, onRenewed }: RenewProps) {
  const toast = useToast();
  const [newEndDate, setNewEndDate] = useState('');
  const [additionalDue, setAdditionalDue] = useState('0');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const cur = new Date(currentEndDate);
    if (!Number.isNaN(cur.getTime())) {
      const next = new Date(cur);
      next.setDate(next.getDate() + 1);
      setNewEndDate(next.toISOString().slice(0, 10));
    } else {
      setNewEndDate('');
    }
    setAdditionalDue('0');
  }, [open, currentEndDate]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!newEndDate) {
      toast.push('Choose a new end date', 'error');
      return;
    }
    const curEnd = new Date(currentEndDate);
    const nextEnd = new Date(newEndDate);
    if (Number.isNaN(nextEnd.getTime()) || nextEnd <= curEnd) {
      toast.push('New end date must be after the current lease end date', 'error');
      return;
    }
    const add = parseFloat(additionalDue);
    if (!Number.isFinite(add) || add < 0) {
      toast.push('Additional due must be zero or a positive number', 'error');
      return;
    }
    setBusy(true);
    try {
      await renewTenancy(tenancyId, { newEndDate, additionalDue: add });
      toast.push('Lease renewed', 'success');
      onRenewed();
      onClose();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not renew lease', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="Renew lease" onClose={() => !busy && onClose()}>
      <form className="space-y-4" onSubmit={(e) => void onSubmit(e)}>
        <p className="text-sm text-slate-400">
          Current lease ends <strong className="text-slate-200">{formatDisplayDate(currentEndDate)}</strong>. Set a later end date. If you are
          extending rent for new periods, add the extra amount to <strong className="text-slate-200">total due</strong> here (use 0 if only dates
          change).
        </p>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-400">New end date</span>
          <input
            required
            type="date"
            value={newEndDate}
            onChange={(e) => setNewEndDate(e.target.value)}
            className="w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/30 focus:ring-2"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Additional total due</span>
          <input
            type="number"
            min={0}
            step="0.01"
            value={additionalDue}
            onChange={(e) => setAdditionalDue(e.target.value)}
            className="w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/30 focus:ring-2"
          />
        </label>
        <div className="flex flex-wrap gap-2 pt-2">
          <Button variant="primary" type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Renew lease'}
          </Button>
          <Button variant="ghost" type="button" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  );
}

type TerminateProps = {
  open: boolean;
  onClose: () => void;
  tenancyId: string;
  tenantLabel: string;
  roomLabel: string;
  onTerminated: () => void;
};

export function TerminateTenancyModal({ open, onClose, tenancyId, tenantLabel, roomLabel, onTerminated }: TerminateProps) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function confirmTerminate() {
    setBusy(true);
    try {
      await terminateTenancy(tenancyId);
      toast.push('Lease ended', 'success');
      onTerminated();
      onClose();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not end lease', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="End lease" onClose={() => !busy && onClose()}>
      <p className="text-sm leading-relaxed text-slate-400">
        This marks the tenancy as <strong className="text-slate-200">terminated</strong>. Balances are unchanged; adjust payments or notes separately
        if you still need to settle accounts. The room can be assigned to a new tenant after this. This action is not reversible from the UI.
      </p>
      <p className="mt-3 text-sm text-slate-300">
        Tenant: <span className="font-medium text-white">{tenantLabel}</span>
        <br />
        Room: <span className="font-medium text-white">{roomLabel}</span>
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        <Button variant="danger" type="button" disabled={busy} onClick={() => void confirmTerminate()}>
          {busy ? 'Working…' : 'End lease'}
        </Button>
        <Button variant="ghost" type="button" disabled={busy} onClick={onClose}>
          Cancel
        </Button>
      </div>
    </Modal>
  );
}
