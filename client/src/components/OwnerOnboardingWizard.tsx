import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { Field } from './ui/Field';
import { Select } from './ui/Select';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiError } from '../lib/api';
import {
  ORGANIZATION_NAME_SLUG_CONFLICT_MESSAGE,
  checkOrganizationSlugTaken,
  createOrganization,
} from '../services/organizations';
import { createProperty, fetchProperties, updateProperty } from '../services/properties';
import { updatePreferences } from '../services/preferences';

const CURRENCIES = ['GHS', 'USD', 'EUR', 'GBP', 'NGN'] as const;

const CURRENCY_OPTIONS = CURRENCIES.map((c) => ({ value: c, label: c }));

function slugifyName(name: string): string {
  const s = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return s || 'my-organization';
}

type Step = 1 | 2 | 3;

type Props = {
  onFinished?: () => void;
};

export function OwnerOnboardingWizard({ onFinished }: Props = {}) {
  const { user, ready, refreshUser } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>(1);
  const [busy, setBusy] = useState(false);

  const [orgName, setOrgName] = useState('');
  const [orgNameError, setOrgNameError] = useState<string | null>(null);
  const [currency, setCurrency] = useState<string>('GHS');
  const [orgId, setOrgId] = useState<string | null>(null);
  const [propertyId, setPropertyId] = useState<string | null>(null);
  const [propertyName, setPropertyName] = useState('');
  const [propertyAddress, setPropertyAddress] = useState('');
  const [propertyDistrict, setPropertyDistrict] = useState('');
  const [propertyCity, setPropertyCity] = useState('');
  const blurGen = useRef(0);

  useEffect(() => {
    if (!ready || !user) return;
    if (searchParams.get('onboarding') !== 'owner') return;

    const prefs = user.preferences ?? {};
    if (prefs.intent !== 'owner' || prefs.onboarding?.ownerWizardCompleted) {
      const next = new URLSearchParams(searchParams);
      next.delete('onboarding');
      setSearchParams(next, { replace: true });
      return;
    }

    const saved = Number(prefs.onboarding?.ownerWizardStep) || 0;
    const initialStep = (saved >= 1 && saved <= 3 ? saved : 1) as Step;

    const next = new URLSearchParams(searchParams);
    next.delete('onboarding');
    setSearchParams(next, { replace: true });
    const primaryOrgId = prefs.primaryOrganizationId;
    if (primaryOrgId) setOrgId((prev) => prev ?? primaryOrgId);

    setStep(initialStep);
    setOpen(true);
  }, [ready, user, searchParams, setSearchParams]);

  useEffect(() => {
    if (!open || !user) return;
    const primaryOrgId = user.preferences?.primaryOrganizationId;
    if (primaryOrgId) {
      setOrgId((prev) => prev ?? primaryOrgId);
      const match = user.memberships?.find((m) => m.organization.id === primaryOrgId);
      if (match) {
        setOrgName((prev) => prev || match.organization.name);
        setCurrency(match.organization.currency || 'GHS');
      }
      return;
    }
    const ownerMembership = user.memberships?.find((m) => m.role === 'PROPERTY_OWNER');
    if (!ownerMembership) return;
    setOrgId((prev) => prev ?? ownerMembership.organization.id);
    setOrgName((prev) => prev || ownerMembership.organization.name);
    setCurrency((prev) => (prev === 'GHS' ? ownerMembership.organization.currency || 'GHS' : prev));
  }, [open, user]);

  useEffect(() => {
    if (!open || step !== 2 || !orgId) return;
    let cancelled = false;
    (async () => {
      try {
        const props = await fetchProperties({ organizationId: orgId, limit: 50 });
        const p = props[0];
        if (cancelled || !p) return;
        setPropertyId(p.id);
        setPropertyName(p.name);
        setPropertyAddress(p.address ?? '');
        setPropertyDistrict(p.district ?? '');
        setPropertyCity(p.city ?? '');
      } catch {
        /* keep draft fields */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, step, orgId]);

  async function goBack() {
    if (step <= 1 || busy) return;
    const prev = (step - 1) as Step;
    setBusy(true);
    try {
      await updatePreferences({ ownerWizardStep: prev });
      await refreshUser();
      setStep(prev);
    } catch (e) {
      toast.push(e instanceof Error ? e.message : 'Could not go back', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function continueFromOrgStep() {
    setBusy(true);
    try {
      await updatePreferences({ ownerWizardStep: 2 });
      await refreshUser();
      setStep(2);
    } catch (e) {
      toast.push(e instanceof Error ? e.message : 'Could not continue', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function validateOrgNameOnBlur() {
    const trimmed = orgName.trim();
    if (!trimmed) {
      setOrgNameError(null);
      return;
    }
    const slug = slugifyName(trimmed);
    const gen = ++blurGen.current;
    try {
      const taken = await checkOrganizationSlugTaken(slug);
      if (gen !== blurGen.current) return;
      setOrgNameError(taken ? ORGANIZATION_NAME_SLUG_CONFLICT_MESSAGE : null);
    } catch {
      if (gen !== blurGen.current) return;
      setOrgNameError(null);
    }
  }

  async function handleCreateOrg() {
    const trimmed = orgName.trim();
    if (!trimmed) return;
    const slug = slugifyName(trimmed);
    if (!/^[a-z0-9-]+$/.test(slug)) return;
    setBusy(true);
    setOrgNameError(null);
    try {
      const res = (await createOrganization({
        name: trimmed,
        slug,
        currency,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      })) as { id: string };
      setOrgId(res.id);
      await updatePreferences({ ownerWizardStep: 2, primaryOrganizationId: res.id });
      await refreshUser();
      setStep(2);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 409 || /slug already exists/i.test(e.message))) {
        setOrgNameError(ORGANIZATION_NAME_SLUG_CONFLICT_MESSAGE);
      } else {
        toast.push(e instanceof Error ? e.message : 'Could not create organization', 'error');
      }
    } finally {
      setBusy(false);
    }
  }

  async function saveBuildingAndAdvance() {
    if (!orgId || !propertyName.trim()) return;
    setBusy(true);
    try {
      const payload = {
        name: propertyName.trim(),
        address: propertyAddress.trim() || undefined,
        district: propertyDistrict.trim() || undefined,
        city: propertyCity.trim() || undefined,
        country: 'Ghana',
      };
      if (propertyId) {
        await updateProperty(propertyId, payload);
      } else {
        const created = await createProperty({ organizationId: orgId, ...payload });
        setPropertyId(created.id);
      }
      await updatePreferences({ ownerWizardStep: 3 });
      await refreshUser();
      setStep(3);
    } catch (e) {
      toast.push(e instanceof Error ? e.message : 'Could not save building', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function finishWizard() {
    setBusy(true);
    try {
      await updatePreferences({ ownerWizardCompleted: true, ownerWizardStep: 0 });
      await refreshUser();
      setOpen(false);
      onFinished?.();
      toast.push('Setup complete — add rooms from Properties.', 'success');
    } finally {
      setBusy(false);
    }
  }

  async function skipWizard() {
    setBusy(true);
    try {
      await updatePreferences({ ownerWizardCompleted: true, ownerWizardStep: 0 });
      await refreshUser();
      setOpen(false);
      onFinished?.();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => void skipWizard()}
      title={`Property owner setup (${step}/3)`}
      wide
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" type="button" disabled={busy} onClick={() => void skipWizard()}>
              Skip for now
            </Button>
            {step > 1 ? (
              <Button variant="secondary" type="button" disabled={busy} onClick={() => void goBack()}>
                Back
              </Button>
            ) : null}
          </div>
          {step === 1 ? (
            <Button
              variant="primary"
              type="button"
              disabled={busy || !orgName.trim() || Boolean(orgNameError)}
              onClick={() => void (orgId ? continueFromOrgStep() : handleCreateOrg())}
            >
              {busy ? 'Saving…' : orgId ? 'Continue' : 'Create organization'}
            </Button>
          ) : null}
          {step === 2 ? (
            <Button
              variant="primary"
              type="button"
              disabled={busy || !propertyName.trim()}
              onClick={() => void saveBuildingAndAdvance()}
            >
              {busy ? 'Saving…' : propertyId ? 'Save & continue' : 'Add building'}
            </Button>
          ) : null}
          {step === 3 ? (
            <Button variant="primary" type="button" disabled={busy} onClick={() => void finishWizard()}>
              {busy ? 'Saving…' : 'Finish'}
            </Button>
          ) : null}
        </div>
      }
    >
      {step === 1 ? (
        <div className="space-y-4 text-sm">
          <p className="text-slate-400">
            An organization groups your buildings and team. You will be the property owner for this organization.
          </p>
          <Field
            label="Organization name"
            value={orgName}
            onChange={(e) => {
              setOrgName(e.target.value);
              setOrgNameError(null);
            }}
            onBlur={() => void validateOrgNameOnBlur()}
            required
          />
          {orgNameError ? <p className="text-xs text-rose-300/90">{orgNameError}</p> : null}
          <div className="block space-y-1.5">
            <span id="owner-wizard-currency-label" className="block text-xs font-medium uppercase tracking-wide text-slate-400">
              Default currency
            </span>
            <Select
              aria-labelledby="owner-wizard-currency-label"
              value={currency}
              onChange={setCurrency}
              options={CURRENCY_OPTIONS}
              triggerClassName="rounded-lg"
            />
          </div>
        </div>
      ) : null}

      {step === 2 ? (
        <div className="space-y-4 text-sm">
          <p className="text-slate-400">
            Add your first building and where it is located. This address is reused on the public listings page and for
            unlock directions — you will not need to re-enter it for every room unless a unit has a different location.
          </p>
          <Field label="Building name" value={propertyName} onChange={(e) => setPropertyName(e.target.value)} required />
          <Field
            label="Street / address"
            value={propertyAddress}
            onChange={(e) => setPropertyAddress(e.target.value)}
            placeholder="Street name, house number, landmarks…"
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="District / area"
              value={propertyDistrict}
              onChange={(e) => setPropertyDistrict(e.target.value)}
              placeholder="e.g. East Legon"
            />
            <Field label="City" value={propertyCity} onChange={(e) => setPropertyCity(e.target.value)} placeholder="e.g. Accra" />
          </div>
        </div>
      ) : null}

      {step === 3 ? (
        <div className="space-y-3 text-sm text-slate-300">
          <p className="font-medium text-white">Your organization and first building are ready.</p>
          <p className="text-slate-400">
            When you turn on <span className="text-slate-200">Display on Website</span> for a room, it can show on the
            public homepage — one place where far more people browse for housing than you could reach on your own.
          </p>
          <p className="text-slate-400">
            Next:{' '}
            <Link to="/properties" className="font-medium text-cyan-400 hover:text-cyan-300">
              Buildings
            </Link>{' '}
            → open the building → add rooms (use the building address for each unit) → enable Display on Website when you
            want them live.
          </p>
        </div>
      ) : null}
    </Modal>
  );
}
