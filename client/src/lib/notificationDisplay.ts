import { KANBAN_COLUMNS } from '../services/tickets';

const ticketStatusPattern = (() => {
  const keys = KANBAN_COLUMNS.map((c) => c.key).join('|');
  return new RegExp(`\\b(${keys})\\b`, 'g');
})();

const ticketStatusToLabel = new Map<string, string>(KANBAN_COLUMNS.map((c) => [c.key, c.label]));

/** Pretty-print stored notification bodies (e.g. raw `TicketStatus` enum tokens). */
export function formatNotificationBody(type: string, body: string): string {
  if (type !== 'TICKET_UPDATE') return body;
  return body.replace(ticketStatusPattern, (m) => ticketStatusToLabel.get(m) ?? m);
}
