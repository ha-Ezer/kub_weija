import { IsIn, IsString } from 'class-validator';

export class AddDocumentDto {
  @IsString()
  title: string;

  @IsString()
  fileUrl: string;

  @IsIn(['lease', 'id', 'receipt', 'other'])
  fileType: string;
}
