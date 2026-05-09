export function formatGhc(amount: string | number | null | undefined): string {
  const n = typeof amount === 'string' ? parseFloat(amount) : Number(amount ?? 0);
  return (Number.isFinite(n) ? n : 0).toLocaleString('en-GH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatDisplayDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function toInputDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function extractNumber(roomNo: string | null | undefined): number | null {
  if (!roomNo) return null;
  const m = String(roomNo).match(/(\d+)/);
  return m ? parseInt(m[1], 10) : null;
}

export function sortRoomsByNumber<T extends { room_no: string | null }>(rooms: T[]): T[] {
  return [...rooms].sort((a, b) => {
    const an = extractNumber(a.room_no);
    const bn = extractNumber(b.room_no);
    if (an !== null && bn !== null) return an - bn;
    if (an !== null) return -1;
    if (bn !== null) return 1;
    return (a.room_no || '').localeCompare(b.room_no || '');
  });
}
