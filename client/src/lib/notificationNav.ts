/** Build in-app path from notification type + JSON `data` (matches backend payloads). */
import { listingPath, MARKETPLACE_HOME } from './marketplaceRoutes';

export function hrefForNotification(type: string, data: Record<string, unknown> | null | undefined): string {
  const d = data ?? {};
  const str = (k: string): string | undefined => (typeof d[k] === 'string' ? (d[k] as string) : undefined);

  switch (type) {
    case 'TICKET_UPDATE': {
      const ticketId = str('ticketId');
      if (!ticketId) return '/tickets';
      const qs = new URLSearchParams();
      qs.set('ticket', ticketId);
      const propertyId = str('propertyId');
      if (propertyId) qs.set('property', propertyId);
      return `/tickets?${qs.toString()}`;
    }
    case 'ANNOUNCEMENT': {
      const announcementId = str('announcementId');
      return announcementId ? `/announcements/${announcementId}` : '/dashboard';
    }
    case 'TENANCY_EXPIRY': {
      const tenancyId = str('tenancyId');
      return tenancyId ? `/my-tenancy?tenancy=${encodeURIComponent(tenancyId)}` : '/my-tenancy';
    }
    case 'BALANCE_OVERDUE': {
      const org = str('organizationId');
      const propertyId = str('propertyId');
      const roomId = str('roomId');
      const tenancyId = str('tenancyId');
      if (org && propertyId && roomId) {
        const qs = new URLSearchParams({ org, property: propertyId, room: roomId });
        if (tenancyId) qs.set('tenancy', tenancyId);
        return `/rooms?${qs.toString()}`;
      }
      if (tenancyId) return `/my-tenancy?tenancy=${encodeURIComponent(tenancyId)}`;
      return '/my-tenancy';
    }
    case 'BID_SUBMITTED': {
      const roomId = str('roomId');
      if (roomId) return listingPath(roomId);
      const vacancyAdId = str('vacancyAdId');
      return vacancyAdId ? `/vacancies/${encodeURIComponent(vacancyAdId)}` : MARKETPLACE_HOME;
    }
    case 'BID_REJECTED':
    case 'BID_WON':
    case 'BID_EXPIRED': {
      const bidId = str('bidId');
      if (bidId) return `/bids?highlight=${encodeURIComponent(bidId)}`;
      const roomId = str('roomId');
      if (roomId) return listingPath(roomId);
      const vacancyAdId = str('vacancyAdId');
      return vacancyAdId ? `/vacancies/${encodeURIComponent(vacancyAdId)}` : '/bids';
    }
    case 'INVITE':
      return '/tenants';
    case 'VACANCY_PUBLISHED': {
      const roomId = str('roomId');
      if (roomId) return listingPath(roomId);
      const vacancyAdId = str('vacancyAdId');
      return vacancyAdId ? `/vacancies/${encodeURIComponent(vacancyAdId)}` : MARKETPLACE_HOME;
    }
    case 'VIEWING_REQUEST':
    case 'VIEWING_CONFIRMED':
    case 'VIEWING_DECLINED':
    case 'VIEWING_REMINDER': {
      const viewingRequestId = str('viewingRequestId');
      if (viewingRequestId) return `/viewings?highlight=${encodeURIComponent(viewingRequestId)}`;
      return '/viewings';
    }
    case 'CONTACT_UNLOCK_EXPIRED': {
      const roomId = str('roomId');
      if (roomId) return listingPath(roomId);
      return '/my-unlocks';
    }
    default:
      return '/dashboard';
  }
}
