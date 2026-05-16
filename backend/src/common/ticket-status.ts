/** Human labels for Prisma `TicketStatus` (keep in sync with client kanban). */
const TICKET_STATUS_LABELS: Record<string, string> = {
  NEW: 'New',
  IN_PROGRESS: 'In progress',
  BLOCKED: 'Blocked',
  IN_REVIEW: 'In review',
  DONE: 'Done',
};

export function formatTicketStatusLabel(status: string): string {
  const known = TICKET_STATUS_LABELS[status];
  if (known) return known;
  return status
    .split('_')
    .filter(Boolean)
    .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
    .join(' ');
}
