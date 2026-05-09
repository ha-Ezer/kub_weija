import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchRooms } from '../services/rooms';
import { createTicket, type TicketPriority } from '../services/tickets';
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

export function CreateTicketModal({ open, onClose, propertyId, roomOptions, onCreated }: Props) {
  const toast = useToast();
  const qc = useQueryClient();
  const [roomId, setRoomId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TicketPriority>('MEDIUM');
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
    }
  }, [open]);

  useEffect(() => {
    if (!open || options.length !== 1) return;
    setRoomId(options[0]!.id);
  }, [open, options]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!roomId || !title.trim()) {
      toast.push('Choose a room and enter a title', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await createTicket({
        roomId,
        title: title.trim(),
        description: description.trim() || undefined,
        priority,
      });
      toast.push('Ticket created', 'success');
      await qc.invalidateQueries({ queryKey: ['tickets-grouped'] });
      await qc.invalidateQueries({ queryKey: ['tickets-my'] });
      await qc.invalidateQueries({ queryKey: ['ticket'] });
      onCreated?.();
      onClose();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not create ticket', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  const showLoading = useFetchedRooms && roomsLoading;

  return (
    <Modal open={open} title="New maintenance ticket" onClose={onClose} wide>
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
              {submitting ? 'Creating…' : 'Create ticket'}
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
