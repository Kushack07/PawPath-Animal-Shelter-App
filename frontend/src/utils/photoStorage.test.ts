import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  appendPhotoPreservingExisting,
  buildPetPhotoStoragePath,
  MAX_PHOTO_BYTES,
  MAX_PHOTOS_PER_PET,
  removePhotoAtIndex,
  setPrimaryPhotoAtIndex,
  validatePhotoFile,
} from './photoStorage.ts';

test('validatePhotoFile enforces MIME type, size limit, and max count', () => {
  assert.equal(validatePhotoFile({ type: 'image/jpeg', size: 1024 }).valid, true);
  assert.equal(validatePhotoFile({ type: 'image/png', size: MAX_PHOTO_BYTES }).valid, true);
  assert.equal(validatePhotoFile({ type: 'image/gif', size: 1024 }).valid, false);
  assert.equal(validatePhotoFile({ type: 'image/webp', size: MAX_PHOTO_BYTES + 1 }).valid, false);
  assert.equal(validatePhotoFile({ type: 'image/jpeg', size: 1024 }, MAX_PHOTOS_PER_PET).valid, false);
});

test('buildPetPhotoStoragePath sanitizes path segments safely', () => {
  const path = buildPetPhotoStoragePath('meadow../brook', 'pet/1', 'image/png', 'abc-123');
  assert.equal(path, 'pets/meadowbrook/pet1/abc-123.png');
});

test('appendPhotoPreservingExisting keeps earlier photos and marks first photo primary', () => {
  const first = appendPhotoPreservingExisting([], { url: 'a.jpg', alt: 'A' });
  assert.equal(first.length, 1);
  assert.equal(first[0].isPrimary, true);

  const second = appendPhotoPreservingExisting(first, { url: 'b.jpg', alt: 'B' });
  assert.equal(second.length, 2);
  assert.equal(second[0].url, 'a.jpg');
  assert.equal(second[0].isPrimary, true);
  assert.equal(second[1].isPrimary, false);
});

test('removePhotoAtIndex promotes next photo to primary when primary is removed', () => {
  const photos = [
    { url: 'a.jpg', alt: 'A', isPrimary: true },
    { url: 'b.jpg', alt: 'B', isPrimary: false },
  ];
  const { nextPhotos, removed } = removePhotoAtIndex(photos, 0);
  assert.equal(removed?.url, 'a.jpg');
  assert.equal(nextPhotos.length, 1);
  assert.equal(nextPhotos[0].url, 'b.jpg');
  assert.equal(nextPhotos[0].isPrimary, true);

  const promoted = setPrimaryPhotoAtIndex(photos, 1);
  assert.equal(promoted[0].isPrimary, false);
  assert.equal(promoted[1].isPrimary, true);
});
