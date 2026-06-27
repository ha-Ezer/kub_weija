import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  MapPin,
  Bed,
  Bath,
  Square,
  Tag,
  Phone,
  Mail,
  Calendar,
  Lock,
  Unlock,
  Clock,
  CheckCircle2,
  Loader2,
  ExternalLink,
  Link2,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { UnlockModal } from '../components/UnlockModal';
import { RequestViewingModal } from '../components/RequestViewingModal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  getListingWithUnlock,
  type ListingWithUnlock,
  type PropertyCategory,
} from '../services/listings';
import { unlockContact } from '../services/unlocks';
import { formatMoney } from '../lib/format';
import { listingPath, MARKETPLACE_HOME } from '../lib/marketplaceRoutes';
import {
  getActiveFacilities,
  getListingMeta,
  LISTING_META_ICONS,
} from '../lib/listingFacilities';
import { getMyViewings, type ViewingRequest, type ViewingStatus } from '../services/viewings';

const PLACEHOLDER = '/placeholder-property.svg';

const categoryLabels: Record<PropertyCategory, string> = {
  APARTMENT: 'Apartment',
  HOUSE: 'House',
  STUDIO: 'Studio',
  OFFICE: 'Office',
  SHOP: 'Shop',
  EVENT_CENTER: 'Event Center',
  WAREHOUSE: 'Warehouse',
  HOSTEL: 'Hostel',
  LAND: 'Land',
  SHORT_STAY: 'Short Stay',
};

function viewingStatusLabel(status: ViewingStatus): string {
  switch (status) {
    case 'PENDING':
      return 'Pending';
    case 'CONFIRMED':
      return 'Confirmed';
    case 'DECLINED':
      return 'Declined';
    case 'COMPLETED':
      return 'Completed';
    case 'CANCELLED':
      return 'Cancelled';
    default:
      return status;
  }
}

function activeViewingForRoom(viewings: ViewingRequest[] | undefined, roomId: string): ViewingRequest | null {
  if (!viewings?.length) return null;
  const open = viewings.filter(
    (v) => v.roomId === roomId && v.status !== 'CANCELLED' && v.status !== 'DECLINED',
  );
  if (open.length === 0) return null;
  return open.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0] ?? null;
}

