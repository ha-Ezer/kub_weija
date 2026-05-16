import { useEffect, useMemo, useRef, useState } from 'react';
import type { Room } from '../types';
import { ApiError } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { fetchRooms } from '../services/rooms';
import { inviteTenant } from '../services/invites';
import { uploadFileToTenanciesFolder } from '../services/uploads';
import { formatGhc } from '../lib/format';
import { Button } from './ui/Button';
import { Field } from './ui/Field';
import { PhoneField, isValidPhoneNumber } from './ui/PhoneField';
import { Modal } from './ui/Modal';

type Props = {
  open: boolean;
  onClose: () => void;
  propertyId: string;
  onInvited: () => void;
};

const DOC_TYPES = [
  { value: 'lease', label: 'Lease' },
  { value: 'id', label: 'ID' },
  { value: 'receipt', label: 'Receipt' },
  { value: 'other', label: 'Other' },
] as const;

const MAX_BYTES = 12 * 1024 * 1024;
const MAX_DOCS = 20;

type PendingDoc = { id: string; file: File; title: string; fileType: string };

function leaseDateDefaults() {
  const start = new Date();
  const end = new Date(start);
  end.setFullYear(end.getFullYear() + 1);
  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
  };
}

function num(v: string): number {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : NaN;
}

function defaultTitle(file: File): string {
  const n = file.name.replace(/\.[^.]+$/, '');
  return n || 'Document';
}

async function copyInviteUrl(token: string): Promise<boolean> {
  const url = `${window.location.origin}/invite/${encodeURIComponent(token)}`;
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    return false;
  }
}

