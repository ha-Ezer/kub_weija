import { IsObject } from 'class-validator';

export class UpdateManagerVisibilityDto {
  @IsObject()
  columnVisibility: Record<string, boolean>;
}
