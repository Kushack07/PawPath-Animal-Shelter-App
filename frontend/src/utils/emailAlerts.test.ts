import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canSendAlert,
  isPublicSafeShelterAddress,
  resolveEmailConfigStatus,
} from './emailAlerts.ts';

test('canSendAlert respects global and per-type user notification preferences', () => {
  assert.equal(canSendAlert('search_alert', { emailNotificationsEnabled: false, searchAlertsEnabled: true }), false);
  assert.equal(canSendAlert('search_alert', { emailNotificationsEnabled: true, searchAlertsEnabled: false }), false);
  assert.equal(canSendAlert('search_alert', { emailNotificationsEnabled: true, searchAlertsEnabled: true }), true);
  assert.equal(
    canSendAlert('reconfirmation_reminder', {
      emailNotificationsEnabled: true,
      searchAlertsEnabled: false,
      reconfirmationRemindersEnabled: false,
    }),
    false
  );
  assert.equal(
    canSendAlert('test_alert', { emailNotificationsEnabled: true, searchAlertsEnabled: false }),
    true
  );
});

test('resolveEmailConfigStatus reports unconfigured, unsupported, missing sender, and configured states', () => {
  assert.equal(resolveEmailConfigStatus({}).configured, false);
  assert.equal(resolveEmailConfigStatus({ provider: 'mailgun', apiKey: 'key', fromAddress: 'a@b.com' }).configured, false);
  assert.equal(resolveEmailConfigStatus({ provider: 'resend', apiKey: 'key' }).configured, false);
  assert.deepEqual(
    resolveEmailConfigStatus({ provider: 'resend', apiKey: 'key', fromAddress: 'alerts@pawpath.example' }),
    { configured: true, provider: 'resend' }
  );
});

test('isPublicSafeShelterAddress never leaks private residential addresses', () => {
  assert.equal(
    isPublicSafeShelterAddress({
      publicAddress: '123 Private Foster Ln',
      isAddressPublic: false,
      city: 'Seattle',
      state: 'WA',
      postalCode: '98109',
    }),
    'Seattle, WA 98109'
  );
  assert.equal(
    isPublicSafeShelterAddress({
      publicAddress: '410 NW Alder Way, Portland, OR 97209',
      isAddressPublic: true,
      city: 'Portland',
      state: 'OR',
      postalCode: '97209',
    }),
    '410 NW Alder Way, Portland, OR 97209'
  );
});
