import { useEffect, useState, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Room } from '../types';
import { Button } from './ui/Button';
import { Field } from './ui/Field';
import { Modal } from './ui/Modal';
import { RoomListingFields } from './RoomListingFields';
import { createRoom, updateRoom, type CreateRoomInput, type UpdateRoomInput } from '../services/rooms';
import { formatMoney } from '../lib/format';
import { RENT_CURRENCY_CODES } from '../lib/currencies';
import { fetchPropertyListingContacts } from '../services/properties';
import { uploadFileToPropertiesFolder } from '../services/uploads';
import { ROOM_BOOLEAN_ATTRIBUTES } from '../lib/propertyCategories';
import { useToast } from '../context/ToastContext';

type Props = {
  open: boolean;
  onClose: () => void;
  initial: Room | null;
  /** Required when creating a room */
  propertyId: string | null;
  /** Organization default ISO currency (listing uses this when rent override is unset). */
  organizationCurrency?: string;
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

function seedBoolAttrs(from?: Record<string, unknown>): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const { key } of ROOM_BOOLEAN_ATTRIBUTES) {
    out[key] = from?.[key] === true;
  }
  return out;
}

function compactTrueAttrs(attrs: Record<string, boolean>): Record<string, unknown> {
  const o: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(attrs)) {
    if (v) o[k] = true;
  }
  return o;
}

