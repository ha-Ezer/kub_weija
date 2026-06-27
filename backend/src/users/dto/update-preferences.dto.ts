import { IsBoolean, IsInt, IsOptional, Max, Min, IsIn, IsUUID } from 'class-validator';

export class UpdatePreferencesDto {
  @IsOptional()
  @IsIn(['seeker', 'owner'])
  intent?: 'seeker' | 'owner';

  @IsOptional()
  @IsBoolean()
  seekerWelcomeSeen?: boolean;

  @IsOptional()
  @IsBoolean()
  ownerWizardCompleted?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  ownerWizardStep?: number;

  /** Default organization for dashboard and owner onboarding (wizard-created org). */
  @IsOptional()
  @IsUUID()
  primaryOrganizationId?: string;
}
