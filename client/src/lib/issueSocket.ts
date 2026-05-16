import { io, type Socket } from 'socket.io-client';
import { getToken } from './session';

/** API host for WebSocket (same port as REST, no `/api` prefix). */
export function issuesSocketBaseUrl(): string {
  const fromEnv = import.meta.env.VITE_API_ORIGIN as string | undefined;
  if (fromEnv?.trim()) return fromEnv.replace(/\/$/, '');
  if (import.meta.env.DEV) return 'http://localhost:3000';
  return window.location.origin;
}

/** Authenticated Socket.IO client for `/issues` namespace (ticket board live updates). */
export function connectIssuesSocket(): Socket | null {
  const token = getToken();
  if (!token) return null;
  return io(`${issuesSocketBaseUrl()}/issues`, {
    path: '/socket.io',
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnectionAttempts: 8,
    reconnectionDelay: 1500,
  });
}
