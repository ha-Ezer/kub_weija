import { baseTemplate } from './base.template';
import { escapeHtml } from './escape';

export function tenancyExpiringTemplate(data: {
  tenantName: string;
  roomNumber: string;
  propertyName: string;
  endDate: string;
  daysRemaining: number;
  dashboardLink: string;
}): string {
  const end = escapeHtml(new Date(data.endDate).toLocaleDateString());
  return baseTemplate(`
  <h2>Tenancy Expiring Soon</h2>
  <p>Hello ${escapeHtml(data.tenantName)},</p>
  <p>Your tenancy is expiring in <strong>${data.daysRemaining} days</strong>.</p>
  <div style="background: #fef3c7; padding: 16px; border-radius: 8px; margin: 16px 0;">
    <p><strong>Room:</strong> ${escapeHtml(data.roomNumber)}</p>
    <p><strong>Property:</strong> ${escapeHtml(data.propertyName)}</p>
    <p><strong>End Date:</strong> ${end}</p>
  </div>
  <p>Please contact your property manager to discuss renewal options.</p>
  <p style="text-align: center;">
    <a href="${escapeHtml(data.dashboardLink)}" class="button">View Dashboard</a>
  </p>
`);
}
