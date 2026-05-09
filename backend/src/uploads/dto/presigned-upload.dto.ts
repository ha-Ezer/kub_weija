import { IsIn, IsString, MinLength } from 'class-validator';

export class PresignedUploadDto {
  @IsIn(['tickets', 'tenancies', 'properties', 'avatars'])
  folder: string;

  @IsString()
  @MinLength(1)
  filename: string;

  @IsString()
  @MinLength(1)
  contentType: string;
}
