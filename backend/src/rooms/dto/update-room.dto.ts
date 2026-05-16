import {
  IsString,
  IsOptional,
  IsBoolean,
  IsNumber,
  IsInt,
  IsArray,
  IsDateString,
  Min,
  IsUUID,
  IsEnum,
  IsObject,
  ValidateIf,
} from 'class-validator';
import { Currency, PropertyCategory } from '@prisma/client';

export class UpdateRoomDto {
  @IsOptional()
  @IsString()
  roomNumber?: string;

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

  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlyRent?: number;

  @ValidateIf((_, v) => v !== null)
  @IsOptional()
  @IsEnum(Currency)
  rentCurrency?: Currency | null;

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
  @IsBoolean()
  readyToRent?: boolean;

  @IsOptional()
  @IsDateString()
  advertisedUntil?: string;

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

  @ValidateIf((_, v) => v !== null)
  @IsOptional()
  @IsUUID()
  listingContactId?: string | null;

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
