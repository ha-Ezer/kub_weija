import {
  IsDateString,
  IsNumber,
  IsOptional,
  IsString,
  IsEnum,
  Min,
} from 'class-validator';
import { TenancyStatus } from '@prisma/client';

export class UpdateTenancyDto {
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlyRent?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  deposit?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  totalDue?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  totalPaid?: number;

  @IsOptional()
  @IsEnum(TenancyStatus)
  status?: TenancyStatus;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  telNumber?: string;

  @IsOptional()
  @IsString()
  ecgMeterNo?: string;

  @IsOptional()
  @IsString()
  tenantEmail?: string;

  @IsOptional()
  @IsString()
  linkToInfo?: string;
}
