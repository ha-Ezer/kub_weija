import { useEffect, useState } from 'react';
import { Button } from './ui/Button';
import { Field } from './ui/Field';
import { Modal } from './ui/Modal';
import { createProperty } from '../services/properties';
import { useToast } from '../context/ToastContext';

type Props = {
  open: boolean;
  onClose: () => void;
  organizationId: string | null;
  onCreated: () => void;
};

export function CreatePropertyModal({ open, onClose, organizationId, onCreated }: Props) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [district, setDistrict] = useState('');
  const [city, setCity] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName('');
    setAddress('');
    setDistrict('');
    setCity('');
    setDescription('');
  }, [open]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!organizationId || !name.trim()) return;
    setBusy(true);
    try {
      await createProperty({
        organizationId,
        name: name.trim(),
        address: address.trim() || undefined,
        district: district.trim() || undefined,
        city: city.trim() || undefined,
        country: 'Ghana',
        description: description.trim() || undefined,
      });
      toast.push('Property created', 'success');
      onCreated();
      onClose();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Create failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title="Add building"
      footer={
        <>
          <Button variant="ghost" type="button" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="create-property-form" disabled={busy || !organizationId || !name.trim()}>
            {busy ? 'Creating…' : 'Create'}
          </Button>
        </>
      }
    >
      {!organizationId ? (
        <p className="text-sm text-amber-200/90">Select an organization first.</p>
      ) : null}
      <form id="create-property-form" className="space-y-4" onSubmit={(e) => void submit(e)}>
        <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} required />
        <Field label="Street / address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Shown after unlock when rooms use building address" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="District / area" value={district} onChange={(e) => setDistrict(e.target.value)} />
          <Field label="City" value={city} onChange={(e) => setCity(e.target.value)} />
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
      </form>
    </Modal>
  );
}
