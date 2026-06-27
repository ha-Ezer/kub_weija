import { describe, it, expect } from 'vitest';
import { hrefForNotification } from './notificationNav';

describe('hrefForNotification', () => {
  it('links viewing reminder to viewings with highlight', () => {
    expect(hrefForNotification('VIEWING_REMINDER', { viewingRequestId: 'vr-1' })).toBe(
      '/viewings?highlight=vr-1',
    );
  });

  it('links expired unlock to listing when roomId present', () => {
    expect(hrefForNotification('CONTACT_UNLOCK_EXPIRED', { roomId: 'room-9' })).toBe('/listing/room-9');
  });

  it('falls back for expired unlock without room', () => {
    expect(hrefForNotification('CONTACT_UNLOCK_EXPIRED', {})).toBe('/my-unlocks');
  });
});
