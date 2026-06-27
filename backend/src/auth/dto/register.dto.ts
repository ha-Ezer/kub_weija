import { IsEmail, IsString, MinLength, IsOptional, IsIn } from 'class-validator';

export class RegisterDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  password: string;

  @IsString()
  @IsOptional()
  fullName?: string;

  @IsString()
  @IsOptional()
  phone?: string;

  /** Self-serve signup: seeker (marketplace) vs owner (landlord onboarding). Ignored for invite-based registration. */
  @IsOptional()
  @IsIn(['seeker', 'owner'])
  intent?: 'seeker' | 'owner';
}
