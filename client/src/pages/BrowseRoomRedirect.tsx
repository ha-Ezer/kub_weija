import { Navigate, useParams } from 'react-router-dom';
import { listingPath, MARKETPLACE_HOME } from '../lib/marketplaceRoutes';

/** Legacy `/browse/:roomId` → `/listing/:roomId`. */
export function BrowseRoomRedirect() {
  const { roomId } = useParams<{ roomId: string }>();
  if (!roomId) return <Navigate to={MARKETPLACE_HOME} replace />;
  return <Navigate to={listingPath(roomId)} replace />;
}
