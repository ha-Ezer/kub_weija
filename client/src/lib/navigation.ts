/** Prevent open redirects: only allow same-origin relative paths. */
export function safeRedirect(raw: string | null): string {
  if (raw && raw.startsWith('/') && !raw.startsWith('//')) return raw;
  return '/dashboard';
}
