import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsEmail,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

/** File must already be uploaded (e.g. presigned URL); attached to the tenancy when the invite is accepted. */
export class InviteTenantDocumentDto {
  @IsString()
  @MaxLength(200)
  title: string;

  @IsString()
  @MaxLength(2000)
  fileUrl: string;

  @IsIn(['lease', 'id', 'receipt', 'other'])
  fileType: string;
}

export class InviteTenantDto {
  @IsEmail()
  email: string;

  @IsUUID()
  roomId: string;

  @IsDateString()
  startDate: string;

  @IsDateString()
  endDate: string;

  @IsNumber()
  @Min(0)
  monthlyRent: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  deposit?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  totalDue?: number;

  @IsOptional()
  @IsString()
  notes?: string;

  /** Optional; applied to the tenant user profile when the invite is accepted. */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  fullName?: string;

  /** Optional; also applied to the tenancy and user profile when the invite is accepted. */
  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => InviteTenantDocumentDto)
  documents?: InviteTenantDocumentDto[];
}
