import { IsDateString, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class RespondViewingDto {
  @IsIn(['CONFIRMED', 'DECLINED'])
  status: 'CONFIRMED' | 'DECLINED';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  responseMessage?: string;

  @IsOptional()
  @IsDateString()
  counterDate?: string;
}
