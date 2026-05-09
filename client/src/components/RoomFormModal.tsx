import { useEffect, useState } from 'react';
import type { Room } from '../types';
import { Button } from './ui/Button';
import { Field } from './ui/Field';
import { Modal } from './ui/Modal';
import { createRoom, updateRoom, type CreateRoomInput, type UpdateRoomInput } from '../services/rooms';
import { formatGhc } from '../lib/format';

type Props = {
  open: boolean;
  onClose: () => void;
  initial: Room | null;
  /** Required when creating a room */
  propertyId: string | null;
  onSaved: () => void;
};

function num(v: string): number {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
}

function int(v: string, fallback: number): number {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : fallback;
}

export function RoomFormModal({ open, onClose, initial, propertyId, onSaved }: Props) {
  const [roomNo, setRoomNo] = useState('');
  const [floor, setFloor] = useState('');
  const [bedrooms, setBedrooms] = useState('1');
  const [bathrooms, setBathrooms] = useState('1');
  const [monthlyRent, setMonthlyRent] = useState('0');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initial) {
      setRoomNo(initial.room_no || '');
      setFloor(initial.floor || '');
      setBedrooms(String(initial.bedrooms ?? 1));
      setBathrooms(String(initial.bathrooms ?? 1));
      setMonthlyRent(String(initial.monthlyRent ?? 0));
      setDescription(initial.notes || '');
    } else {
      setRoomNo('');
      setFloor('');
      setBedrooms('1');
      setBathrooms('1');
      setMonthlyRent('0');
      setDescription('');
    }
  }, [open, initial]);

  const effectivePropertyId = propertyId ?? initial?.propertyId ?? null;
  const canSubmit = !!roomNo.trim() && !!effectivePropertyId && num(monthlyRent) >= 0;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!effectivePropertyId || !canSubmit) return;
    setBusy(true);
    try {
      if (initial) {
        const body: UpdateRoomInput = {
          roomNumber: roomNo.trim(),
          monthlyRent: num(monthlyRent),
          floor: floor.trim() || undefined,
          bedrooms: int(bedrooms, 1),
          bathrooms: int(bathrooms, 1),
          description: description.trim() || undefined,
        };
        await updateRoom(initial.id, body);
      } else {
        const body: CreateRoomInput = {
          propertyId: effectivePropertyId,
          roomNumber: roomNo.trim(),
          monthlyRent: num(monthlyRent),
          floor: floor.trim() || undefined,
          bedrooms: int(bedrooms, 1),
          bathrooms: int(bathrooms, 1),
          description: description.trim() || undefined,
        };
        await createRoom(body);
      }
      onSaved();
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title={initial ? 'Edit room' : 'Add room'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="room-form" disabled={busy || !canSubmit}>
            {busy ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <form id="room-form" className="space-y-4" onSubmit={(e) => void submit(e)}>
        {!effectivePropertyId ? (
          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-100">
            Select a property first to add a room.
          </p>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Room number" value={roomNo} onChange={(e) => setRoomNo(e.target.value)} required />
          <Field label="Monthly rent (GHC)" type="number" step="0.01" min={0} value={monthlyRent} onChange={(e) => setMonthlyRent(e.target.value)} />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Floor" value={floor} onChange={(e) => setFloor(e.target.value)} />
          <Field label="Bedrooms" type="number" min={0} value={bedrooms} onChange={(e) => setBedrooms(e.target.value)} />
          <Field label="Bathrooms" type="number" min={0} value={bathrooms} onChange={(e) => setBathrooms(e.target.value)} />
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/50 px-3 py-2 text-sm text-slate-400">
          Rent shown on the ledger uses active tenancy balances. Base rent for this space:{' '}
          <span className="font-mono text-cyan-200">{formatGhc(num(monthlyRent))}</span> GHC / month
        </div>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Description</span>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/40 focus:border-cyan-500/50 focus:ring-2"
          />
        </label>
        <p className="text-xs text-slate-500">
          Tenant names, lease dates, and payments are managed on the server via tenancies (API) — this form only edits the room record.
        </p>
      </form>
    </Modal>
  );
}
