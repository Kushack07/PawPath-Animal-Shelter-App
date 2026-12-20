import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  executeIdempotentSeed,
  removeOnlySampleData,
  type SeedStoreAdapter,
} from './seeding.ts';
import { SAMPLE_GUIDES, SAMPLE_PETS, SAMPLE_SHELTERS } from '../data/sampleData.ts';

function createMemoryAdapter() {
  const docs = new Map<string, { isSampleData?: boolean; data: unknown }>();
  const key = (c: string, id: string) => `${c}/${id}`;
  const adapter: SeedStoreAdapter = {
    existsAndMeta: async (c, id) => {
      const entry = docs.get(key(c, id));
      if (!entry) return { exists: false };
      return { exists: true, isSampleData: entry.isSampleData };
    },
    write: async (c, id, data) => {
      const rec = data as { isSampleData?: boolean };
      docs.set(key(c, id), { isSampleData: Boolean(rec.isSampleData), data });
    },
    remove: async (c, id) => {
      docs.delete(key(c, id));
    },
  };
  return { docs, adapter };
}

test('seeding empty DB creates all sample records labeled isSampleData: true', async () => {
  const { docs, adapter } = createMemoryAdapter();
  const s = SAMPLE_SHELTERS.slice(0, 1);
  const p = SAMPLE_PETS.slice(0, 2);
  const g = SAMPLE_GUIDES.slice(0, 1);

  const summary = await executeIdempotentSeed(adapter, s, p, g);
  assert.equal(summary.created, 4);
  assert.equal(summary.alreadyPresent, 0);
  assert.equal(summary.skippedReal, 0);
  assert.equal(docs.size, 4);
  for (const val of docs.values()) {
    assert.equal(val.isSampleData, true);
  }
});

test('seeding twice is strictly idempotent (zero duplicates)', async () => {
  const { docs, adapter } = createMemoryAdapter();
  const s = SAMPLE_SHELTERS.slice(0, 1);
  const p = SAMPLE_PETS.slice(0, 2);
  const g = SAMPLE_GUIDES.slice(0, 1);

  await executeIdempotentSeed(adapter, s, p, g);
  const second = await executeIdempotentSeed(adapter, s, p, g);
  assert.equal(second.created, 0);
  assert.equal(second.alreadyPresent, 4);
  assert.equal(second.skippedReal, 0);
  assert.equal(docs.size, 4);
});

test('seeding never overwrites real non-sample records sharing an ID', async () => {
  const { docs, adapter } = createMemoryAdapter();
  const s = SAMPLE_SHELTERS.slice(0, 1);
  docs.set(`shelters/${s[0].id}`, {
    isSampleData: false,
    data: { name: 'Real Shelter Org', isSampleData: false },
  });

  const summary = await executeIdempotentSeed(adapter, s, [], []);
  assert.equal(summary.created, 0);
  assert.equal(summary.skippedReal, 1);
  assert.deepEqual(docs.get(`shelters/${s[0].id}`)?.data, {
    name: 'Real Shelter Org',
    isSampleData: false,
  });
});

test('removeOnlySampleData deletes sample records and preserves real records', async () => {
  const { docs, adapter } = createMemoryAdapter();
  const s = SAMPLE_SHELTERS.slice(0, 2);
  const p = SAMPLE_PETS.slice(0, 1);
  // Real record collides with shelter 0
  docs.set(`shelters/${s[0].id}`, { isSampleData: false, data: { name: 'Real Org' } });
  // Sample record for shelter 1 and pet 0
  docs.set(`shelters/${s[1].id}`, { isSampleData: true, data: s[1] });
  docs.set(`pets/${p[0].id}`, { isSampleData: true, data: p[0] });

  const result = await removeOnlySampleData(adapter, s, p, []);
  assert.equal(result.removed, 2);
  assert.equal(result.protectedReal, 1);
  assert.equal(docs.has(`shelters/${s[0].id}`), true);
  assert.equal(docs.has(`shelters/${s[1].id}`), false);
  assert.equal(docs.has(`pets/${p[0].id}`), false);
});
