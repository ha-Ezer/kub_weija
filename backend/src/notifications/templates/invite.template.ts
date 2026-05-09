import { baseTemplate } from './base.template';
import { escapeHtml } from './escape';

export function inviteTemplate(data: {
  inviterName: string;
  organizationName: string;
  propertyName?: string;
  roomNumber?: string;
  role: string;
  inviteLink: string;
  expiresAt: string;
}): string {
  const inviterName = escapeHtml(data.inviterName);
  const organizationName = escapeHtml(data.organizationName);
  const role = escapeHtml(data.role);
  const propertyBlock = data.propertyName
    ? `<p>Property: ${escapeHtml(data.propertyName)}</p>`
    : '';
  const roomBlock = data.roomNumber ? `<p>Room: ${escapeHtml(data.roomNumber)}</p>` : '';
  const expires = escapeHtml(new Date(data.expiresAt).toLocaleDateString());
  const link = escapeHtml(data.inviteLink);

  return baseTemplate(`
  <h2>You've Been Invited!</h2>
  <p>
    <strong>${inviterName}</strong> has invited you to join
    <strong>${organizationName}</strong> as a <strong>${role}</strong>.
  </p>
  ${propertyBlock}
  ${roomBlock}
  <p style="text-align: center;">
    <a href="${link}" class="button">Accept Invitation</a>
  </p>
  <p style="color: #666; font-size: 14px;">
    This invitation expires on ${expires}.
  </p>
`);
}
