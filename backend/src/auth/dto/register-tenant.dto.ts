import { IsString, MinLength } from 'class-validator';
import { RegisterDto } from './register.dto';

export class RegisterTenantDto extends RegisterDto {
  @IsString()
  @MinLength(1)
  inviteToken: string;
}
