import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeCsvCell, validateCsvImport } from './csv';

test('neutralizes spreadsheet formula injection in exported CSV cells', () => {
  assert.equal(sanitizeCsvCell('=SUM(A1:A5)'), "'=SUM(A1:A5)");
  assert.equal(sanitizeCsvCell('+cmd'), "'+cmd");
  assert.equal(sanitizeCsvCell('@alert'), "'@alert");
  assert.equal(sanitizeCsvCell('Friendly, calm'), '"Friendly, calm"');
});

test('validates CSV rows and flags likely duplicates without crashing', () => {
  const csv = [
    'name,species,breed,ageGroup,size,sex,city,state,postalCode,availabilityStatus',
    'Clover,dog,Mix,adult,medium,female,Portland,OR,97209,available',
    'BadRow,dragon,,adult,medium,female,Portland,OR,97209,available',
    'Maple,cat,Tabby,young,small,female,Seattle,WA,98109,available',
  ].join('\n');

  const report = validateCsvImport(
    csv,
    [{ name: 'Clover', species: 'dog', breed: 'Mix', shelterId: 's1' }],
    's1'
  );

  assert.equal(report.totalRows, 3);
  assert.equal(report.validCount, 2);
  assert.equal(report.errorCount, 1);
  assert.equal(report.duplicateCount, 1);
  assert.equal(report.rows[0].isLikelyDuplicate, true);
  assert.ok(report.rows[1].errors.length > 0);
});
