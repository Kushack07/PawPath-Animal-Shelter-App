import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const rules = readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');
const storageRules = readFileSync(new URL('./storage.rules', import.meta.url), 'utf8');

test('rules start with default-deny catch-all', () => {
  assert.match(rules, /match \/\{document=\*\*\}[\s\S]*allow read, write: if false;/);
  assert.match(storageRules, /match \/\{allPaths=\*\*\}[\s\S]*allow read, write: if false;/);
});

test('isAdmin requires email_verified true', () => {
  assert.match(rules, /function isVerifiedUser\(\)[\s\S]*email_verified == true/);
  assert.match(rules, /function isAdmin\(\)[\s\S]*isVerifiedUser\(\)/);
});

test('public pets read strictly published and currently adoptable listings', () => {
  assert.match(
    rules,
    /function isPublicAdoptablePet\(data\)[\s\S]*publicationState == 'published'[\s\S]*availabilityStatus in \['available', 'pending', 'on_hold'\]/
  );
  const petsBlock = rules.slice(rules.indexOf('match /pets/{petId}'), rules.indexOf('match /savedPets/{saveId}'));
  assert.match(petsBlock, /allow get:[\s\S]*isPublicAdoptablePet\(existing\(\)\)/);
  assert.match(petsBlock, /allow list:[\s\S]*isPublicAdoptablePet\(resource\.data\)/);
  assert.ok(!petsBlock.includes("publicationState in ['published', 'archived']"), 'archived pets must not be public');
});

test('users collection blocks self-promotion to admin or shelter_staff', () => {
  assert.match(rules, /incoming\(\)\.role == 'adopter'/);
  assert.match(rules, /incoming\(\)\.role == existing\(\)\.role/);
});

test('shelters block self-verification, sample-flag spoofing, and owner removal by staff', () => {
  assert.match(rules, /incoming\(\)\.verificationStatus in \['unverified', 'pending'\]/);
  assert.match(rules, /incoming\(\)\.verificationStatus == existing\(\)\.verificationStatus/);
  assert.match(rules, /incoming\(\)\.isSampleData == false/);
  assert.match(rules, /incoming\(\)\.isSampleData == existing\(\)\.isSampleData/);
  const membersBlock = rules.slice(rules.indexOf('match /members/{memberId}'), rules.indexOf('match /pets/{petId}'));
  assert.match(membersBlock, /isShelterManager\(shelterId\)/);
  assert.match(membersBlock, /existing\(\)\.memberRole != 'owner'/);
});

test('non-admins cannot unflag moderated pets or forge counters', () => {
  const petsBlock = rules.slice(rules.indexOf('match /pets/{petId}'), rules.indexOf('match /savedPets/{saveId}'));
  assert.match(petsBlock, /existing\(\)\.publicationState != 'flagged'/);
  assert.match(petsBlock, /incoming\(\)\.viewCount == 0/);
  assert.match(petsBlock, /incoming\(\)\.saveCount == 0/);
});

test('savedPets enforce deterministic per-user saveId', () => {
  const savedBlock = rules.slice(rules.indexOf('match /savedPets/{saveId}'), rules.indexOf('match /savedSearches/{searchId}'));
  assert.match(savedBlock, /saveId == request\.auth\.uid \+ '_' \+ incoming\(\)\.petId/);
  assert.match(savedBlock, /allow update: if false;/);
});

test('inquiries enforce adoptable pet, transition state machine, and private internalNotes', () => {
  const inqBlock = rules.slice(rules.indexOf('match /inquiries/{inquiryId}'), rules.indexOf('match /guides/{guideId}'));
  assert.match(inqBlock, /isPublicAdoptablePet\(get\(/);
  assert.match(inqBlock, /isValidInquiryStaffTransition\(existing\(\)\.status, incoming\(\)\.status\)/);
  assert.match(inqBlock, /!\(existing\(\)\.status in \['declined', 'closed'\]\)/);
  assert.match(inqBlock, /incoming\(\)\.status == 'closed'/);

  const internalBlock = rules.slice(rules.indexOf('match /internalNotes/{noteId}'));
  assert.ok(!internalBlock.slice(0, 350).includes('applicantUid'));
  assert.match(internalBlock, /isShelterStaff\(/);
});

test('guides use explicit create/update/delete rules restricted to admins', () => {
  const guideBlock = rules.slice(rules.indexOf('match /guides/{guideId}'), rules.indexOf('match /reports/{reportId}'));
  assert.match(guideBlock, /allow create:[\s\S]*isAdmin\(\)[\s\S]*isValidGuide\(incoming\(\)\)/);
  assert.match(guideBlock, /allow update:[\s\S]*isAdmin\(\)[\s\S]*isValidGuide\(incoming\(\)\)/);
  assert.match(guideBlock, /allow delete:[\s\S]*isAdmin\(\)/);
  assert.ok(!guideBlock.includes('request.method'), 'Should avoid request.method shortcut in guides');
});

test('reports require verified user and lock initial status to open', () => {
  const reportBlock = rules.slice(rules.indexOf('match /reports/{reportId}'), rules.indexOf('match /auditEvents/{eventId}'));
  assert.match(reportBlock, /allow create:[\s\S]*isVerifiedUser\(\)/);
  assert.match(reportBlock, /incoming\(\)\.status == 'open'/);
  assert.match(reportBlock, /!\('resolutionNote' in incoming\(\)\)/);
});

test('storage rules enforce image MIME types, 2 MB limit, and safe filenames', () => {
  assert.match(storageRules, /2 \* 1024 \* 1024/);
  assert.match(storageRules, /\['image\/jpeg', 'image\/png', 'image\/webp'\]/);
  assert.match(storageRules, /filename\.matches\(/);
  assert.match(storageRules, /email_verified == true/);
});

test('every collection update invokes its validation helper', () => {
  for (const helper of [
    'isValidUserProfile(incoming())',
    'isValidShelter(incoming())',
    'isValidShelterMember(incoming())',
    'isValidPetListing(incoming())',
    'isValidSavedSearch(incoming())',
    'isValidInquiry(incoming())',
    'isValidGuide(incoming())',
    'isValidReport(incoming())',
  ]) {
    assert.ok(rules.includes(helper), `Expected rules to enforce ${helper}`);
  }
});

test('auditEvents are append-only (no update or delete)', () => {
  const auditBlock = rules.slice(rules.indexOf('match /auditEvents/{eventId}'));
  assert.match(auditBlock, /allow update, delete: if false;/);
});
