import { PROPERTY_CATEGORY_OPTIONS, ROOM_BOOLEAN_ATTRIBUTES } from '../lib/propertyCategories';
import { Field } from './ui/Field';
import type { ListingContactCandidate } from '../services/properties';

type Props = {
  category: string;
  onCategoryChange: (v: string) => void;
  toilets: string;
  onToiletsChange: (v: string) => void;
  sizeSqm: string;
  onSizeSqmChange: (v: string) => void;
  isFurnished: boolean;
  onFurnishedChange: (v: boolean) => void;
  boolAttrs: Record<string, boolean>;
  onToggleAttr: (key: string, value: boolean) => void;
  publicDescription: string;
  protectedDescription: string;
  onPublicDescription: (v: string) => void;
  onProtectedDescription: (v: string) => void;
  exactAddress: string;
  onExactAddress: (v: string) => void;
  securityDeposit: string;
  onSecurityDeposit: (v: string) => void;
  availableFrom: string;
  onAvailableFrom: (v: string) => void;
  publicImages: string[];
  protectedImages: string[];
  onRemovePublic: (index: number) => void;
  onRemoveProtected: (index: number) => void;
  onUploadPublic: (file: File) => void;
  onUploadProtected: (file: File) => void;
  uploadTarget: 'public' | 'protected' | null;
  readyToRent: boolean;
  listedForRent: boolean;
  onReadyToRent: (v: boolean) => void;
  onListedForRent: (v: boolean) => void;
  listingContactId: string;
  onListingContactId: (v: string) => void;
  candidates: ListingContactCandidate[];
  candidatesLoading: boolean;
};

