import {
  IsString,
  IsOptional,
  IsBoolean,
  IsNumber,
  IsInt,
  IsArray,
  Matches,
  Min,
  IsUUID,
  IsEnum,
  IsObject,
  IsDateString,
} from 'class-validator';
import { Currency, PropertyCategory } from '@prisma/client';

const UUID_HEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class CreateRoomDto {
  @Matches(UUID_HEX, { message: 'propertyId must be a valid UUID' })
  propertyId: string;

  @IsString()
  roomNumber: string;

  @IsOptional()
  @IsString()
  floor?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  bedrooms?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  bathrooms?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  sizeSqm?: number;

  @IsOptional()
  @IsBoolean()
  isFurnished?: boolean;

  @IsNumber()
  @Min(0)
  monthlyRent: number;

  @IsOptional()
  @IsEnum(Currency)
  rentCurrency?: Currency;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  amenities?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  images?: string[];

  @IsOptional()
  @IsEnum(PropertyCategory)
  category?: PropertyCategory;

  @IsOptional()
  @IsInt()
  @Min(0)
  toilets?: number;

  @IsOptional()
  @IsObject()
  attributes?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  publicImages?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  protectedImages?: string[];

  @IsOptional()
  @IsString()
  publicDescription?: string;

  @IsOptional()
  @IsString()
  protectedDescription?: string;

  @IsOptional()
  @IsString()
  exactAddress?: string;

  @IsOptional()
  @IsUUID()
  listingContactId?: string;

  @IsOptional()
  @IsBoolean()
  readyToRent?: boolean;

  @IsOptional()
  @IsBoolean()
  listedForRent?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  securityDeposit?: number;

  @IsOptional()
  @IsDateString()
  availableFrom?: string;
}
