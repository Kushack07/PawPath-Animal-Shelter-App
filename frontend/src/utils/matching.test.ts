import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMatchRecommendations } from './matching';
import { SAMPLE_PETS } from '../data/sampleData';

test('recommends matching pets with clear reason explanations and excludes archived listings', () => {
  const results = buildMatchRecommendations(SAMPLE_PETS, {
    preferredSpecies: ['cat'],
    preferredSizes: ['small'],
    activityLevel: 'calm',
    hasCats: true,
    postalCode: '98109',
  });

  assert.ok(results.length > 0);
  assert.equal(results[0].pet.name, 'Miso');
  assert.ok(results[0].reasons.some((r) => r.includes('species')));
  assert.ok(!results.some((r) => r.pet.publicationState === 'archived'));

  for (const item of results) {
    for (const reason of item.reasons) {
      assert.ok(!/perfect|guarantee/i.test(reason));
    }
  }
});

test('adds cautious considerations for first-time adopters on experienced-adopter listings', () => {
  const results = buildMatchRecommendations(SAMPLE_PETS, {
    preferredSpecies: ['dog'],
    experienceLevel: 'first_time',
    activityLevel: 'calm',
    hasChildren: true,
  });

  const rowan = results.find((r) => r.pet.name === 'Rowan');
  assert.ok(rowan);
  assert.ok(rowan.considerations.some((c) => c.toLowerCase().includes('experience')));
  assert.ok(rowan.considerations.some((c) => c.toLowerCase().includes('children')));
});
