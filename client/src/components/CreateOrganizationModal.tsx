import { useEffect, useRef, useState } from 'react';
import { Button } from './ui/Button';
import { Field } from './ui/Field';
import { Modal } from './ui/Modal';
import { Select } from './ui/Select';
import {
  ORGANIZATION_NAME_SLUG_CONFLICT_MESSAGE,
  checkOrganizationSlugTaken,
  createOrganization,
} from '../services/organizations';
import { useToast } from '../context/ToastContext';
import { ApiError } from '../lib/api';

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

type Props = {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
};

export function CreateOrganizationModal({ open, onClose, onCreated }: Props) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [currency, setCurrency] = useState<string>('GHS');
  const [busy, setBusy] = useState(false);
  const blurGen = useRef(0);

  useEffect(() => {
    if (!open) return;
    setName('');
    setNameError(null);
    setCurrency('GHS');
  }, [open]);

  async function validateNameSlugOnBlur() {
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError(null);
      return;
    }
    const slug = slugifyName(trimmed);
    const gen = ++blurGen.current;
    try {
      const taken = await checkOrganizationSlugTaken(slug);
      if (gen !== blurGen.current) return;
      setNameError(taken ? ORGANIZATION_NAME_SLUG_CONFLICT_MESSAGE : null);
    } catch {
      if (gen !== blurGen.current) return;
      setNameError(null);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const slug = slugifyName(trimmed);
    setBusy(true);
    setNameError(null);
    try {
      await createOrganization({
        name: trimmed,
        slug,
        currency,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      toast.push('Organization created — you are the property owner', 'success');
      onCreated();
      onClose();
    } catch (err) {
      if (err instanceof ApiError && (err.status === 409 || /slug already exists/i.test(err.message))) {
        setNameError(ORGANIZATION_NAME_SLUG_CONFLICT_MESSAGE);
      } else {
        toast.push(err instanceof Error ? err.message : 'Create failed', 'error');
      }
    } finally {
      setBusy(false);
    }
  }

  const slug = slugifyName(name.trim());
  const slugValid = /^[a-z0-9-]+$/.test(slug);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create organization"
      footer={
        <>
          <Button variant="ghost" type="button" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            type="submit"
            form="create-org-form"
            disabled={busy || !name.trim() || !slugValid || Boolean(nameError)}
          >
            {busy ? 'Creating…' : 'Create'}
          </Button>
        </>
      }
    >
      <p className="mb-4 text-sm text-slate-400">
        You will be added as <span className="text-slate-200">property owner</span> for this organization. You can add properties and invite managers afterward.
      </p>
      <form id="create-org-form" className="space-y-4" onSubmit={(e) => void submit(e)}>
        <div className="space-y-1.5">
          <Field
            label="Organization name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setNameError(null);
            }}
            onBlur={() => void validateNameSlugOnBlur()}
            required
          />
          {nameError ? <p className="text-xs text-rose-300/90">{nameError}</p> : null}
        </div>
        <div className="block space-y-1.5">
          <span id="create-org-currency-label" className="block text-xs font-medium uppercase tracking-wide text-slate-400">
            Default currency
          </span>
          <Select
            aria-labelledby="create-org-currency-label"
            value={currency}
            onChange={setCurrency}
            options={CURRENCY_OPTIONS}
            triggerClassName="rounded-lg"
          />
        </div>
      </form>
    </Modal>
  );
}
