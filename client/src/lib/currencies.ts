/** Mirrors `Currency` enum in Prisma — keep in sync with backend. */
export const RENT_CURRENCY_CODES = ['GHS', 'USD', 'EUR', 'GBP', 'NGN'] as const;
export type RentCurrencyCode = (typeof RENT_CURRENCY_CODES)[number];

export const RENT_CURRENCY_SET = new Set<string>(RENT_CURRENCY_CODES);
