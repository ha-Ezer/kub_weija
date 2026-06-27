/** Location fields stored on a building (`Property`). */
export type PropertyLocationFields = {
  address?: string | null;
  district?: string | null;
  city?: string | null;
  country?: string | null;
};

/** Text shown on public browse (district + city). */
export function formatPropertyBrowseLocation(p: PropertyLocationFields): string {
  return [p.district, p.city].filter(Boolean).join(', ');
}

/** Full line for unlock directions when a room inherits the building address. */
export function formatBuildingExactAddress(p: PropertyLocationFields): string {
  const parts = [p.address, p.district, p.city, p.country].map((s) => s?.trim()).filter(Boolean);
  return parts.join(', ');
}

export function hasBuildingLocation(p: PropertyLocationFields | null | undefined): boolean {
  if (!p) return false;
  return Boolean(p.address?.trim() || p.district?.trim() || p.city?.trim());
}

/** True when the room already uses the building address (empty or matches building line). */
export function roomUsesBuildingAddress(
  roomExact: string | null | undefined,
  building: PropertyLocationFields,
): boolean {
  const trimmed = roomExact?.trim() ?? '';
  if (!trimmed) return true;
  const built = formatBuildingExactAddress(building);
  if (!built) return false;
  return trimmed === built;
}