export function RoomFormModal({
  open,
  onClose,
  initial,
  propertyId,
  organizationCurrency = 'GHS',
  onSaved,
}: Props) {
  const toast = useToast();
  const [roomNo, setRoomNo] = useState('');
  const [floor, setFloor] = useState('');
  const [bedrooms, setBedrooms] = useState('1');
  const [bathrooms, setBathrooms] = useState('1');
  const [monthlyRent, setMonthlyRent] = useState('0');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  const [category, setCategory] = useState('APARTMENT');
  const [toilets, setToilets] = useState('1');
  const [sizeSqm, setSizeSqm] = useState('');
  const [isFurnished, setIsFurnished] = useState(false);
  const [boolAttrs, setBoolAttrs] = useState<Record<string, boolean>>(() => seedBoolAttrs());
  const [publicDescription, setPublicDescription] = useState('');
  const [protectedDescription, setProtectedDescription] = useState('');
  const [exactAddress, setExactAddress] = useState('');
  const [publicImages, setPublicImages] = useState<string[]>([]);
  const [protectedImages, setProtectedImages] = useState<string[]>([]);
  const [readyToRent, setReadyToRent] = useState(false);
  const [listedForRent, setListedForRent] = useState(false);
  const [listingContactId, setListingContactId] = useState('');
  const [securityDeposit, setSecurityDeposit] = useState('');
  const [availableFrom, setAvailableFrom] = useState('');
  const [uploadTarget, setUploadTarget] = useState<'public' | 'protected' | null>(null);
  const [rentCurrencyChoice, setRentCurrencyChoice] = useState('');

  const effectivePropertyId = propertyId ?? initial?.propertyId ?? null;

  const { data: listingContacts = [], isLoading: listingContactsLoading } = useQuery({
    queryKey: ['listing-contacts', effectivePropertyId],
    queryFn: () => fetchPropertyListingContacts(effectivePropertyId!),
    enabled: open && Boolean(effectivePropertyId),
  });

  useEffect(() => {
    if (!open) return;
    if (initial) {
      setRoomNo(initial.room_no || '');
      setFloor(initial.floor || '');
      setBedrooms(String(initial.bedrooms ?? 1));
      setBathrooms(String(initial.bathrooms ?? 1));
      setMonthlyRent(String(initial.monthlyRent ?? 0));
      setDescription(initial.notes || '');
      setCategory(initial.category || 'APARTMENT');
      setToilets(String(initial.toilets ?? 1));
      setSizeSqm(initial.sizeSqm != null && Number.isFinite(initial.sizeSqm) ? String(initial.sizeSqm) : '');
      setIsFurnished(initial.isFurnished === true);
      setBoolAttrs(seedBoolAttrs(initial.attributes));
      setPublicDescription(initial.publicDescription || '');
      setProtectedDescription(initial.protectedDescription || '');
      setExactAddress(initial.exactAddress || '');
      setPublicImages(initial.publicImages?.length ? [...initial.publicImages] : []);
      setProtectedImages(initial.protectedImages?.length ? [...initial.protectedImages] : []);
      setReadyToRent(initial.readyToRent === true);
      setListedForRent(initial.listedForRent === true);
      setListingContactId(initial.listingContactId || '');
      setSecurityDeposit(
        initial.securityDeposit != null && Number.isFinite(initial.securityDeposit)
          ? String(initial.securityDeposit)
          : '',
      );
      setAvailableFrom(initial.availableFrom || '');
      setRentCurrencyChoice(initial.rentCurrency ?? '');
    } else {
      setRoomNo('');
      setFloor('');
      setBedrooms('1');
      setBathrooms('1');
      setMonthlyRent('0');
      setDescription('');
      setCategory('APARTMENT');
      setToilets('1');
      setSizeSqm('');
      setIsFurnished(false);
      setBoolAttrs(seedBoolAttrs());
      setPublicDescription('');
      setProtectedDescription('');
      setExactAddress('');
      setPublicImages([]);
      setProtectedImages([]);
      setReadyToRent(false);
      setListedForRent(false);
      setListingContactId('');
      setSecurityDeposit('');
      setAvailableFrom('');
      setRentCurrencyChoice('');
    }
  }, [open, initial]);

  const canSubmit = !!roomNo.trim() && !!effectivePropertyId && num(monthlyRent) >= 0;

  const onToggleAttr = useCallback((key: string, value: boolean) => {
    setBoolAttrs((prev) => ({ ...prev, [key]: value }));
  }, []);

  const handleUpload = async (which: 'public' | 'protected', file: File) => {
    setUploadTarget(which);
    try {
      const { fileUrl } = await uploadFileToPropertiesFolder(file);
      if (which === 'public') setPublicImages((p) => [...p, fileUrl]);
      else setProtectedImages((p) => [...p, fileUrl]);
    } catch (e) {
      toast.push(e instanceof Error ? e.message : 'Upload failed (check storage config).', 'error');
    } finally {
      setUploadTarget(null);
    }
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!effectivePropertyId || !canSubmit) return;
    setBusy(true);
    try {
      const attrs = compactTrueAttrs(boolAttrs);
      const sizeVal = sizeSqm.trim() ? num(sizeSqm) : undefined;
      const dep = securityDeposit.trim() ? num(securityDeposit) : undefined;
      const avail = availableFrom.trim() || undefined;

      const listingRentOverride =
        rentCurrencyChoice && rentCurrencyChoice !== organizationCurrency ? rentCurrencyChoice : undefined;

      const marketplace = {
        category,
        toilets: int(toilets, 1),
        sizeSqm: sizeVal !== undefined && sizeVal > 0 ? sizeVal : undefined,
        isFurnished,
        attributes: attrs,
        publicImages,
        protectedImages,
        publicDescription: publicDescription.trim() || undefined,
        protectedDescription: protectedDescription.trim() || undefined,
        exactAddress: exactAddress.trim() || undefined,
        readyToRent,
        listedForRent,
        securityDeposit: dep !== undefined && dep >= 0 ? dep : undefined,
        availableFrom: avail,
      };

      if (initial) {
        const body: UpdateRoomInput = {
          roomNumber: roomNo.trim(),
          monthlyRent: num(monthlyRent),
          floor: floor.trim() || undefined,
          bedrooms: int(bedrooms, 1),
          bathrooms: int(bathrooms, 1),
          description: description.trim() || undefined,
          ...marketplace,
          listingContactId: listingContactId || null,
          rentCurrency: listingRentOverride ?? null,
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
          ...marketplace,
          ...(listingContactId ? { listingContactId } : {}),
          ...(listingRentOverride ? { rentCurrency: listingRentOverride } : {}),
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
          <Field
            label={`Monthly rent (${organizationCurrency})`}
            type="number"
            step="0.01"
            min={0}
            value={monthlyRent}
            onChange={(e) => setMonthlyRent(e.target.value)}
          />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-400">
            Listing rent currency
          </label>
          <select
            value={rentCurrencyChoice}
            onChange={(e) => setRentCurrencyChoice(e.target.value)}
            className="w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/40 focus:border-cyan-500/50 focus:ring-2"
          >
            <option value="">Same as organization ({organizationCurrency})</option>
            {RENT_CURRENCY_CODES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-slate-600">
            Public browse uses this ISO currency for the amount. Use the organization default unless this unit is
            priced in another currency.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Floor" value={floor} onChange={(e) => setFloor(e.target.value)} />
          <Field label="Bedrooms" type="number" min={0} value={bedrooms} onChange={(e) => setBedrooms(e.target.value)} />
          <Field label="Bathrooms" type="number" min={0} value={bathrooms} onChange={(e) => setBathrooms(e.target.value)} />
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/50 px-3 py-2 text-sm text-slate-400">
          Rent shown on the ledger uses active tenancy balances. Base rent for this space:{' '}
          <span className="font-mono text-cyan-200">
            {formatMoney(num(monthlyRent), rentCurrencyChoice || organizationCurrency)}
          </span>{' '}
          / month
        </div>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Internal description</span>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/40 focus:border-cyan-500/50 focus:ring-2"
          />
        </label>

        <RoomListingFields
          category={category}
          onCategoryChange={setCategory}
          toilets={toilets}
          onToiletsChange={setToilets}
          sizeSqm={sizeSqm}
          onSizeSqmChange={setSizeSqm}
          isFurnished={isFurnished}
          onFurnishedChange={setIsFurnished}
          boolAttrs={boolAttrs}
          onToggleAttr={onToggleAttr}
          publicDescription={publicDescription}
          protectedDescription={protectedDescription}
          onPublicDescription={setPublicDescription}
          onProtectedDescription={setProtectedDescription}
          exactAddress={exactAddress}
          onExactAddress={setExactAddress}
          securityDeposit={securityDeposit}
          onSecurityDeposit={setSecurityDeposit}
          availableFrom={availableFrom}
          onAvailableFrom={setAvailableFrom}
          publicImages={publicImages}
          protectedImages={protectedImages}
          onRemovePublic={(i) => setPublicImages((p) => p.filter((_, j) => j !== i))}
          onRemoveProtected={(i) => setProtectedImages((p) => p.filter((_, j) => j !== i))}
          onUploadPublic={(f) => void handleUpload('public', f)}
          onUploadProtected={(f) => void handleUpload('protected', f)}
          uploadTarget={uploadTarget}
          readyToRent={readyToRent}
          listedForRent={listedForRent}
          onReadyToRent={setReadyToRent}
          onListedForRent={setListedForRent}
          listingContactId={listingContactId}
          onListingContactId={setListingContactId}
          candidates={listingContacts}
          candidatesLoading={listingContactsLoading}
        />

        <p className="text-xs text-slate-500">
          Tenant names, lease dates, and payments are managed via tenancies — this form edits the room and marketplace
          listing fields.
        </p>
      </form>
    </Modal>
  );
}
