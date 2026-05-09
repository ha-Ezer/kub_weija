import {
  IsUUID,
  IsNumber,
  IsOptional,
  IsString,
  IsDateString,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateBidDto {
  @IsUUID()
  vacancyAdId: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  proposedRent: number;

  @IsDateString()
  proposedMoveIn: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  proposedDeposit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  proposedLeaseTerm?: number;

  @IsOptional()
  @IsString()
  tenantDescription?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
