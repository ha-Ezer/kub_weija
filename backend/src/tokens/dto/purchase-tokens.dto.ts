import { IsOptional, IsString, IsUUID } from 'class-validator';

export class PurchaseTokensDto {
  @IsUUID()
  packId: string;

  @IsOptional()
  @IsString()
  paymentReference?: string;
}
