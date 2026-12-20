export interface AlertPreferences {
  emailNotificationsEnabled: boolean;
  searchAlertsEnabled: boolean;
  reconfirmationRemindersEnabled?: boolean;
}

export type AlertType = 'search_alert' | 'inquiry_update' | 'reconfirmation_reminder' | 'test_alert';

export function canSendAlert(type: AlertType, prefs: AlertPreferences): boolean {
  if (!prefs.emailNotificationsEnabled) return false;
  if (type === 'search_alert') return prefs.searchAlertsEnabled;
  if (type === 'reconfirmation_reminder') return Boolean(prefs.reconfirmationRemindersEnabled);
  return true;
}

export interface EmailProviderConfig {
  provider?: string;
  apiKey?: string;
  fromAddress?: string;
}

export function resolveEmailConfigStatus(env: EmailProviderConfig): {
  configured: boolean;
  provider: string;
  reason?: string;
} {
  const provider = (env.provider ?? '').trim().toLowerCase();
  const apiKey = (env.apiKey ?? '').trim();
  const from = (env.fromAddress ?? '').trim();
  if (!provider || !apiKey) {
    return {
      configured: false,
      provider: provider || 'none',
      reason: 'EMAIL_PROVIDER and EMAIL_API_KEY are not configured on the server.',
    };
  }
  if (!['resend', 'sendgrid'].includes(provider)) {
    return {
      configured: false,
      provider,
      reason: `Unsupported EMAIL_PROVIDER "${provider}". Supported providers: resend, sendgrid.`,
    };
  }
  if (!from) {
    return {
      configured: false,
      provider,
      reason: 'EMAIL_FROM_ADDRESS is required to send outbound alert emails.',
    };
  }
  return { configured: true, provider };
}

export function isPublicSafeShelterAddress(shelter: {
  publicAddress?: string;
  isAddressPublic?: boolean;
  city: string;
  state: string;
  postalCode: string;
}): string {
  if (shelter.isAddressPublic && shelter.publicAddress?.trim()) {
    return shelter.publicAddress.trim();
  }
  return `${shelter.city}, ${shelter.state} ${shelter.postalCode}`;
}
