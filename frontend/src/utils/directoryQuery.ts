import type { AgeGroup, PetListing, PetSex, PetSize, Species } from '../types';

export type DirectorySpeciesFilter = 'all' | Species;
export type DirectoryAgeFilter = 'all' | AgeGroup;
export type DirectorySizeFilter = 'all' | PetSize;
export type DirectorySexFilter = 'all' | PetSex;
export type DirectorySortOption = 'confirmed' | 'newest' | 'name';
export type DirectoryViewMode = 'list' | 'map';

export interface DirectoryFilterState {
  q: string;
  species: DirectorySpeciesFilter;
  age: DirectoryAgeFilter;
  size: DirectorySizeFilter;
  sex: DirectorySexFilter;
  zip: string;
  children: boolean;
  dogs: boolean;
  cats: boolean;
  specialCare: boolean;
  experienced: boolean;
  recent: boolean;
  archived: boolean;
  sort: DirectorySortOption;
  view: DirectoryViewMode;
  page: number;
}

export const SORT_OPTIONS: readonly { value: DirectorySortOption; label: string }[] = [
  { value: 'confirmed', label: 'Most recently confirmed' },
  { value: 'newest', label: 'Newest listed' },
  { value: 'name', label: 'Name (A–Z)' },
];

export const DEFAULT_DIRECTORY_STATE: Readonly<DirectoryFilterState> = {
  q: '',
  species: 'all',
  age: 'all',
  size: 'all',
  sex: 'all',
  zip: '',
  children: false,
  dogs: false,
  cats: false,
  specialCare: false,
  experienced: false,
  recent: false,
  archived: false,
  sort: 'confirmed',
  view: 'list',
  page: 1,
};

export const DIRECTORY_QUERY_KEYS = [
  'q',
  'species',
  'age',
  'size',
  'sex',
  'zip',
  'children',
  'dogs',
  'cats',
  'specialCare',
  'experienced',
  'recent',
  'archived',
  'sort',
  'view',
  'page',
] as const;

const VALID_SPECIES = new Set<DirectorySpeciesFilter>([
  'all',
  'dog',
  'cat',
  'rabbit',
  'small_animal',
  'bird',
]);

const VALID_AGES = new Set<DirectoryAgeFilter>(['all', 'baby', 'young', 'adult', 'senior']);

const VALID_SIZES = new Set<DirectorySizeFilter>([
  'all',
  'small',
  'medium',
  'large',
  'extra_large',
]);

const VALID_SEXES = new Set<DirectorySexFilter>(['all', 'female', 'male', 'unknown']);

const VALID_SORTS = new Set<DirectorySortOption>(['confirmed', 'newest', 'name']);

const VALID_VIEWS = new Set<DirectoryViewMode>(['list', 'map']);

export function isValidSpeciesFilter(value: string): value is DirectorySpeciesFilter {
  return VALID_SPECIES.has(value as DirectorySpeciesFilter);
}

export function sanitizePostalPrefix(raw: string): string {
  return raw.replace(/[^0-9a-zA-Z]/g, '').slice(0, 10);
}

function parseEnum<T extends string>(
  raw: string | null,
  valid: ReadonlySet<T>,
  fallback: T
): T {
  if (raw === null) return fallback;
  const trimmed = raw.trim();
  return valid.has(trimmed as T) ? (trimmed as T) : fallback;
}

function parseBoolean(raw: string | null): boolean {
  if (raw === null) return false;
  const trimmed = raw.trim().toLowerCase();
  return trimmed === '1' || trimmed === 'true';
}

function parsePage(raw: string | null): number {
  if (raw === null) return 1;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return 1;
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 1) return 1;
  return parsed;
}

export function hasDirectoryQueryParams(search: string): boolean {
  const params = new URLSearchParams(search);
  return DIRECTORY_QUERY_KEYS.some((key) => params.has(key));
}

