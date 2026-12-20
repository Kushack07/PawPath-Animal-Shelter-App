import type { PetListing } from '../types';

export interface CsvImportRow {
  rowNumber: number;
  name: string;
  species: string;
  breed: string;
  ageGroup: string;
  size: string;
  sex: string;
  city: string;
  state: string;
  postalCode: string;
  availabilityStatus: string;
  errors: string[];
  warnings: string[];
  isLikelyDuplicate: boolean;
}

export interface CsvValidationReport {
  totalRows: number;
  validCount: number;
  errorCount: number;
  duplicateCount: number;
  rows: CsvImportRow[];
}

const VALID_SPECIES = new Set(['dog', 'cat', 'rabbit', 'small_animal', 'bird']);
const VALID_AGES = new Set(['baby', 'young', 'adult', 'senior']);
const VALID_SIZES = new Set(['small', 'medium', 'large', 'extra_large']);
const VALID_SEX = new Set(['female', 'male', 'unknown']);
const VALID_STATUS = new Set(['available', 'pending', 'adopted', 'on_hold', 'unknown']);

export function sanitizeCsvCell(value: string | number | boolean | undefined | null): string {
  const raw = String(value ?? '');
  const trimmed = raw.replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  if (/[",]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function exportPetsToCsv(pets: PetListing[]): string {
  const headers = [
    'name',
    'species',
    'breed',
    'ageGroup',
    'size',
    'sex',
    'city',
    'state',
    'postalCode',
    'availabilityStatus',
    'publicationState',
    'lastConfirmedAt',
  ];
  const lines = [headers.join(',')];
  for (const pet of pets) {
    lines.push(
      [
        pet.name,
        pet.species,
        pet.breed,
        pet.ageGroup,
        pet.size,
        pet.sex,
        pet.city,
        pet.state,
        pet.postalCode,
        pet.availabilityStatus,
        pet.publicationState,
        pet.lastConfirmedAt,
      ]
        .map(sanitizeCsvCell)
        .join(',')
    );
  }
  return lines.join('\n');
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function validateCsvImport(
  csvText: string,
  existingPets: Pick<PetListing, 'name' | 'species' | 'breed' | 'shelterId'>[],
  shelterId: string
): CsvValidationReport {
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { totalRows: 0, validCount: 0, errorCount: 0, duplicateCount: 0, rows: [] };
  }

  const headerCells = splitCsvLine(lines[0]).map((h) => h.toLowerCase().trim());
  const indexOf = (key: string) => headerCells.indexOf(key.toLowerCase());

  const existingKeys = new Set(
    existingPets
      .filter((p) => p.shelterId === shelterId)
      .map((p) => `${p.name.toLowerCase()}|${p.species.toLowerCase()}`)
  );
  const seenInFile = new Set<string>();

  const rows: CsvImportRow[] = [];

  for (let i = 1; i < lines.length && i <= 100; i++) {
    const cells = splitCsvLine(lines[i]);
    const get = (key: string) => {
      const idx = indexOf(key);
      return idx >= 0 ? (cells[idx] ?? '').trim() : '';
    };

    const name = get('name');
    const species = get('species').toLowerCase();
    const breed = get('breed');
    const ageGroup = get('ageGroup').toLowerCase();
    const size = get('size').toLowerCase();
    const sex = get('sex').toLowerCase() || 'unknown';
    const city = get('city');
    const state = get('state');
    const postalCode = get('postalCode');
    const availabilityStatus = get('availabilityStatus').toLowerCase() || 'unknown';

    const errors: string[] = [];
    const warnings: string[] = [];

    if (!name) errors.push('Missing pet name');
    if (!VALID_SPECIES.has(species)) errors.push(`Invalid species "${species || 'empty'}"`);
    if (!breed) warnings.push('Breed not provided; consider adding a breed or mix');
    if (!VALID_AGES.has(ageGroup)) errors.push(`Invalid ageGroup "${ageGroup || 'empty'}"`);
    if (!VALID_SIZES.has(size)) errors.push(`Invalid size "${size || 'empty'}"`);
    if (!VALID_SEX.has(sex)) errors.push(`Invalid sex "${sex}"`);
    if (!city || !state || !postalCode) errors.push('City, state, and postalCode are required');
    if (!VALID_STATUS.has(availabilityStatus)) {
      errors.push(`Invalid availabilityStatus "${availabilityStatus}"`);
    }

    const dupKey = `${name.toLowerCase()}|${species}`;
    const isLikelyDuplicate = Boolean(name && (existingKeys.has(dupKey) || seenInFile.has(dupKey)));
    if (isLikelyDuplicate) {
      warnings.push('Likely duplicate of an existing listing or earlier row');
    }
    if (name && species) seenInFile.add(dupKey);

    rows.push({
      rowNumber: i + 1,
      name,
      species,
      breed: breed || 'Mixed breed',
      ageGroup,
      size,
      sex,
      city,
      state,
      postalCode,
      availabilityStatus,
      errors,
      warnings,
      isLikelyDuplicate,
    });
  }

  return {
    totalRows: rows.length,
    validCount: rows.filter((r) => r.errors.length === 0).length,
    errorCount: rows.filter((r) => r.errors.length > 0).length,
    duplicateCount: rows.filter((r) => r.isLikelyDuplicate).length,
    rows,
  };
}
