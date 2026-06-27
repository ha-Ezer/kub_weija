import { IsOptional, IsString, Matches } from 'class-validator';

/** Accepts any 8-4-4-4-12 hex id (matches seeded demo pack ids; stricter than @IsUUID for some all-zero variants). */
const PACK_ID_HEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class PurchaseTokensDto {
  @IsString()
  @Matches(PACK_ID_HEX, { message: 'packId must be a valid pack id' })
  packId: string;

  @IsOptional()
  @IsString()
  paymentReference?: string;
}
