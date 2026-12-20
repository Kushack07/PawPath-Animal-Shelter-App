import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_FRESHNESS_CONFIG,
  evaluateListingReliability,
  getFreshnessState,
} from './freshness';

const NOW = new Date('2026-06-01T12:00:00Z');
const daysAgo = (days: number) => {
  const d = new Date(NOW);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString();
};

test('classifies listing freshness accurately against configurable thresholds', () => {
  assert.equal(getFreshnessState(daysAgo(2), DEFAULT_FRESHNESS_CONFIG, NOW), 'fresh');
  assert.equal(getFreshnessState(daysAgo(14), DEFAULT_FRESHNESS_CONFIG, NOW), 'needs_confirmation');
  assert.equal(getFreshnessState(daysAgo(30), DEFAULT_FRESHNESS_CONFIG, NOW), 'expired_archived');
  assert.equal(
    getFreshnessState(daysAgo(8), { staleAfterDays: 7, archiveAfterDays: 20 }, NOW),
    'needs_confirmation'
  );
});

test('never presents stale, archived, or unknown listings as reliably available', () => {
  const freshAvailable = evaluateListingReliability(
    { availabilityStatus: 'available', lastConfirmedAt: daysAgo(1), publicationState: 'published' },
    DEFAULT_FRESHNESS_CONFIG,
    NOW
  );
  assert.equal(freshAvailable.isReliablyAvailable, true);

  const stale = evaluateListingReliability(
    { availabilityStatus: 'available', lastConfirmedAt: daysAgo(18), publicationState: 'published' },
    DEFAULT_FRESHNESS_CONFIG,
    NOW
  );
  assert.equal(stale.isReliablyAvailable, false);
  assert.equal(stale.state, 'needs_confirmation');
  assert.ok(stale.caution);

  const expired = evaluateListingReliability(
    { availabilityStatus: 'available', lastConfirmedAt: daysAgo(35), publicationState: 'published' },
    DEFAULT_FRESHNESS_CONFIG,
    NOW
  );
  assert.equal(expired.isReliablyAvailable, false);
  assert.equal(expired.state, 'expired_archived');

  const unknown = evaluateListingReliability(
    { availabilityStatus: 'unknown', lastConfirmedAt: daysAgo(2), publicationState: 'published' },
    DEFAULT_FRESHNESS_CONFIG,
    NOW
  );
  assert.equal(unknown.isReliablyAvailable, false);
});
