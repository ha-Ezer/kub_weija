import { baseTemplate } from './base.template';
import { escapeHtml } from './escape';

export function ticketCreatedTemplate(data: {
  ticketTitle: string;
  roomNumber: string;
  propertyName: string;
  createdBy: string;
  description?: string;
  ticketLink: string;
}): string {
  const desc = data.description
    ? `<p><strong>Description:</strong> ${escapeHtml(data.description)}</p>`
    : '';
  return baseTemplate(`
  <h2>New Maintenance Ticket</h2>
  <p>A new ticket has been created:</p>
  <div style="background: #f9fafb; padding: 16px; border-radius: 8px; margin: 16px 0;">
    <p><strong>Title:</strong> ${escapeHtml(data.ticketTitle)}</p>
    <p><strong>Room:</strong> ${escapeHtml(data.roomNumber)} — ${escapeHtml(data.propertyName)}</p>
    <p><strong>Created by:</strong> ${escapeHtml(data.createdBy)}</p>
    ${desc}
  </div>
  <p style="text-align: center;">
    <a href="${escapeHtml(data.ticketLink)}" class="button">View Ticket</a>
  </p>
`);
}

export function ticketUpdatedTemplate(data: {
  ticketTitle: string;
  status: string;
  updatedBy: string;
  ticketLink: string;
}): string {
  return baseTemplate(`
  <h2>Ticket Updated</h2>
  <p>A ticket you're following has been updated:</p>
  <div style="background: #f9fafb; padding: 16px; border-radius: 8px; margin: 16px 0;">
    <p><strong>Title:</strong> ${escapeHtml(data.ticketTitle)}</p>
    <p><strong>New Status:</strong> ${escapeHtml(data.status)}</p>
    <p><strong>Updated by:</strong> ${escapeHtml(data.updatedBy)}</p>
  </div>
  <p style="text-align: center;">
    <a href="${escapeHtml(data.ticketLink)}" class="button">View Ticket</a>
  </p>
`);
}
