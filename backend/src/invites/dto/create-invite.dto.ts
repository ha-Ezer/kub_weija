import { IsEmail, IsEnum, IsOptional, IsString, Matches } from 'class-validator';
import { Role } from '@prisma/client';

const UUID_V4_OR_GENERIC =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class CreateInviteDto {
  @IsEmail()
  email: string;

  @IsEnum(Role)
  role: Role;

  @IsString()
  @Matches(UUID_V4_OR_GENERIC, { message: 'organizationId must be a UUID string' })
  organizationId: string;

  @IsOptional()
  @IsString()
  @Matches(UUID_V4_OR_GENERIC, { message: 'propertyId must be a UUID string' })
  propertyId?: string;

  @IsOptional()
  @IsString()
  @Matches(UUID_V4_OR_GENERIC, { message: 'roomId must be a UUID string' })
  roomId?: string;
}
