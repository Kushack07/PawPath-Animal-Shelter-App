import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mapFirebaseAuthError,
  validateEmail,
  validateSignInInput,
  validateSignUpInput,
} from './authHelpers.ts';

test('validateEmail accepts valid email and rejects malformed strings', () => {
  assert.equal(validateEmail('adopter@example.com').valid, true);
  assert.equal(validateEmail('').valid, false);
  assert.equal(validateEmail('not-an-email').valid, false);
});

test('validateSignUpInput enforces display name, password length, and matching confirmation', () => {
  assert.equal(validateSignUpInput('A', 'a@b.com', 'longpassword', 'longpassword').valid, false);
  assert.equal(validateSignUpInput('Alex', 'a@b.com', 'short', 'short').valid, false);
  assert.equal(validateSignUpInput('Alex', 'a@b.com', 'longpassword', 'different').valid, false);
  assert.equal(validateSignUpInput('Alex Rivera', 'alex@example.com', 'longpassword', 'longpassword').valid, true);
});

test('validateSignInInput catches missing password', () => {
  assert.equal(validateSignInInput('alex@example.com', '').valid, false);
  assert.equal(validateSignInInput('alex@example.com', 'secret123').valid, true);
});

test('mapFirebaseAuthError translates common Firebase error codes cleanly', () => {
  assert.match(
    mapFirebaseAuthError({ code: 'auth/operation-not-allowed' }),
    /disabled in Firebase Console/i
  );
  assert.match(
    mapFirebaseAuthError(new Error('Firebase: Error (auth/invalid-credential).')),
    /incorrect/i
  );
  assert.match(
    mapFirebaseAuthError({ code: 'auth/too-many-requests' }),
    /Too many attempts/i
  );
  assert.match(
    mapFirebaseAuthError({ code: 'auth/popup-closed-by-user' }),
    /closed before completing/i
  );
});
