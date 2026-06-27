/** Mirrors backend `PropertyCategory` enum. */
export const PROPERTY_CATEGORY_OPTIONS = [
  { value: 'APARTMENT', label: 'Apartment / flat' },
  { value: 'HOUSE', label: 'House / townhouse' },
  { value: 'STUDIO', label: 'Studio' },
  { value: 'OFFICE', label: 'Office space' },
  { value: 'SHOP', label: 'Shop / retail space' },
  { value: 'EVENT_CENTER', label: 'Event / function hall' },
  { value: 'WAREHOUSE', label: 'Warehouse / storage' },
  { value: 'HOSTEL', label: 'Hostel / shared housing' },
  { value: 'LAND', label: 'Land / plot' },
  { value: 'SHORT_STAY', label: 'Short stay / guest' },
] as const;

/** Stored on `room.attributes` when true; drives marketplace filters. */
export const ROOM_BOOLEAN_ATTRIBUTES = [
  { key: 'internetReady', label: 'Internet ready' },
  { key: 'parking', label: 'Parking on site' },
  { key: 'security', label: 'Security / gated access' },
  { key: 'backupPower', label: 'Backup power (generator / UPS)' },
  { key: 'airConditioning', label: 'Air conditioning' },
  { key: 'petAllowed', label: 'Pet allowed' },
  { key: 'selfContained', label: 'Self-contained (own kitchen & bath)' },
  { key: 'ensuite', label: 'Ensuite / private washroom' },
  { key: 'prepaidMeter', label: 'Prepaid or separate ECG meter' },
  { key: 'reliableWater', label: 'Reliable / pipe-borne water' },
  { key: 'tiledFloor', label: 'Tiled floors' },
  { key: 'fittedKitchen', label: 'Fitted kitchen (cabinets)' },
  { key: 'wardrobe', label: 'Built-in wardrobes' },
  { key: 'balcony', label: 'Balcony or terrace' },
] as const;

/** Optional layout hint (stored in `attributes.listingSubtype`). */
export const LISTING_SUBTYPE_OPTIONS = [
  { value: '', label: 'Not specified' },
  { value: 'SINGLE_ROOM', label: 'Single room (shared facilities)' },
  { value: 'SELF_CONTAINED', label: 'Self-contained unit' },
  { value: 'CHAMBER_HALL', label: 'Chamber & hall' },
  { value: 'FULL_FLAT', label: 'Full flat / whole floor' },
  { value: 'BOYS_QUARTERS', label: "Boy's quarters / outbuilding" },
] as const;

/** Optional finish level (stored in `attributes.listingCondition`). */
export const LISTING_CONDITION_OPTIONS = [
  { value: '', label: 'Not specified' },
  { value: 'NEW_BUILD', label: 'New build' },
  { value: 'NEWLY_RENOVATED', label: 'Newly renovated' },
  { value: 'GOOD', label: 'Good / well kept' },
  { value: 'NEEDS_WORK', label: 'Needs work / fixer-upper' },
] as const;

export const LISTING_BOOLEAN_FILTER_KEYS = ROOM_BOOLEAN_ATTRIBUTES.map((a) => a.key);
