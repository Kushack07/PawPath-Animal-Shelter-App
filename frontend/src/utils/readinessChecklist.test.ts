import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  getChecklistProgress,
  loadStoredChecklist,
  parseStoredChecklist,
  READINESS_CHECKLIST_STORAGE_KEY,
  saveStoredChecklist,
  serializeChecklistSummary,
  type ReadinessChecklistItem,
} from './readinessChecklist';

const SAMPLE_ITEMS: readonly ReadinessChecklistItem[] = [
  { id: 'a', title: 'Household agreement', detail: 'Everyone is ready.' },
  { id: 'b', title: 'Lease terms', detail: 'Pet policy checked.' },
  { id: 'c', title: 'Vet contact', detail: 'Local vet saved.' },
];

const VALID_IDS = new Set(SAMPLE_ITEMS.map((item) => item.id));

test('parseStoredChecklist handles corrupt JSON, non-objects, unknown IDs, and non-boolean values', () => {
  assert.deepEqual(parseStoredChecklist(null, VALID_IDS), {});
  assert.deepEqual(parseStoredChecklist('', VALID_IDS), {});
  assert.deepEqual(parseStoredChecklist('{not-json', VALID_IDS), {});
  assert.deepEqual(parseStoredChecklist('["a","b"]', VALID_IDS), {});
  assert.deepEqual(parseStoredChecklist('"a"', VALID_IDS), {});

  assert.deepEqual(
    parseStoredChecklist(
      JSON.stringify({ a: true, b: false, c: 'true', unknown: true }),
      VALID_IDS
    ),
    { a: true }
  );
});

test('getChecklistProgress calculates completed count, total, and rounded percentage', () => {
  assert.deepEqual(getChecklistProgress([], { a: true }), {
    completed: 0,
    total: 0,
    percent: 0,
  });
  assert.deepEqual(getChecklistProgress(SAMPLE_ITEMS, {}), {
    completed: 0,
    total: 3,
    percent: 0,
  });
  assert.deepEqual(getChecklistProgress(SAMPLE_ITEMS, { a: true, unknown: true }), {
    completed: 1,
    total: 3,
    percent: 33,
  });
  assert.deepEqual(getChecklistProgress(SAMPLE_ITEMS, { a: true, b: true, c: true }), {
    completed: 3,
    total: 3,
    percent: 100,
  });
});

test('serializeChecklistSummary formats plain-text summary with progress and [x]/[ ] markers', () => {
  const summary = serializeChecklistSummary(SAMPLE_ITEMS, { a: true, c: true });
  assert.equal(
    summary,
    [
      'PawPath Adoption Readiness Checklist',
      'Progress: 2 of 3 checked (67%)',
      '',
      '[x] Household agreement — Everyone is ready.',
      '[ ] Lease terms — Pet policy checked.',
      '[x] Vet contact — Local vet saved.',
    ].join('\n')
  );
});

test('loadStoredChecklist and saveStoredChecklist persist valid items, remove empty entries, and survive errors', () => {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };

  saveStoredChecklist(mockStorage, { a: true, unknown: true, b: false }, VALID_IDS);
  assert.equal(
    store.get(READINESS_CHECKLIST_STORAGE_KEY),
    JSON.stringify({ a: true })
  );
  assert.deepEqual(loadStoredChecklist(mockStorage, VALID_IDS), { a: true });

  saveStoredChecklist(mockStorage, {}, VALID_IDS);
  assert.equal(store.has(READINESS_CHECKLIST_STORAGE_KEY), false);
  assert.deepEqual(loadStoredChecklist(mockStorage, VALID_IDS), {});

  const throwingStorage = {
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
    removeItem: () => {
      throw new Error('SecurityError');
    },
  };
  assert.deepEqual(loadStoredChecklist(throwingStorage, VALID_IDS), {});
  assert.doesNotThrow(() => saveStoredChecklist(throwingStorage, { a: true }, VALID_IDS));
  assert.doesNotThrow(() => saveStoredChecklist(throwingStorage, {}, VALID_IDS));
});
