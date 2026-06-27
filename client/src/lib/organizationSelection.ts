import type { OrganizationSummary } from '../types';

/** Pick which organization the dashboard should show by default. */
export function pickDefaultOrganizationId(
  orgs: OrganizationSummary[],
  preferredId?: string | null,
  previousId?: string,
): string {
  if (!orgs.length) return '';
  if (previousId && orgs.some((o) => o.id === previousId)) return previousId;
  if (preferredId && orgs.some((o) => o.id === preferredId)) return preferredId;
  const sorted = [...orgs].sort(
    (a, b) => b.propertyCount - a.propertyCount || a.name.localeCompare(b.name),
  );
  return sorted[0]?.id ?? '';
}
