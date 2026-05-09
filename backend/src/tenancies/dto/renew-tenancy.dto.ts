import { IsDateString, IsNumber, Min } from 'class-validator';

export class RenewTenancyDto {
  @IsDateString()
  newEndDate: string;

  @IsNumber()
  @Min(0)
  additionalDue: number;
}
