/** Mirrors backend `PropertyCategory` enum. */
export const PROPERTY_CATEGORY_OPTIONS = [
  { value: 'APARTMENT', label: 'Apartment' },
  { value: 'HOUSE', label: 'House' },
  { value: 'STUDIO', label: 'Studio' },
  { value: 'OFFICE', label: 'Office' },
  { value: 'SHOP', label: 'Shop' },
  { value: 'EVENT_CENTER', label: 'Event center' },
  { value: 'WAREHOUSE', label: 'Warehouse' },
  { value: 'HOSTEL', label: 'Hostel' },
  { value: 'LAND', label: 'Land' },
  { value: 'SHORT_STAY', label: 'Short stay' },
] as const;

export const ROOM_BOOLEAN_ATTRIBUTES = [
  { key: 'internetReady', label: 'Internet ready' },
  { key: 'parking', label: 'Parking' },
  { key: 'security', label: 'Security' },
  { key: 'backupPower', label: 'Backup power' },
  { key: 'airConditioning', label: 'Air conditioning' },
  { key: 'petAllowed', label: 'Pet allowed' },
] as const;
