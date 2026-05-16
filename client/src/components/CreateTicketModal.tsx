import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchRooms } from '../services/rooms';
import { createTicket, type TicketPriority } from '../services/tickets';
import { uploadFileToTicketsFolder } from '../services/uploads';
import type { Room } from '../types';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { useToast } from '../context/ToastContext';

const PRIORITIES: { v: TicketPriority; label: string }[] = [
  { v: 'LOW', label: 'Low' },
  { v: 'MEDIUM', label: 'Medium' },
  { v: 'HIGH', label: 'High' },
  { v: 'URGENT', label: 'Urgent' },
];

const MAX_ATTACHMENTS = 25;
const MAX_BYTES = 12 * 1024 * 1024;

export type TicketRoomOption = { id: string; label: string };

type Props = {
  open: boolean;
  onClose: () => void;
  /** When set without roomOptions, loads rooms for this property. */
  propertyId: string | null;
  /** Pre-built list (e.g. tenant’s active lease rooms). */
  roomOptions?: TicketRoomOption[] | null;
  onCreated?: () => void;
};

type PendingFile = { id: string; file: File };

export function CreateTicketModal({ open, onClose, propertyId, roomOptions, onCreated }: Props) {
  const toast = useToast();
  const qc = useQueryClient();
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [roomId, setRoomId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TicketPriority>('MEDIUM');
  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const useFetchedRooms = !roomOptions && Boolean(propertyId);

  const { data: rooms = [], isLoading: roomsLoading } = useQuery({
    queryKey: ['rooms', propertyId, 'ticket-modal'],
    queryFn: () => fetchRooms(propertyId!),
    enabled: open && useFetchedRooms,
  });

  const options: TicketRoomOption[] = useMemo(() => {
    if (roomOptions) return roomOptions;
    return rooms.map((r: Room) => ({
      id: r.id,
      label: `Room ${r.room_no}${r.tenant_name ? ` · ${r.tenant_name}` : ''}`,
    }));
  }, [roomOptions, rooms]);

  useEffect(() => {
    if (!open) {
      setRoomId('');
      setTitle('');
      setDescription('');
      setPriority('MEDIUM');
      setPendingFiles([]);
    }
  }, [open]);

  useEffect(() => {
    if (!open || options.length !== 1) return;
    setRoomId(options[0]!.id);
  }, [open, options]);

  function addFiles(fileList: FileList | null) {
    if (!fileList?.length) return;
    const incoming = Array.from(fileList);
    setPendingFiles((prev) => {
      const next = [...prev];
      for (const file of incoming) {
        if (file.size > MAX_BYTES) {
          toast.push(`${file.name} is too large (max 12 MB)`, 'error');
          continue;
        }
        if (next.length >= MAX_ATTACHMENTS) {
          toast.push(`You can attach at most ${MAX_ATTACHMENTS} files.`, 'error');
          break;
        }
        next.push({ id: crypto.randomUUID(), file });
      }
      return next;
    });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!roomId || !title.trim()) {
      toast.push('Choose a room and enter a title', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const attachmentUrls: string[] = [];
      for (const { file } of pendingFiles) {
        const { fileUrl } = await uploadFileToTicketsFolder(file);
        attachmentUrls.push(fileUrl);
      }
      await createTicket({
        roomId,
        title: title.trim(),
        description: description.trim() || undefined,
        priority,
        ...(attachmentUrls.length ? { attachments: attachmentUrls } : {}),
      });
      toast.push('Issue created', 'success');
      await qc.invalidateQueries({ queryKey: ['tickets-grouped'] });
      await qc.invalidateQueries({ queryKey: ['tickets-my'] });
      await qc.invalidateQueries({ queryKey: ['ticket'] });
      onCreated?.();
      onClose();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not create issue', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  const showLoading = useFetchedRooms && roomsLoading;

  return (
    <Modal open={open} title="New maintenance issue" onClose={onClose} wide>
      {showLoading ? (
        <p className="text-sm text-slate-500">Loading rooms…</p>
      ) : options.length === 0 ? (
        <p className="text-sm text-slate-400">
          {roomOptions ? 'No active lease rooms found for your account.' : 'No rooms for this property.'}
        </p>
      ) : (
        <form className="space-y-4" onSubmit={(e) => void onSubmit(e)}>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Room</span>
            <select
              required
              value={roomId}
              onChange={(e) => setRoomId(e.target.value)}
              className="w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/30 focus:ring-2"
            >
              <option value="">Select room…</option>
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Title</span>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/30 focus:ring-2"
              placeholder="e.g. Leak under kitchen sink"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Description (optional)</span>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="w-full resize-y rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/30 focus:ring-2"
              placeholder="Details for the maintenance team…"
            />
          </label>

          <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/40 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Attachments (optional)</p>
                <p className="mt-1 text-xs text-slate-500">
                  Photos or PDFs. Files upload when you create the issue. Max {MAX_ATTACHMENTS} files, 12 MB each.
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
                  accept="image/*,application/pdf,.doc,.docx"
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
                  disabled={submitting || pendingFiles.length >= MAX_ATTACHMENTS}
                  onClick={() => cameraInputRef.current?.click()}
                >
                  Take photo
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  className="whitespace-nowrap text-xs sm:text-sm"
                  disabled={submitting || pendingFiles.length >= MAX_ATTACHMENTS}
                  onClick={() => fileInputRef.current?.click()}
                >
                  Add files
                </Button>
              </div>
            </div>
            {pendingFiles.length === 0 ? (
              <p className="text-xs text-slate-600">No files selected.</p>
            ) : (
              <ul className="space-y-2">
                {pendingFiles.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/90 bg-slate-900/50 px-3 py-2 text-sm"
                  >
                    <span className="truncate text-slate-300" title={p.file.name}>
                      {p.file.name}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      className="shrink-0 text-rose-300 hover:text-rose-200"
                      disabled={submitting}
                      onClick={() => setPendingFiles((prev) => prev.filter((x) => x.id !== p.id))}
                    >
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Priority</span>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as TicketPriority)}
              className="w-full rounded-lg border border-slate-700/80 bg-slate-950/80 px-3 py-2.5 text-sm text-slate-100 outline-none ring-cyan-500/30 focus:ring-2"
            >
              {PRIORITIES.map((p) => (
                <option key={p.v} value={p.v}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-wrap gap-2 pt-2">
            <Button variant="primary" type="submit" disabled={submitting}>
              {submitting ? 'Creating…' : 'Create issue'}
            </Button>
            <Button variant="ghost" type="button" disabled={submitting} onClick={onClose}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
