import { useEffect, useState, useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Room } from '../types';
import { Button } from './ui/Button';
import { Field } from './ui/Field';
import { Modal } from './ui/Modal';
import { RoomListingFields } from './RoomListingFields';
import { createRoom, updateRoom, type CreateRoomInput, type UpdateRoomInput } from '../services/rooms';
import { ROOM_BOOLEAN_ATTRIBUTES } from '../lib/propertyCategories';
import { fetchProperty, fetchPropertyListingContacts } from '../services/properties';
import {
  formatBuildingExactAddress,
  hasBuildingLocation,
  roomUsesBuildingAddress,
} from '../lib/propertyLocation';
import { roomNumberTaken, suggestNextRoomNumber } from '../lib/roomNumbers';
import { roomDisplayedOnWebsite } from '../lib/roomListing';
import { uploadFileToPropertiesFolder } from '../services/uploads';
import { useToast } from '../context/ToastContext';

type Props = {
  open: boolean;
  onClose: () => void;
  initial: Room | null;
  /** Copy fields from this room; requires a new room number. */
  duplicateSource?: Room | null;
  /** Room numbers already on the building (for duplicate suggestions and validation). */
  existingRoomNumbers?: string[];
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

const MANAGED_ATTR_STRING_KEYS = ['listingSubtype', 'listingCondition'] as const;

function buildRoomAttributes(
  boolAttrs: Record<string, boolean>,
  listingSubtype: string,
  listingCondition: string,
  existing?: Record<string, unknown> | null,
): Record<string, unknown> {
  const managedBool = new Set(ROOM_BOOLEAN_ATTRIBUTES.map((a) => a.key));
  const prev =
    existing && typeof existing === 'object' && !Array.isArray(existing)
      ? { ...(existing as Record<string, unknown>) }
      : {};
  for (const k of managedBool) delete prev[k];
  for (const k of MANAGED_ATTR_STRING_KEYS) delete prev[k];
  const out: Record<string, unknown> = { ...prev, ...compactTrueAttrs(boolAttrs) };
  const st = listingSubtype.trim();
  if (st) out.listingSubtype = st;
  const cond = listingCondition.trim();
  if (cond) out.listingCondition = cond;
  return out;
}

function roomDescriptionText(room: Room): string {
  return (room.publicDescription || room.notes || room.protectedDescription || '').trim();
}

function applyRoomToForm(
  room: Room,
  setters: {
    setRoomNo: (v: string) => void;
    setFloor: (v: string) => void;
    setBedrooms: (v: string) => void;
    setBathrooms: (v: string) => void;
    setMonthlyRent: (v: string) => void;
    setListingDescription: (v: string) => void;
    setCategory: (v: string) => void;
    setToilets: (v: string) => void;
    setSizeSqm: (v: string) => void;
    setIsFurnished: (v: boolean) => void;
    setBoolAttrs: (v: Record<string, boolean>) => void;
    setListingSubtype: (v: string) => void;
    setListingCondition: (v: string) => void;
    setExactAddress: (v: string) => void;
    setPublicImages: (v: string[]) => void;
    setProtectedImages: (v: string[]) => void;
    setDisplayOnWebsite: (v: boolean) => void;
    setListingContactId: (v: string) => void;
    setSecurityDeposit: (v: string) => void;
    setAvailableFrom: (v: string) => void;
    setRentCurrencyChoice: (v: string) => void;
  },
  roomNo: string,
) {
  setters.setRoomNo(roomNo);
  setters.setFloor(room.floor || '');
  setters.setBedrooms(String(room.bedrooms ?? 1));
  setters.setBathrooms(String(room.bathrooms ?? 1));
  setters.setMonthlyRent(String(room.monthlyRent ?? 0));
  setters.setListingDescription(roomDescriptionText(room));
  setters.setCategory(room.category || 'APARTMENT');
  setters.setToilets(String(room.toilets ?? 1));
  setters.setSizeSqm(room.sizeSqm != null && Number.isFinite(room.sizeSqm) ? String(room.sizeSqm) : '');
  setters.setIsFurnished(room.isFurnished === true);
  setters.setBoolAttrs(seedBoolAttrs(room.attributes));
  setters.setListingSubtype(
    typeof room.attributes?.listingSubtype === 'string' ? room.attributes.listingSubtype : '',
  );
  setters.setListingCondition(
    typeof room.attributes?.listingCondition === 'string' ? room.attributes.listingCondition : '',
  );
  setters.setExactAddress(room.exactAddress || '');
  setters.setPublicImages(room.publicImages?.length ? [...room.publicImages] : []);
  setters.setProtectedImages(room.protectedImages?.length ? [...room.protectedImages] : []);
  setters.setDisplayOnWebsite(roomDisplayedOnWebsite(room));
  setters.setListingContactId(room.listingContactId || '');
  setters.setSecurityDeposit(
    room.securityDeposit != null && Number.isFinite(room.securityDeposit) ? String(room.securityDeposit) : '',
  );
  setters.setAvailableFrom(room.availableFrom || '');
  setters.setRentCurrencyChoice(room.rentCurrency ?? '');
}

function createFormSetters(
  setRoomNo: (v: string) => void,
  setFloor: (v: string) => void,
  setBedrooms: (v: string) => void,
  setBathrooms: (v: string) => void,
  setMonthlyRent: (v: string) => void,
  setListingDescription: (v: string) => void,
  setCategory: (v: string) => void,
  setToilets: (v: string) => void,
  setSizeSqm: (v: string) => void,
  setIsFurnished: (v: boolean) => void,
  setBoolAttrs: (v: Record<string, boolean>) => void,
  setListingSubtype: (v: string) => void,
  setListingCondition: (v: string) => void,
  setExactAddress: (v: string) => void,
  setPublicImages: (v: string[]) => void,
  setProtectedImages: (v: string[]) => void,
  setDisplayOnWebsite: (v: boolean) => void,
  setListingContactId: (v: string) => void,
  setSecurityDeposit: (v: string) => void,
  setAvailableFrom: (v: string) => void,
  setRentCurrencyChoice: (v: string) => void,
) {
  return {
    setRoomNo,
    setFloor,
    setBedrooms,
    setBathrooms,
    setMonthlyRent,
    setListingDescription,
    setCategory,
    setToilets,
    setSizeSqm,
    setIsFurnished,
    setBoolAttrs,
    setListingSubtype,
    setListingCondition,
    setExactAddress,
    setPublicImages,
    setProtectedImages,
    setDisplayOnWebsite,
    setListingContactId,
    setSecurityDeposit,
    setAvailableFrom,
    setRentCurrencyChoice,
  };
}

export function RoomFormModal({
  open,
  onClose,
  initial,
  duplicateSource = null,
  existingRoomNumbers = [],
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
  const [listingDescription, setListingDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [roomNoError, setRoomNoError] = useState<string | null>(null);

  const [category, setCategory] = useState('APARTMENT');
  const [toilets, setToilets] = useState('1');
  const [sizeSqm, setSizeSqm] = useState('');
  const [isFurnished, setIsFurnished] = useState(false);
  const [boolAttrs, setBoolAttrs] = useState<Record<string, boolean>>(() => seedBoolAttrs());
  const [listingSubtype, setListingSubtype] = useState('');
  const [listingCondition, setListingCondition] = useState('');
  const [exactAddress, setExactAddress] = useState('');
  const [useBuildingLocation, setUseBuildingLocation] = useState(true);
  const [publicImages, setPublicImages] = useState<string[]>([]);
  const [protectedImages, setProtectedImages] = useState<string[]>([]);
  const [displayOnWebsite, setDisplayOnWebsite] = useState(false);
  const [listingContactId, setListingContactId] = useState('');
  const [securityDeposit, setSecurityDeposit] = useState('');
  const [availableFrom, setAvailableFrom] = useState('');
  const [uploadTarget, setUploadTarget] = useState<'public' | 'protected' | null>(null);
  const [rentCurrencyChoice, setRentCurrencyChoice] = useState('');

  const isDuplicate = Boolean(duplicateSource && !initial);
  const formSetters = useMemo(
    () =>
      createFormSetters(
        setRoomNo,
        setFloor,
        setBedrooms,
        setBathrooms,
        setMonthlyRent,
        setListingDescription,
        setCategory,
        setToilets,
        setSizeSqm,
        setIsFurnished,
        setBoolAttrs,
        setListingSubtype,
        setListingCondition,
        setExactAddress,
        setPublicImages,
        setProtectedImages,
        setDisplayOnWebsite,
        setListingContactId,
        setSecurityDeposit,
        setAvailableFrom,
        setRentCurrencyChoice,
      ),
    [],
  );

  const effectiveListingCurrency = rentCurrencyChoice || organizationCurrency;

  const effectivePropertyId = propertyId ?? initial?.propertyId ?? duplicateSource?.propertyId ?? null;

  const { data: building } = useQuery({
    queryKey: ['property', effectivePropertyId],
    queryFn: () => fetchProperty(effectivePropertyId!),
    enabled: open && Boolean(effectivePropertyId),
  });

  const { data: listingContacts = [], isLoading: listingContactsLoading } = useQuery({
    queryKey: ['listing-contacts', effectivePropertyId],
    queryFn: () => fetchPropertyListingContacts(effectivePropertyId!),
    enabled: open && Boolean(effectivePropertyId),
  });

  const buildingHasLocation = hasBuildingLocation(building);
  const buildingLocationPreview =
    building && buildingHasLocation ? formatBuildingExactAddress(building) : null;

  useEffect(() => {
    if (!open) return;
    setRoomNoError(null);
    if (duplicateSource && !initial) {
      const suggested = suggestNextRoomNumber(existingRoomNumbers, duplicateSource.room_no);
      applyRoomToForm(duplicateSource, formSetters, suggested);
    } else if (initial) {
      applyRoomToForm(initial, formSetters, initial.room_no || '');
    } else {
      setRoomNo('');
      setFloor('');
      setBedrooms('1');
      setBathrooms('1');
      setMonthlyRent('0');
      setListingDescription('');
      setCategory('APARTMENT');
      setToilets('1');
      setSizeSqm('');
      setIsFurnished(false);
      setBoolAttrs(seedBoolAttrs());
      setListingSubtype('');
      setListingCondition('');
      setExactAddress('');
      setPublicImages([]);
      setProtectedImages([]);
      setDisplayOnWebsite(false);
      setListingContactId('');
      setSecurityDeposit('');
      setAvailableFrom('');
      setRentCurrencyChoice('');
    }
  }, [open, initial, duplicateSource, existingRoomNumbers, formSetters]);

  useEffect(() => {
    if (!open || !building) return;
    const ref = initial ?? duplicateSource;
    if (ref) {
      setUseBuildingLocation(roomUsesBuildingAddress(ref.exactAddress, building));
    } else {
      setUseBuildingLocation(hasBuildingLocation(building));
    }
  }, [open, initial, duplicateSource, building]);

  const numberConflict =
    !initial && roomNo.trim() && roomNumberTaken(existingRoomNumbers, roomNo);

  const canSubmit =
    !!roomNo.trim() &&
    !!effectivePropertyId &&
    num(monthlyRent) >= 0 &&
    !numberConflict;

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
    if (numberConflict) {
      setRoomNoError('This room number is already used in this building.');
      return;
    }
    setBusy(true);
    try {
      const attrs = buildRoomAttributes(
        boolAttrs,
        listingSubtype,
        listingCondition,
        (initial ?? duplicateSource)?.attributes ?? null,
      );
      const sizeVal = sizeSqm.trim() ? num(sizeSqm) : undefined;
      const dep = securityDeposit.trim() ? num(securityDeposit) : undefined;
      const avail = availableFrom.trim() || undefined;
      const desc = listingDescription.trim();

      const listingRentOverride =
        rentCurrencyChoice && rentCurrencyChoice !== organizationCurrency ? rentCurrencyChoice : undefined;

      const exactAddressForApi = useBuildingLocation
        ? initial
          ? ''
          : undefined
        : exactAddress.trim() || undefined;

      const marketplace = {
        category,
        toilets: int(toilets, 1),
        sizeSqm: sizeVal !== undefined && sizeVal > 0 ? sizeVal : undefined,
        isFurnished,
        attributes: attrs,
        publicImages,
        protectedImages,
        publicDescription: desc || undefined,
        protectedDescription: desc || undefined,
        exactAddress: exactAddressForApi,
        readyToRent: displayOnWebsite,
        listedForRent: displayOnWebsite,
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
          description: desc || undefined,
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
          description: desc || undefined,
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

  const modalTitle = initial ? 'Edit room' : isDuplicate ? 'Duplicate room' : 'Add room';

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title={modalTitle}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="room-form" disabled={busy || !canSubmit}>
            {busy ? 'Saving…' : isDuplicate ? 'Create copy' : 'Save'}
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
        {isDuplicate ? (
          <p className="rounded-xl border border-cyan-500/25 bg-cyan-500/10 px-3 py-2 text-sm text-cyan-100/90">
            Copying from room <strong className="text-white">{duplicateSource?.room_no}</strong>. Choose a unique room
            number — other fields are pre-filled.
          </p>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Field
              label="Room number"
              value={roomNo}
              onChange={(e) => {
                setRoomNo(e.target.value);
                setRoomNoError(null);
              }}
              required
            />
            {roomNoError || numberConflict ? (
              <p className="mt-1 text-xs text-rose-400">
                {roomNoError ?? 'Room number already exists in this building.'}
              </p>
            ) : null}
          </div>
          <Field
            label={`Monthly rent (${effectiveListingCurrency})`}
            type="number"
            step="0.01"
            min={0}
            value={monthlyRent}
            onChange={(e) => setMonthlyRent(e.target.value)}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Floor" value={floor} onChange={(e) => setFloor(e.target.value)} />
          <Field label="Bedrooms" type="number" min={0} value={bedrooms} onChange={(e) => setBedrooms(e.target.value)} />
          <Field label="Bathrooms" type="number" min={0} value={bathrooms} onChange={(e) => setBathrooms(e.target.value)} />
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Description</span>
          <textarea
            rows={3}
            value={listingDescription}
            onChange={(e) => setListingDescription(e.target.value)}
            placeholder="Shown on the website and in your room notes…"
            className="w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/40 focus:border-cyan-500/50 focus:ring-2"
          />
        </label>

        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-800 bg-slate-950/40 px-3 py-3">
          <input
            type="checkbox"
            checked={displayOnWebsite}
            onChange={(e) => setDisplayOnWebsite(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-900 text-cyan-500"
          />
          <span className="text-sm text-slate-300">
            <span className="font-medium text-white">Display on Website</span>
            <span className="mt-1 block text-xs text-slate-500">
              Room appears on public browse; seekers can request viewings and unlock contact when listed.
            </span>
          </span>
        </label>

        <RoomListingFields
          rentCurrencyCode={effectiveListingCurrency}
          organizationCurrency={organizationCurrency}
          rentCurrencyChoice={rentCurrencyChoice}
          onRentCurrencyChoice={setRentCurrencyChoice}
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
          listingSubtype={listingSubtype}
          onListingSubtypeChange={setListingSubtype}
          listingCondition={listingCondition}
          onListingConditionChange={setListingCondition}
          useBuildingLocation={useBuildingLocation}
          onUseBuildingLocationChange={setUseBuildingLocation}
          buildingLocationPreview={buildingLocationPreview}
          hasBuildingLocation={buildingHasLocation}
          exactAddress={exactAddress}
          onExactAddressChange={setExactAddress}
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
          listingContactId={listingContactId}
          onListingContactId={setListingContactId}
          candidates={listingContacts}
          candidatesLoading={listingContactsLoading}
        />
      </form>
    </Modal>
  );
}
