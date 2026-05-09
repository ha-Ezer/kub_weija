import { IsString, MinLength } from 'class-validator';

export class DeleteUploadedFileDto {
  @IsString()
  @MinLength(1)
  fileUrl: string;
}
