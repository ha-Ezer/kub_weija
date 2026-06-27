import type { LucideIcon } from 'lucide-react';
import {
  Wifi,
  Car,
  Shield,
  Zap,
  Snowflake,
  Dog,
  Home,
  ShowerHead,
  PlugZap,
  Droplets,
  Grid3x3,
  CookingPot,
  Shirt,
  Sun,
  LayoutTemplate,
  Sparkles,
} from 'lucide-react';
import {
  LISTING_CONDITION_OPTIONS,
  LISTING_SUBTYPE_OPTIONS,
  ROOM_BOOLEAN_ATTRIBUTES,
} from './propertyCategories';

/** Lucide icons for Jiji-style boolean facilities (`room.attributes`). */
export const FACILITY_ICONS: Record<(typeof ROOM_BOOLEAN_ATTRIBUTES)[number]['key'], LucideIcon> = {
  internetReady: Wifi,
  parking: Car,
  security: Shield,
  backupPower: Zap,
  airConditioning: Snowflake,
  petAllowed: Dog,
  selfContained: Home,
  ensuite: ShowerHead,
  prepaidMeter: PlugZap,
  reliableWater: Droplets,
  tiledFloor: Grid3x3,
  fittedKitchen: CookingPot,
  wardrobe: Shirt,
  balcony: Sun,
};

export type FacilityDisplayItem = {
  key: string;
  label: string;
  icon: LucideIcon;
};

export type ListingMetaDisplay = {
  subtypeLabel: string | null;
  conditionLabel: string | null;
};

export function getActiveFacilities(attrs: Record<string, unknown> | null | undefined): FacilityDisplayItem[] {
  if (!attrs || typeof attrs !== 'object') return [];
  return ROOM_BOOLEAN_ATTRIBUTES.filter((a) => attrs[a.key] === true).map((a) => ({
    key: a.key,
    label: a.label,
    icon: FACILITY_ICONS[a.key],
  }));
}

export function getListingMeta(attrs: Record<string, unknown> | null | undefined): ListingMetaDisplay {
  if (!attrs || typeof attrs !== 'object') {
    return { subtypeLabel: null, conditionLabel: null };
  }
  const subtype =
    typeof attrs.listingSubtype === 'string' && attrs.listingSubtype.trim()
      ? attrs.listingSubtype.trim()
      : null;
  const condition =
    typeof attrs.listingCondition === 'string' && attrs.listingCondition.trim()
      ? attrs.listingCondition.trim()
      : null;
  return {
    subtypeLabel: subtype
      ? (LISTING_SUBTYPE_OPTIONS.find((o) => o.value === subtype)?.label ?? subtype)
      : null,
    conditionLabel: condition
      ? (LISTING_CONDITION_OPTIONS.find((o) => o.value === condition)?.label ?? condition)
      : null,
  };
}

export const LISTING_META_ICONS = {
  layout: LayoutTemplate,
  condition: Sparkles,
} as const;
