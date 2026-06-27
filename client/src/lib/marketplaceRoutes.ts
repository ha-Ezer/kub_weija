/** Public marketplace URLs (root is the listing index for kivah.com-style hosting). */
export const MARKETPLACE_HOME = '/';

export function listingPath(roomId: string): string {
  return `/listing/${encodeURIComponent(roomId)}`;
}