export function InviteTenantModal({ open, onClose, propertyId, onInvited }: Props) {
  const toast = useToast();
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loadRooms, setLoadRooms] = useState(false);
  const [email, setEmail] = useState('');
  const [tenantName, setTenantName] = useState('');
  const [phone, setPhone] = useState('');
  const [roomId, setRoomId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [monthlyRent, setMonthlyRent] = useState('');
  const [deposit, setDeposit] = useState('');
  const [totalDue, setTotalDue] = useState('');
  const [notes, setNotes] = useState('');
  const [pendingDocs, setPendingDocs] = useState<PendingDoc[]>([]);
  const [busy, setBusy] = useState(false);

  const vacantRooms = useMemo(
    () => rooms.filter((r) => r.status === 'vacant').sort((a, b) => a.room_no.localeCompare(b.room_no)),
    [rooms],
  );

  useEffect(() => {
    if (!open) return;
    const d = leaseDateDefaults();
    setEmail('');
    setTenantName('');
    setPhone('');
    setRoomId('');
    setStartDate(d.start);
    setEndDate(d.end);
    setMonthlyRent('');
    setDeposit('');
    setTotalDue('');
    setNotes('');
    setPendingDocs([]);
  }, [open]);

  useEffect(() => {
    if (!open || !propertyId) return;
    let cancelled = false;
    (async () => {
      setLoadRooms(true);
      try {
        const list = await fetchRooms(propertyId);
        if (!cancelled) setRooms(list);
      } catch (e) {
        if (!cancelled) {
          toast.push(e instanceof Error ? e.message : 'Failed to load rooms', 'error');
          setRooms([]);
        }
      } finally {
        if (!cancelled) setLoadRooms(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, propertyId, toast]);

  useEffect(() => {
    if (!open || loadRooms) return;
    setRoomId((prev) => {
      if (prev && vacantRooms.some((r) => r.id === prev)) return prev;
      return vacantRooms[0]?.id ?? '';
    });
  }, [open, loadRooms, vacantRooms]);

  useEffect(() => {
    if (!roomId) return;
    const r = rooms.find((x) => x.id === roomId);
    if (r?.monthlyRent != null) setMonthlyRent(String(r.monthlyRent));
    else setMonthlyRent('0');
  }, [roomId, rooms]);

  function addFiles(fileList: FileList | null) {
    if (!fileList?.length) return;
    const files = Array.from(fileList);
    setPendingDocs((prev) => {
      const next = [...prev];
      for (const file of files) {
        if (file.size > MAX_BYTES) {
          toast.push(`${file.name} is too large (max 12 MB)`, 'error');
          continue;
        }
        if (next.length >= MAX_DOCS) {
          toast.push(`You can attach at most ${MAX_DOCS} files.`, 'error');
          break;
        }
        next.push({
          id: crypto.randomUUID(),
          file,
          title: defaultTitle(file),
          fileType: file.type.startsWith('image/') ? 'id' : 'other',
        });
      }
      return next;
    });
  }

  const rentN = num(monthlyRent);
  const depositParsed = deposit.trim() === '' ? null : num(deposit);
  const totalDueParsed = totalDue.trim() === '' ? null : num(totalDue);
  const endAfterStart =
    startDate && endDate ? new Date(endDate).getTime() > new Date(startDate).getTime() : false;

  const canSubmit =
    email.trim().length > 0 &&
    !!roomId &&
    endAfterStart &&
    Number.isFinite(rentN) &&
    rentN >= 0 &&
    (depositParsed === null || (Number.isFinite(depositParsed) && depositParsed >= 0)) &&
    (totalDueParsed === null || (Number.isFinite(totalDueParsed) && totalDueParsed >= 0)) &&
    vacantRooms.length > 0;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit || !Number.isFinite(rentN)) return;
    if (phone.trim() && !isValidPhoneNumber(phone)) {
      toast.push('Enter a valid phone number with country code, or clear the field', 'error');
      return;
    }
    setBusy(true);
    try {
      const documents: Array<{ title: string; fileUrl: string; fileType: string }> = [];
      for (const d of pendingDocs) {
        const { fileUrl } = await uploadFileToTenanciesFolder(d.file);
        const title = d.title.trim() || defaultTitle(d.file);
        documents.push({ title, fileUrl, fileType: d.fileType });
      }

      const res = await inviteTenant({
        email: email.trim(),
        roomId,
        startDate,
        endDate,
        monthlyRent: rentN,
        ...(depositParsed !== null && Number.isFinite(depositParsed) ? { deposit: depositParsed } : {}),
        ...(totalDueParsed !== null && Number.isFinite(totalDueParsed) ? { totalDue: totalDueParsed } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
        ...(tenantName.trim() ? { fullName: tenantName.trim() } : {}),
        ...(phone.trim() ? { phone: phone.trim() } : {}),
        ...(documents.length ? { documents } : {}),
      });
      const copied = await copyInviteUrl(res.token);
      toast.push(
        copied
          ? 'Invitation sent. The signup link was copied to your clipboard.'
          : `Invitation sent. Share this link: ${window.location.origin}/invite/${encodeURIComponent(res.token)}`,
        'success',
      );
      onInvited();
      onClose();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : err instanceof Error ? err.message : 'Invite failed';
      toast.push(msg, 'error');
    } finally {
      setBusy(false);
    }
  }

  const selectCls =
    'w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm font-normal text-slate-100 outline-none ring-cyan-500/30 focus:ring-2 disabled:opacity-50';

  const docSelectCls =
    'w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/30 focus:ring-2';

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title="Invite tenant"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="invite-tenant-form" disabled={busy || !canSubmit}>
            {busy ? 'Please wait…' : 'Send invitation'}
          </Button>
        </>
      }
    >
      <form id="invite-tenant-form" className="space-y-4" onSubmit={(e) => void submit(e)}>
        <p className="text-sm text-slate-400">
          Email an invitation link for a vacant room. The recipient registers or signs in with that email, then accepts
          the lease terms on the invite.
        </p>

        {loadRooms ? (
          <p className="text-sm text-slate-500">Loading rooms…</p>
        ) : vacantRooms.length === 0 ? (
          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-100">
            No vacant rooms on this property. Add a room or end the current lease before inviting a tenant.
          </p>
        ) : null}

        <Field
          label="Tenant email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <div className="space-y-1.5">
          <Field
            label="Tenant name (optional)"
            type="text"
            autoComplete="name"
            value={tenantName}
            onChange={(e) => setTenantName(e.target.value)}
            placeholder="Legal name as it should appear on the lease"
          />
          <p className="text-xs text-slate-500">
            Leave blank if unknown — they can enter their name when they register. If you fill this in, it is saved on
            their profile when they accept the invite (they can update it later).
          </p>
        </div>

        <div className="space-y-1.5">
          <PhoneField label="Tenant phone (optional)" value={phone} onChange={setPhone} disabled={busy} />
          <p className="text-xs text-slate-500">
            Leave blank if you don&apos;t have it — the tenant can add their number when they register. If you enter one,
            use the country selector and a valid number; it is stored on their profile and on the lease when they accept.
          </p>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Room (vacant)</span>
          <select
            className={selectCls}
            value={roomId}
            onChange={(e) => setRoomId(e.target.value)}
            disabled={vacantRooms.length === 0 || loadRooms}
          >
            {vacantRooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.room_no}
                {r.monthlyRent != null ? ` — ${formatGhc(r.monthlyRent)} / mo` : ''}
              </option>
            ))}
          </select>
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Lease start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
          <Field label="Lease end" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
        </div>
        {!endAfterStart && startDate && endDate ? (
          <p className="text-xs text-rose-300">End date must be after start date.</p>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-3">
          <Field
            label="Monthly rent (GHC)"
            type="number"
            step="0.01"
            min={0}
            value={monthlyRent}
            onChange={(e) => setMonthlyRent(e.target.value)}
            required
          />
          <Field
            label="Deposit (optional)"
            type="number"
            step="0.01"
            min={0}
            value={deposit}
            onChange={(e) => setDeposit(e.target.value)}
          />
          <Field
            label="Total due (optional)"
            type="number"
            step="0.01"
            min={0}
            value={totalDue}
            onChange={(e) => setTotalDue(e.target.value)}
          />
        </div>

        <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/40 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Supporting documents (optional)</p>
              <p className="mt-1 text-xs text-slate-500">
                ID photos, signed lease PDFs, etc. Files upload when you send the invitation. On supported phones,
                &quot;Take photo&quot; opens the camera; you can also pick images or PDFs from files.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  addFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,application/pdf"
                multiple
                className="hidden"
                onChange={(e) => {
                  addFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <Button
                type="button"
                variant="secondary"
                className="whitespace-nowrap text-xs sm:text-sm"
                disabled={busy || pendingDocs.length >= MAX_DOCS}
                onClick={() => cameraInputRef.current?.click()}
              >
                Take photo
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="whitespace-nowrap text-xs sm:text-sm"
                disabled={busy || pendingDocs.length >= MAX_DOCS}
                onClick={() => fileInputRef.current?.click()}
              >
                Upload file
              </Button>
            </div>
          </div>

          {pendingDocs.length === 0 ? (
            <p className="text-xs text-slate-600">No files added yet.</p>
          ) : (
            <ul className="space-y-3">
              {pendingDocs.map((d) => (
                <li
                  key={d.id}
                  className="grid gap-3 rounded-lg border border-slate-800/90 bg-slate-900/40 p-3 sm:grid-cols-[1fr_8rem_auto] sm:items-end"
                >
                  <Field
                    label="Title"
                    value={d.title}
                    onChange={(e) =>
                      setPendingDocs((prev) =>
                        prev.map((x) => (x.id === d.id ? { ...x, title: e.target.value } : x)),
                      )
                    }
                  />
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Type</span>
                    <select
                      className={docSelectCls}
                      value={d.fileType}
                      onChange={(e) =>
                        setPendingDocs((prev) =>
                          prev.map((x) => (x.id === d.id ? { ...x, fileType: e.target.value } : x)),
                        )
                      }
                    >
                      {DOC_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="flex flex-col gap-1 sm:items-end sm:justify-end sm:pb-0.5">
                    <span className="truncate text-xs text-slate-500 sm:max-w-[10rem] sm:text-right" title={d.file.name}>
                      {d.file.name}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      className="text-rose-300 hover:text-rose-200"
                      disabled={busy}
                      onClick={() => setPendingDocs((prev) => prev.filter((x) => x.id !== d.id))}
                    >
                      Remove
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Notes (optional)</span>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/40 focus:border-cyan-500/50 focus:ring-2"
          />
        </label>
      </form>
    </Modal>
  );
}
