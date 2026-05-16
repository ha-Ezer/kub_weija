import { IsDateString, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateViewingDto {
  @IsUUID()
  roomId: string;

  @IsDateString()
  proposedDate: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  message?: string;
}
