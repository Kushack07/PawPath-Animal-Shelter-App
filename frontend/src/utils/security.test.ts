import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canManageShelter,
  checkListingBeforePublish,
  detectImageMimeFromMagicBytes,
  hasActiveDuplicateInquiry,
  isSafeHttpOrRelativeUrl,
} from './security';
import { SAMPLE_PETS } from '../data/sampleData';

test('enforces shelter data isolation by role and shelterId', () => {
  assert.equal(canManageShelter({ role: 'shelter_staff', shelterId: 's1' }, 's1'), true);
  assert.equal(canManageShelter({ role: 'shelter_staff', shelterId: 's1' }, 's2'), false);
  assert.equal(canManageShelter({ role: 'adopter', shelterId: 's1' }, 's1'), false);
  assert.equal(canManageShelter({ role: 'admin' }, 's2'), true);
  assert.equal(canManageShelter(null, 's1'), false);
});

test('prevents duplicate active inquiries while permitting re-inquiry after decline or close', () => {
  const inquiries = [
    { applicantUid: 'u1', petId: 'p1', status: 'under_review' as const },
    { applicantUid: 'u1', petId: 'p2', status: 'closed' as const },
  ];
  assert.equal(hasActiveDuplicateInquiry(inquiries, 'u1', 'p1'), true);
  assert.equal(hasActiveDuplicateInquiry(inquiries, 'u1', 'p2'), false);
  assert.equal(hasActiveDuplicateInquiry(inquiries, 'u2', 'p1'), false);
});

test('validates image magic bytes and rejects unsafe URLs', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const text = new Uint8Array([0x3c, 0x73, 0x63, 0x72, 0x69, 0x70, 0x74, 0x3e, 0, 0, 0, 0]);

  assert.equal(detectImageMimeFromMagicBytes(jpeg), 'image/jpeg');
  assert.equal(detectImageMimeFromMagicBytes(png), 'image/png');
  assert.equal(detectImageMimeFromMagicBytes(text), null);

  assert.equal(isSafeHttpOrRelativeUrl('/src/assets/images/test.jpg'), true);
  assert.equal(isSafeHttpOrRelativeUrl('https://meadowbrookrescue.example'), true);
  assert.equal(isSafeHttpOrRelativeUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpOrRelativeUrl('//evil.example/a.png'), false);
});

test('flags duplicate pet names and missing information before publish', () => {
  const check = checkListingBeforePublish(
    {
      shelterId: 'meadowbrook-rescue',
      name: 'Clover',
      species: 'dog',
      photos: [],
      temperament: 'Short',
      ageGroup: 'baby',
      ageMonths: 24,
    },
    SAMPLE_PETS
  );
  assert.equal(check.likelyDuplicates.length, 1);
  assert.ok(check.warnings.length >= 2);
});
