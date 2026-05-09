import { IsString, MinLength } from 'class-validator';

export class TicketAttachmentUrlDto {
  @IsString()
  @MinLength(1)
  fileUrl: string;
}
