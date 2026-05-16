import { type FormEvent, useEffect, useState } from 'react';
import { Modal } from '../components/ui/Modal';
import { Button } from '../components/ui/Button';
import { useToast } from '../context/ToastContext';
import { addTenancyDocument } from '../services/tenancies';
import { uploadFileToTenanciesFolder } from '../services/uploads';

const FILE_TYPES: { value: string; label: string }[] = [
  { value: 'lease', label: 'Lease' },
  { value: 'id', label: 'ID' },
  { value: 'receipt', label: 'Receipt' },
  { value: 'other', label: 'Other' },
];

type Props = {
  open: boolean;
  onClose: () => void;
  tenancyId: string;
  onUploaded: () => void;
  /** Dialog title (default: Upload document). */
  modalTitle?: string;
};

export function TenantDocumentUploadModal({
  open,
  onClose,
  tenancyId,
  onUploaded,
  modalTitle = 'Upload document',
}: Props) {
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [fileType, setFileType] = useState('other');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) {
      setTitle('');
      setFileType('other');
      setFile(null);
    }
  }, [open]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      toast.push('Enter a title', 'error');
      return;
    }
    if (!file) {
      toast.push('Choose a file', 'error');
      return;
    }

    setBusy(true);
    try {
      const { fileUrl } = await uploadFileToTenanciesFolder(file);
      await addTenancyDocument(tenancyId, {
        title: title.trim(),
        fileUrl,
        fileType,
      });
      toast.push('Document added', 'success');
      onUploaded();
      onClose();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title={modalTitle} onClose={() => !busy && onClose()}>
      <form className="space-y-4" onSubmit={(e) => void onSubmit(e)}>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Title</span>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/30 focus:ring-2"
            placeholder="e.g. Ghana Card copy"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Type</span>
          <select
            value={fileType}
            onChange={(e) => setFileType(e.target.value)}
            className="w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/30 focus:ring-2"
          >
            {FILE_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-400">File</span>
          <input
            type="file"
            className="w-full text-sm text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-800 file:px-3 file:py-2 file:text-xs file:font-medium file:text-slate-100"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>
        <p className="text-xs text-slate-500">
          Files are stored in your organization’s cloud bucket. If uploads are not configured on the server, ask your
          administrator to set R2 credentials.
        </p>
        <div className="flex flex-wrap gap-2 pt-2">
          <Button variant="primary" type="submit" disabled={busy}>
            {busy ? 'Uploading…' : 'Upload'}
          </Button>
          <Button variant="ghost" type="button" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  );
}
