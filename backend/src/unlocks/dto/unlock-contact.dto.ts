import { IsUUID } from 'class-validator';

export class UnlockContactDto {
  @IsUUID()
  roomId: string;
}
