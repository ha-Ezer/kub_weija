/** Suggest the next room number when duplicating (e.g. "A-3" → "A-4", "101" → "102"). */
export function suggestNextRoomNumber(existing: string[], fromRoomNo?: string): string {
  const trimmed = fromRoomNo?.trim();
  if (trimmed) {
    const suffix = trimmed.match(/^(.*?)(\d+)$/);
    if (suffix) {
      const base = suffix[1];
      const n = parseInt(suffix[2], 10);
      if (Number.isFinite(n)) {
        let next = n + 1;
        let candidate = `${base}${next}`;
        while (existing.some((r) => r.trim().toLowerCase() === candidate.toLowerCase())) {
          candidate = `${base}${++next}`;
        }
        return candidate;
      }
    }
    let candidate = `${trimmed}-copy`;
    let i = 2;
    while (existing.some((r) => r.trim().toLowerCase() === candidate.toLowerCase())) {
      candidate = `${trimmed}-copy-${i++}`;
    }
    return candidate;
  }

  let max = 0;
  for (const raw of existing) {
    const m = raw.trim().match(/(\d+)\s*$/);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  if (max > 0) {
    let candidate = String(max + 1);
    while (existing.some((r) => r.trim() === candidate)) {
      candidate = String(++max + 1);
    }
    return candidate;
  }
  return '';
}

export function roomNumberTaken(existing: string[], roomNo: string, ignore?: string): boolean {
  const n = roomNo.trim().toLowerCase();
  if (!n) return false;
  return existing.some((r) => {
    const x = r.trim().toLowerCase();
    if (ignore && x === ignore.trim().toLowerCase()) return false;
    return x === n;
  });
}