export function parseDirectoryState(search: string): DirectoryFilterState {
  const params = new URLSearchParams(search);

  return {
    q: (params.get('q') ?? '').trim(),
    species: parseEnum(params.get('species'), VALID_SPECIES, DEFAULT_DIRECTORY_STATE.species),
    age: parseEnum(params.get('age'), VALID_AGES, DEFAULT_DIRECTORY_STATE.age),
    size: parseEnum(params.get('size'), VALID_SIZES, DEFAULT_DIRECTORY_STATE.size),
    sex: parseEnum(params.get('sex'), VALID_SEXES, DEFAULT_DIRECTORY_STATE.sex),
    zip: sanitizePostalPrefix(params.get('zip') ?? ''),
    children: parseBoolean(params.get('children')),
    dogs: parseBoolean(params.get('dogs')),
    cats: parseBoolean(params.get('cats')),
    specialCare: parseBoolean(params.get('specialCare')),
    experienced: parseBoolean(params.get('experienced')),
    recent: parseBoolean(params.get('recent')),
    archived: parseBoolean(params.get('archived')),
    sort: parseEnum(params.get('sort'), VALID_SORTS, DEFAULT_DIRECTORY_STATE.sort),
    view: parseEnum(params.get('view'), VALID_VIEWS, DEFAULT_DIRECTORY_STATE.view),
    page: parsePage(params.get('page')),
  };
}

export function serializeDirectoryState(state: DirectoryFilterState): URLSearchParams {
  const params = new URLSearchParams();

  const q = state.q.trim();
  if (q) params.set('q', q);

  if (state.species !== DEFAULT_DIRECTORY_STATE.species && VALID_SPECIES.has(state.species)) {
    params.set('species', state.species);
  }
  if (state.age !== DEFAULT_DIRECTORY_STATE.age && VALID_AGES.has(state.age)) {
    params.set('age', state.age);
  }
  if (state.size !== DEFAULT_DIRECTORY_STATE.size && VALID_SIZES.has(state.size)) {
    params.set('size', state.size);
  }
  if (state.sex !== DEFAULT_DIRECTORY_STATE.sex && VALID_SEXES.has(state.sex)) {
    params.set('sex', state.sex);
  }

  const zip = sanitizePostalPrefix(state.zip);
  if (zip) params.set('zip', zip);

  if (state.children) params.set('children', '1');
  if (state.dogs) params.set('dogs', '1');
  if (state.cats) params.set('cats', '1');
  if (state.specialCare) params.set('specialCare', '1');
  if (state.experienced) params.set('experienced', '1');
  if (state.recent) params.set('recent', '1');
  if (state.archived) params.set('archived', '1');

  if (state.sort !== DEFAULT_DIRECTORY_STATE.sort && VALID_SORTS.has(state.sort)) {
    params.set('sort', state.sort);
  }
  if (state.view !== DEFAULT_DIRECTORY_STATE.view && VALID_VIEWS.has(state.view)) {
    params.set('view', state.view);
  }
  if (Number.isSafeInteger(state.page) && state.page > 1) {
    params.set('page', String(state.page));
  }

  return params;
}

export function mergeDirectorySearch(currentSearch: string, state: DirectoryFilterState): string {
  const params = new URLSearchParams(currentSearch);
  for (const key of DIRECTORY_QUERY_KEYS) {
    params.delete(key);
  }
  const nextDirectoryParams = serializeDirectoryState(state);
  nextDirectoryParams.forEach((value, key) => {
    params.set(key, value);
  });
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export function buildDirectoryUrl(
  locationLike: { pathname: string; search: string; hash: string },
  state: DirectoryFilterState
): string {
  const search = mergeDirectorySearch(locationLike.search, state);
  return `${locationLike.pathname}${search}${locationLike.hash}`;
}

function parseTimestamp(iso: string): number {
  if (!iso) return Number.NEGATIVE_INFINITY;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? Number.NEGATIVE_INFINITY : ms;
}

function compareTimestampsDesc(aIso: string, bIso: string): number {
  const aMs = parseTimestamp(aIso);
  const bMs = parseTimestamp(bIso);
  if (aMs === bMs) return 0;
  return bMs > aMs ? 1 : -1;
}

function compareNamesAsc(
  a: Pick<PetListing, 'id' | 'name'>,
  b: Pick<PetListing, 'id' | 'name'>
): number {
  const nameCmp = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  if (nameCmp !== 0) return nameCmp;
  return a.id.localeCompare(b.id);
}

export function sortPets<
  T extends Pick<PetListing, 'id' | 'name' | 'lastConfirmedAt' | 'createdAt'>,
>(pets: readonly T[], sort: DirectorySortOption): T[] {
  const copy = [...pets];
  switch (sort) {
    case 'newest':
      return copy.sort(
        (a, b) => compareTimestampsDesc(a.createdAt, b.createdAt) || compareNamesAsc(a, b)
      );
    case 'name':
      return copy.sort(compareNamesAsc);
    case 'confirmed':
    default:
      return copy.sort(
        (a, b) =>
          compareTimestampsDesc(a.lastConfirmedAt, b.lastConfirmedAt) || compareNamesAsc(a, b)
      );
  }
}
