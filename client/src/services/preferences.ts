import { apiJson } from '../lib/api';

export type UpdatePreferencesPayload = {
  intent?: 'seeker' | 'owner';
  seekerWelcomeSeen?: boolean;
  ownerWizardCompleted?: boolean;
  ownerWizardStep?: number;
  primaryOrganizationId?: string;
};

export async function updatePreferences(payload: UpdatePreferencesPayload): Promise<{ id: string; preferences: unknown }> {
  return apiJson<{ id: string; preferences: unknown }>('/users/preferences', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}
