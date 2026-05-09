import {
  IsNumber,
  IsOptional,
  IsString,
  IsDateString,
  IsBoolean,
  IsArray,
  IsEnum,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { VacancyAdStatus } from '@prisma/client';

export class UpdateVacancyAdDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  askingRent?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  agentCommission?: number;

  @IsOptional()
  @IsBoolean()
  isCommissionPercentage?: boolean;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requirements?: string[];

  @IsOptional()
  @IsDateString()
  advertisedUntil?: string;

  @IsOptional()
  @IsBoolean()
  allowBidding?: boolean;

  @IsOptional()
  @IsEnum(VacancyAdStatus)
  status?: VacancyAdStatus;
}