export function RoomListingFields({
  category,
  onCategoryChange,
  toilets,
  onToiletsChange,
  sizeSqm,
  onSizeSqmChange,
  isFurnished,
  onFurnishedChange,
  boolAttrs,
  onToggleAttr,
  publicDescription,
  protectedDescription,
  onPublicDescription,
  onProtectedDescription,
  exactAddress,
  onExactAddress,
  securityDeposit,
  onSecurityDeposit,
  availableFrom,
  onAvailableFrom,
  publicImages,
  protectedImages,
  onRemovePublic,
  onRemoveProtected,
  onUploadPublic,
  onUploadProtected,
  uploadTarget,
  readyToRent,
  listedForRent,
  onReadyToRent,
  onListedForRent,
  listingContactId,
  onListingContactId,
  candidates,
  candidatesLoading,
}: Props) {
  return (
    <div className="space-y-5 border-t border-slate-800 pt-5">
      <div>
        <h3 className="text-sm font-semibold text-white">Marketplace listing</h3>
        <p className="mt-1 text-xs text-slate-500">
          Public fields power <span className="text-cyan-400/90">/browse</span>. Protected content is visible only after a
          token unlock.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block space-y-1.5">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Category</span>
          <select
            value={category}
            onChange={(e) => onCategoryChange(e.target.value)}
            className="w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/40 focus:border-cyan-500/50 focus:ring-2"
          >
            {PROPERTY_CATEGORY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Size (m²)" type="number" min={0} step="0.1" value={sizeSqm} onChange={(e) => onSizeSqmChange(e.target.value)} />
          <Field label="Toilets" type="number" min={0} value={toilets} onChange={(e) => onToiletsChange(e.target.value)} />
        </div>
      </div>

      <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-300">
        <input
          type="checkbox"
          checked={isFurnished}
          onChange={(e) => onFurnishedChange(e.target.checked)}
          className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-cyan-500"
        />
        Furnished
      </label>

      <div>
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-400">Features</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {ROOM_BOOLEAN_ATTRIBUTES.map(({ key, label }) => (
            <label key={key} className="flex cursor-pointer items-center gap-2 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={boolAttrs[key] ?? false}
                onChange={(e) => onToggleAttr(key, e.target.checked)}
                className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-cyan-500"
              />
              {label}
            </label>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block space-y-1.5 sm:col-span-2">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Public description</span>
          <textarea
            rows={3}
            value={publicDescription}
            onChange={(e) => onPublicDescription(e.target.value)}
            className="w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/40 focus:border-cyan-500/50 focus:ring-2"
            placeholder="Shown on browse before unlock…"
          />
        </label>
        <label className="block space-y-1.5 sm:col-span-2">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Protected description</span>
          <textarea
            rows={3}
            value={protectedDescription}
            onChange={(e) => onProtectedDescription(e.target.value)}
            className="w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/40 focus:border-cyan-500/50 focus:ring-2"
            placeholder="Only visible after unlock…"
          />
        </label>
      </div>

      <Field
        label="Exact address (optional — only shown after unlock)"
        value={exactAddress}
        onChange={(e) => onExactAddress(e.target.value)}
        placeholder="Street, GPS directions…"
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Security deposit (GHC)"
          type="number"
          min={0}
          step="0.01"
          value={securityDeposit}
          onChange={(e) => onSecurityDeposit(e.target.value)}
        />
        <Field label="Available from" type="date" value={availableFrom} onChange={(e) => onAvailableFrom(e.target.value)} />
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-400">Public photos</p>
          <div className="flex flex-wrap gap-2">
            {publicImages.map((url, i) => (
              <div key={`${url}-${i}`} className="group relative h-20 w-28 overflow-hidden rounded-lg border border-slate-700">
                <img src={url} alt="" className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => onRemovePublic(i)}
                  className="absolute inset-0 flex items-center justify-center bg-black/60 text-xs text-white opacity-0 transition group-hover:opacity-100"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
          <label className="mt-2 inline-block">
            <input type="file" accept="image/*" className="hidden" onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUploadPublic(f);
              e.target.value = '';
            }} />
            <span className="cursor-pointer text-xs font-medium text-cyan-400 hover:underline">
              {uploadTarget === 'public' ? 'Uploading…' : '+ Add image'}
            </span>
          </label>
        </div>
        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-400">Protected photos</p>
          <div className="flex flex-wrap gap-2">
            {protectedImages.map((url, i) => (
              <div key={`${url}-${i}`} className="group relative h-20 w-28 overflow-hidden rounded-lg border border-slate-700">
                <img src={url} alt="" className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => onRemoveProtected(i)}
                  className="absolute inset-0 flex items-center justify-center bg-black/60 text-xs text-white opacity-0 transition group-hover:opacity-100"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
          <label className="mt-2 inline-block">
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onUploadProtected(f);
                e.target.value = '';
              }}
            />
            <span className="cursor-pointer text-xs font-medium text-cyan-400 hover:underline">
              {uploadTarget === 'protected' ? 'Uploading…' : '+ Add image'}
            </span>
          </label>
        </div>
      </div>

      <div className="flex flex-wrap gap-4">
        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-300">
          <input
            type="checkbox"
            checked={readyToRent}
            onChange={(e) => onReadyToRent(e.target.checked)}
            className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-cyan-500"
          />
          Ready to rent
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-300">
          <input
            type="checkbox"
            checked={listedForRent}
            onChange={(e) => onListedForRent(e.target.checked)}
            className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-cyan-500"
          />
          Listed on marketplace
        </label>
      </div>

      <label className="block space-y-1.5">
        <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Listing contact</span>
        <select
          value={listingContactId}
          onChange={(e) => onListingContactId(e.target.value)}
          disabled={candidatesLoading}
          className="w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/40 focus:border-cyan-500/50 focus:ring-2 disabled:opacity-50"
        >
          <option value="">Default (owner / assigned manager)</option>
          {candidates.map((c) => (
            <option key={c.id} value={c.id}>
              {(c.fullName || c.email) + ` — ${c.role === 'PROPERTY_OWNER' ? 'Owner' : 'Manager'}`}
            </option>
          ))}
        </select>
        <p className="text-xs text-slate-500">Shown to seekers after they unlock this room.</p>
      </label>
    </div>
  );
}
