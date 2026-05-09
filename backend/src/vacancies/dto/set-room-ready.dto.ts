import { IsBoolean, IsOptional, IsDateString } from 'class-validator';

export class SetRoomReadyDto {
  @IsBoolean()
  readyToRent: boolean;

  @IsOptional()
  @IsDateString()
  advertisedUntil?: string;
}
