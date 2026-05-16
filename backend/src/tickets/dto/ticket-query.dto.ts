import { IsOptional, IsString, IsEnum, IsInt, Min, IsUUID, IsBoolean } from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { TicketStatus, TicketPriority } from '@prisma/client';

export class TicketQueryDto {
  @IsOptional()
  @IsUUID()
  roomId?: string;

  @IsOptional()
  @IsUUID()
  propertyId?: string;

  /** Restrict to rooms under properties in this organization (intersected with the caller’s accessible rooms). */
  @IsOptional()
  @IsUUID()
  organizationId?: string;

  /** When true, exclude tickets in status DONE (for “open issues” counts). */
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1' || value === 1)
  @IsBoolean()
  excludeDone?: boolean;

  @IsOptional()
  @IsEnum(TicketStatus)
  status?: TicketStatus;

  @IsOptional()
  @IsEnum(TicketPriority)
  priority?: TicketPriority;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number;
}
