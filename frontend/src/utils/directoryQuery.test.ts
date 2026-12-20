import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDirectoryUrl,
  DEFAULT_DIRECTORY_STATE,
  hasDirectoryQueryParams,
  mergeDirectorySearch,
  parseDirectoryState,
  serializeDirectoryState,
  sortPets,
  type DirectoryFilterState,
} from './directoryQuery';

test('serializeDirectoryState omits all default values for clean URLs', () => {
  const params = serializeDirectoryState({ ...DEFAULT_DIRECTORY_STATE });
  assert.equal(params.toString(), '');

  const whitespaceState: DirectoryFilterState = {
    ...DEFAULT_DIRECTORY_STATE,
    q: '   ',
    zip: '---',
    page: 1,
  };
  assert.equal(serializeDirectoryState(whitespaceState).toString(), '');
});

test('parseDirectoryState and serializeDirectoryState round-trip every supported filter', () => {
  const state: DirectoryFilterState = {
    q: 'golden retriever',
    species: 'dog',
    age: 'adult',
    size: 'large',
    sex: 'female',
    zip: '97209',
    children: true,
    dogs: true,
    cats: false,
    specialCare: true,
    experienced: true,
    recent: true,
    archived: true,
    sort: 'newest',
    view: 'map',
    page: 3,
  };

  const serialized = serializeDirectoryState(state);
  assert.equal(serialized.get('q'), 'golden retriever');
  assert.equal(serialized.get('species'), 'dog');
  assert.equal(serialized.get('age'), 'adult');
  assert.equal(serialized.get('size'), 'large');
  assert.equal(serialized.get('sex'), 'female');
  assert.equal(serialized.get('zip'), '97209');
  assert.equal(serialized.get('children'), '1');
  assert.equal(serialized.get('dogs'), '1');
  assert.equal(serialized.has('cats'), false);
  assert.equal(serialized.get('specialCare'), '1');
  assert.equal(serialized.get('experienced'), '1');
  assert.equal(serialized.get('recent'), '1');
  assert.equal(serialized.get('archived'), '1');
  assert.equal(serialized.get('sort'), 'newest');
  assert.equal(serialized.get('view'), 'map');
  assert.equal(serialized.get('page'), '3');

  const roundTripped = parseDirectoryState(`?${serialized.toString()}`);
  assert.deepEqual(roundTripped, state);
});

test('parseDirectoryState safely ignores unknown and invalid query parameter values', () => {
  const parsed = parseDirectoryState(
    '?species=dragon&age=ancient&size=giant&sex=other&sort=random&view=grid&page=0&children=maybe&dogs=true&cats=0&zip=97-209!!extra12345&foo=bar&q=%20clover%20'
  );

  assert.deepEqual(parsed, {
    ...DEFAULT_DIRECTORY_STATE,
    q: 'clover',
    zip: '97209extra',
    dogs: true,
  });

  for (const badPage of ['0', '-2', '1.5', '2abc', 'NaN', 'Infinity', '']) {
    assert.equal(parseDirectoryState(`?page=${badPage}`).page, 1, `bad page: ${badPage}`);
  }
});

test('hasDirectoryQueryParams only matches known directory keys', () => {
  assert.equal(hasDirectoryQueryParams(''), false);
  assert.equal(hasDirectoryQueryParams('?utm_source=newsletter'), false);
  assert.equal(hasDirectoryQueryParams('?species=cat'), true);
  assert.equal(hasDirectoryQueryParams('?sort=name'), true);
  assert.equal(hasDirectoryQueryParams('?page=2'), true);
  assert.equal(hasDirectoryQueryParams('?archived=1'), true);
});

test('mergeDirectorySearch and buildDirectoryUrl clear directory params while keeping unrelated params', () => {
  const activeUrl = buildDirectoryUrl(
    { pathname: '/', search: '?utm_source=share&species=cat&page=4', hash: '#directory' },
    { ...DEFAULT_DIRECTORY_STATE, species: 'dog', sort: 'name', page: 2 }
  );
  assert.equal(activeUrl, '/?utm_source=share&species=dog&sort=name&page=2#directory');

  const resetUrl = buildDirectoryUrl(
    { pathname: '/', search: '?species=dog&sort=name&page=2', hash: '#directory' },
    { ...DEFAULT_DIRECTORY_STATE }
  );
  assert.equal(resetUrl, '/#directory');

  const resetKeepingUnknown = mergeDirectorySearch(
    '?utm_source=share&species=dog&specialCare=1&archived=1',
    { ...DEFAULT_DIRECTORY_STATE }
  );
  assert.equal(resetKeepingUnknown, '?utm_source=share');
});

test('sortPets sorts by most recently confirmed, newest listed, and name without mutating input', () => {
  const sample = [
    {
      id: 'b',
      name: 'beta',
      lastConfirmedAt: '2026-05-05T10:00:00Z',
      createdAt: '2026-01-10T10:00:00Z',
    },
    {
      id: 'a',
      name: 'Alpha',
      lastConfirmedAt: '2026-05-01T10:00:00Z',
      createdAt: '2026-05-09T10:00:00Z',
    },
    {
      id: 'c',
      name: 'Charlie',
      lastConfirmedAt: '2026-05-05T10:00:00Z',
      createdAt: '2026-03-01T10:00:00Z',
    },
    {
      id: 'd',
      name: 'Delta',
      lastConfirmedAt: 'not-a-date',
      createdAt: '',
    },
    {
      id: 'e',
      name: 'alpha',
      lastConfirmedAt: 'invalid',
      createdAt: '2026-05-09T10:00:00Z',
    },
  ];
  const originalIds = sample.map((p) => p.id);

  assert.deepEqual(
    sortPets(sample, 'confirmed').map((p) => p.id),
    ['b', 'c', 'a', 'e', 'd']
  );
  assert.deepEqual(
    sortPets(sample, 'newest').map((p) => p.id),
    ['a', 'e', 'c', 'b', 'd']
  );
  assert.deepEqual(
    sortPets(sample, 'name').map((p) => p.id),
    ['a', 'e', 'b', 'c', 'd']
  );
  assert.deepEqual(
    sample.map((p) => p.id),
    originalIds
  );
});