export function ListingDetailPage() {
  const { roomId } = useParams<{ roomId: string }>();
  const { user, refreshTokenBalance } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();

  const [listing, setListing] = useState<ListingWithUnlock | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [showViewingModal, setShowViewingModal] = useState(false);
  const [selectedImage, setSelectedImage] = useState(0);
  const [localViewing, setLocalViewing] = useState<ViewingRequest | null>(null);

  const { data: myViewings } = useQuery({
    queryKey: ['viewings', 'mine'],
    queryFn: getMyViewings,
    enabled: Boolean(user && roomId),
  });

  const roomViewing = useMemo(
    () => localViewing ?? activeViewingForRoom(myViewings, roomId ?? ''),
    [localViewing, myViewings, roomId],
  );

  const isListingContact = useMemo(() => {
    const contactEmail = listing?.unlockDetails?.contactInfo?.email;
    if (!contactEmail || !user?.email) return false;
    return contactEmail.trim().toLowerCase() === user.email.trim().toLowerCase();
  }, [listing?.unlockDetails?.contactInfo?.email, user?.email]);

  const fetchListing = useCallback(async () => {
    if (!roomId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getListingWithUnlock(roomId);
      setListing(data);
    } catch (err) {
      setError('Failed to load listing. It may no longer be available.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [roomId]);

  useEffect(() => {
    void fetchListing();
  }, [fetchListing]);

  useEffect(() => {
    setSelectedImage(0);
    setLocalViewing(null);
  }, [roomId]);

  const handleViewingSuccess = useCallback(
    (viewing: ViewingRequest) => {
      setLocalViewing(viewing);
      void queryClient.invalidateQueries({ queryKey: ['viewings'] });
    },
    [queryClient],
  );

  useEffect(() => {
    if (!listing) return;
    const publicCount = listing.images.length;
    const extra = listing.unlocked && listing.unlockDetails ? listing.unlockDetails.protectedImages.length : 0;
    const total = Math.max(1, publicCount + extra);
    setSelectedImage((i) => Math.min(i, total - 1));
  }, [listing]);

  useEffect(() => {
    if (!listing || !roomId) {
      document.title = 'Listing · Kivah';
      return;
    }

    document.title = `${listing.property.name} · ${listing.roomNumber} · Kivah`;

    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const canonicalPath = listingPath(roomId);
    const pageUrl = origin ? `${origin}${canonicalPath}` : canonicalPath;
    const ogTitle = `${listing.property.name} · ${listing.roomNumber}`;
    const descSnippet =
      (listing.description && listing.description.trim().slice(0, 155)) ||
      `${categoryLabels[listing.category]} — ${formatMoney(listing.monthlyRent, listing.currency ?? 'GHS')}/mo · ${listing.property.city ?? listing.property.country}`;

    const touch = (create: () => HTMLMetaElement) => {
      const el = create();
      el.setAttribute('data-kivah-listing-seo', 'true');
      document.head.appendChild(el);
      return el;
    };

    const setProp = (property: string, content: string) => {
      let el = document.head.querySelector<HTMLMetaElement>(
        `meta[property="${property}"][data-kivah-listing-seo]`,
      );
      if (!el) {
        el = touch(() => {
          const m = document.createElement('meta');
          m.setAttribute('property', property);
          return m;
        });
      }
      el.content = content;
    };

    const setNameOwned = (name: string, content: string) => {
      let el = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"][data-kivah-listing-seo]`);
      if (!el) {
        el = touch(() => {
          const m = document.createElement('meta');
          m.setAttribute('name', name);
          return m;
        });
      }
      el.content = content;
    };

    setProp('og:title', ogTitle);
    setProp('og:description', descSnippet);
    setProp('og:type', 'website');
    setProp('og:url', pageUrl);
    setNameOwned('twitter:card', 'summary_large_image');

    return () => {
      document.head.querySelectorAll('meta[data-kivah-listing-seo]').forEach((n) => n.remove());
      document.title = 'Kivah';
    };
  }, [listing, roomId]);

  useEffect(() => {
    if (user) void refreshTokenBalance();
  }, [user, refreshTokenBalance]);

  const handleUnlock = async () => {
    if (!roomId) return;
    await unlockContact(roomId);
    await refreshTokenBalance();
    await fetchListing();
  };

  if (!roomId) {
    return (
      <div className="text-sm text-slate-400">
        Missing listing id.{' '}
        <Link to={MARKETPLACE_HOME} className="text-cyan-400 hover:underline">
          Back to listings
        </Link>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-24 text-slate-500">
        <Loader2 className="h-8 w-8 animate-spin text-cyan-500" />
        <span className="text-sm">Loading listing…</span>
      </div>
    );
  }

  if (error || !listing) {
    return (
      <div className="rounded-lg border border-red-500/50 bg-red-500/10 p-8 text-center">
        <p className="text-lg text-red-400">{error ?? 'Listing not found'}</p>
        <Link
          to={MARKETPLACE_HOME}
          className="mt-4 inline-flex items-center gap-2 text-sm text-cyan-400 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to listings
        </Link>
      </div>
    );
  }

  const allImages =
    listing.unlocked && listing.unlockDetails
      ? [...listing.images, ...listing.unlockDetails.protectedImages]
      : [...listing.images];
  const currentImage = allImages[selectedImage] || PLACEHOLDER;
  const location = [listing.property.district, listing.property.city].filter(Boolean).join(', ');
  const attrs = listing.attributes && typeof listing.attributes === 'object' ? listing.attributes : {};
  const facilities = getActiveFacilities(attrs);
  const listingMeta = getListingMeta(attrs);
  const LayoutIcon = LISTING_META_ICONS.layout;
  const ConditionIcon = LISTING_META_ICONS.condition;

  const viewingSection = (() => {
    if (!listing?.unlocked) return null;
    if (isListingContact) {
      return (
        <p className="mt-4 text-sm text-slate-400">
          You are the listing contact for this property. Manage incoming requests under{' '}
          <Link to="/viewings" className="font-medium text-cyan-400 hover:underline">
            Viewings → Hosting
          </Link>
          .
        </p>
      );
    }
    if (roomViewing) {
      return (
        <div className="mt-4 space-y-2 rounded-lg border border-cyan-500/25 bg-cyan-500/10 px-3 py-3">
          <p className="text-sm font-medium text-cyan-100">
            Viewing request · {viewingStatusLabel(roomViewing.status)}
          </p>
          <p className="text-xs text-slate-400">
            Proposed {new Date(roomViewing.proposedDate).toLocaleString()}
          </p>
          <Link
            to={`/viewings?highlight=${encodeURIComponent(roomViewing.id)}`}
            className="inline-flex w-full items-center justify-center rounded-lg border border-cyan-500/40 bg-slate-900/60 px-4 py-2.5 text-sm font-medium text-cyan-200 hover:bg-slate-800/80"
          >
            View request status
          </Link>
        </div>
      );
    }
    return (
      <Button onClick={() => setShowViewingModal(true)} className="mt-4 w-full">
        <Calendar className="mr-2 h-4 w-4" />
        Schedule a viewing
      </Button>
    );
  })();

  const copyListingUrl = () => {
    if (!roomId) return;
    const url = `${window.location.origin}${listingPath(roomId)}`;
    void navigator.clipboard.writeText(url).then(
      () => toast.push('Listing link copied', 'success'),
      () => toast.push('Could not copy link', 'error'),
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <Link to={MARKETPLACE_HOME} className="inline-flex items-center gap-2 text-slate-400 hover:text-cyan-400">
          <ArrowLeft className="h-4 w-4" />
          Back to listings
        </Link>
        <Button variant="secondary" type="button" className="text-xs" onClick={copyListingUrl}>
          <Link2 className="mr-2 h-3.5 w-3.5" />
          Copy listing link
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="relative aspect-video overflow-hidden rounded-xl bg-slate-800">
            <img
              src={currentImage}
              alt={`${listing.property.name} — ${listing.roomNumber}`}
              className="h-full w-full object-cover"
              onError={(e) => {
                (e.target as HTMLImageElement).src = PLACEHOLDER;
              }}
            />
            <span className="absolute left-4 top-4 rounded-full bg-slate-900/80 px-3 py-1 text-sm font-medium text-white backdrop-blur-sm">
              {categoryLabels[listing.category]}
            </span>
          </div>

          {allImages.length > 1 ? (
            <div className="flex gap-2 overflow-x-auto pb-2">
              {allImages.map((img, idx) => (
                <button
                  key={`${img}-${idx}`}
                  type="button"
                  onClick={() => setSelectedImage(idx)}
                  className={`relative h-16 w-24 shrink-0 overflow-hidden rounded-lg ${
                    selectedImage === idx ? 'ring-2 ring-cyan-500' : 'opacity-70 hover:opacity-100'
                  }`}
                >
                  <img src={img} alt="" className="h-full w-full object-cover" />
                  {idx >= listing.images.length ? (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-xs text-white">
                      <Lock className="h-3 w-3" />
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          ) : null}

          <div className="rounded-xl border border-slate-700/50 bg-slate-800/50 p-6">
            <h1 className="text-2xl font-bold text-white md:text-3xl">{listing.property.name}</h1>
            <p className="mt-1 text-lg text-slate-400">Unit {listing.roomNumber}</p>

            {location ? (
              <p className="mt-3 flex items-center gap-2 text-slate-300">
                <MapPin className="h-5 w-5 shrink-0 text-slate-500" />
                {location}, {listing.property.country}
              </p>
            ) : (
              <p className="mt-3 text-slate-400">{listing.property.country}</p>
            )}

            {listing.unlocked && listing.unlockDetails?.exactAddress ? (
              <p className="mt-2 flex items-center gap-2 text-cyan-400">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                {listing.unlockDetails.exactAddress}
              </p>
            ) : null}

            <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {listing.bedrooms > 0 ? (
                <div className="rounded-lg bg-slate-900/50 p-3 text-center">
                  <Bed className="mx-auto h-6 w-6 text-slate-500" />
                  <p className="mt-1 text-lg font-semibold text-white">{listing.bedrooms}</p>
                  <p className="text-xs text-slate-500">Bedrooms</p>
                </div>
              ) : null}
              {listing.bathrooms > 0 ? (
                <div className="rounded-lg bg-slate-900/50 p-3 text-center">
                  <Bath className="mx-auto h-6 w-6 text-slate-500" />
                  <p className="mt-1 text-lg font-semibold text-white">{listing.bathrooms}</p>
                  <p className="text-xs text-slate-500">Bathrooms</p>
                </div>
              ) : null}
              {listing.sizeSqm != null ? (
                <div className="rounded-lg bg-slate-900/50 p-3 text-center">
                  <Square className="mx-auto h-6 w-6 text-slate-500" />
                  <p className="mt-1 text-lg font-semibold text-white">{listing.sizeSqm}</p>
                  <p className="text-xs text-slate-500">Sq. metres</p>
                </div>
              ) : null}
              {listing.isFurnished ? (
                <div className="rounded-lg bg-slate-900/50 p-3 text-center">
                  <Tag className="mx-auto h-6 w-6 text-slate-500" />
                  <p className="mt-1 text-lg font-semibold text-white">Yes</p>
                  <p className="text-xs text-slate-500">Furnished</p>
                </div>
              ) : null}
            </div>

            {listing.description || (listing.unlocked && listing.unlockDetails?.protectedDescription) ? (
              <div className="mt-6">
                <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Description</h3>
                <div className="whitespace-pre-wrap text-slate-300">
                  {listing.description ? <p>{listing.description}</p> : null}
                  {listing.unlocked && listing.unlockDetails?.protectedDescription ? (
                    <p className={listing.description ? 'mt-4' : ''}>{listing.unlockDetails.protectedDescription}</p>
                  ) : null}
                </div>
              </div>
            ) : null}

            {listingMeta.subtypeLabel || listingMeta.conditionLabel || facilities.length > 0 ? (
              <div className="mt-6">
                <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
                  Facilities &amp; finish
                </h3>
                {(listingMeta.subtypeLabel || listingMeta.conditionLabel) && (
                  <div className="mb-4 flex flex-wrap gap-2">
                    {listingMeta.subtypeLabel ? (
                      <span className="inline-flex items-center gap-2 rounded-full bg-indigo-500/15 px-3 py-1.5 text-sm text-indigo-200 ring-1 ring-indigo-500/25">
                        <LayoutIcon className="h-4 w-4 shrink-0 text-indigo-300" />
                        {listingMeta.subtypeLabel}
                      </span>
                    ) : null}
                    {listingMeta.conditionLabel ? (
                      <span className="inline-flex items-center gap-2 rounded-full bg-amber-500/10 px-3 py-1.5 text-sm text-amber-100 ring-1 ring-amber-500/25">
                        <ConditionIcon className="h-4 w-4 shrink-0 text-amber-300" />
                        {listingMeta.conditionLabel}
                      </span>
                    ) : null}
                  </div>
                )}
                {facilities.length > 0 ? (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                    {facilities.map(({ key, label, icon: Icon }) => (
                      <div
                        key={key}
                        className="rounded-lg bg-slate-900/50 p-3 text-center"
                        title={label}
                      >
                        <Icon className="mx-auto h-6 w-6 text-cyan-400/90" aria-hidden />
                        <p className="mt-2 text-xs leading-snug text-slate-400">{label}</p>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-slate-700/50 bg-slate-800/50 p-6">
            <p className="text-sm text-slate-400">Monthly rent</p>
            <p className="text-3xl font-bold text-white">
              {formatMoney(listing.monthlyRent, listing.currency ?? 'GHS')}
            </p>
            {listing.securityDeposit ? (
              <p className="mt-1 text-sm text-slate-400">
                Security deposit: {formatMoney(listing.securityDeposit, listing.currency ?? 'GHS')}
              </p>
            ) : null}
            {listing.availableFrom ? (
              <p className="mt-3 flex items-center gap-2 text-sm text-slate-400">
                <Calendar className="h-4 w-4 shrink-0" />
                Available from {new Date(listing.availableFrom).toLocaleDateString()}
              </p>
            ) : null}
          </div>

          <div className="rounded-xl border border-slate-700/50 bg-slate-800/50 p-6">
            {listing.unlocked && listing.unlockDetails?.contactInfo ? (
              <>
                <div className="mb-4 flex items-center gap-2 text-emerald-400">
                  <Unlock className="h-5 w-5 shrink-0" />
                  <span className="text-sm font-medium">Contact unlocked</span>
                </div>
                <div className="space-y-3">
                  <p className="text-lg font-semibold text-white">{listing.unlockDetails.contactInfo.name}</p>
                  {listing.unlockDetails.contactInfo.phone ? (
                    <a
                      href={`tel:${listing.unlockDetails.contactInfo.phone}`}
                      className="flex items-center gap-2 text-cyan-400 hover:underline"
                    >
                      <Phone className="h-4 w-4 shrink-0" />
                      {listing.unlockDetails.contactInfo.phone}
                    </a>
                  ) : null}
                  <a
                    href={`mailto:${listing.unlockDetails.contactInfo.email}`}
                    className="flex items-center gap-2 text-cyan-400 hover:underline"
                  >
                    <Mail className="h-4 w-4 shrink-0" />
                    {listing.unlockDetails.contactInfo.email}
                  </a>
                </div>
                <p className="mt-4 flex items-center gap-1 text-xs text-slate-500">
                  <Clock className="h-3 w-3 shrink-0" />
                  Access expires {new Date(listing.unlockDetails.expiresAt).toLocaleString()}
                </p>
                {viewingSection}
              </>
            ) : listing.unlocked && listing.unlockDetails && !listing.unlockDetails.contactInfo ? (
              <>
                <div className="mb-4 flex items-center gap-2 text-amber-400">
                  <Unlock className="h-5 w-5 shrink-0" />
                  <span className="text-sm font-medium">Unlocked</span>
                </div>
                <p className="text-sm text-slate-400">
                  This listing is unlocked, but no contact person is on file yet. You can still use the address and
                  photos above.
                </p>
                {viewingSection}
              </>
            ) : (
              <>
                <div className="mb-4 flex items-center gap-2 text-slate-400">
                  <Lock className="h-5 w-5 shrink-0" />
                  <span className="text-sm font-medium">Contact hidden</span>
                </div>
                <p className="mb-4 text-sm text-slate-400">
                  Unlock this listing to view contact details, exact address, and protected photos.
                </p>
                {user ? (
                  <Button onClick={() => setShowUnlockModal(true)} className="w-full">
                    <Unlock className="mr-2 h-4 w-4" />
                    Unlock for 1 token
                  </Button>
                ) : (
                  <div className="space-y-2">
                    <Link
                      to={`/login?redirect=${encodeURIComponent(listingPath(roomId))}`}
                      className="flex w-full items-center justify-center rounded-lg bg-gradient-to-r from-cyan-500 to-indigo-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-cyan-500/15 hover:brightness-110"
                    >
                      Sign in to unlock
                    </Link>
                    <p className="text-center text-xs text-slate-500">
                      No account?{' '}
                      <Link to="/register" className="text-cyan-400 hover:underline">
                        Register
                      </Link>
                    </p>
                  </div>
                )}
              </>
            )}
          </div>

          {listing.unlocked && listing.unlockDetails?.coordinates ? (
            <div className="rounded-xl border border-slate-700/50 bg-slate-800/50 p-4">
              <h3 className="mb-2 text-sm font-semibold text-slate-400">Location</h3>
              <a
                href={`https://www.google.com/maps?q=${listing.unlockDetails.coordinates.lat},${listing.unlockDetails.coordinates.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-cyan-400 hover:underline"
              >
                <ExternalLink className="h-4 w-4 shrink-0" />
                Open in Google Maps
              </a>
            </div>
          ) : null}
        </div>
      </div>

      <UnlockModal
        open={showUnlockModal}
        onClose={() => setShowUnlockModal(false)}
        onConfirm={handleUnlock}
        roomName={`Unit ${listing.roomNumber}`}
        propertyName={listing.property.name}
      />

      <RequestViewingModal
        open={showViewingModal}
        onClose={() => setShowViewingModal(false)}
        roomId={roomId}
        propertyLabel={`${listing.property.name} · Unit ${listing.roomNumber}`}
        onSuccess={handleViewingSuccess}
      />
    </div>
  );
}
