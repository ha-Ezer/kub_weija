import {
  IsUUID,
  IsOptional,
  IsString,
  IsDateString,
  IsNumber,
  Min,
  IsEmail,
} from 'class-validator';

export class ConfirmWinnerDto {
  @IsOptional()
  @IsUUID()
  tenantId?: string;

  @IsOptional()
  @IsEmail()
  tenantEmail?: string;

  @IsOptional()
  @IsString()
  tenantName?: string;

  @IsOptional()
  @IsString()
  tenantPhone?: string;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsDateString()
  endDate: string;

  @IsNumber()
  @Min(0)
  totalDue: number;
}
