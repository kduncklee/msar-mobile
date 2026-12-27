import type { member_cert_summary_ext } from '@/types/cert';
import { expect, it } from '@jest/globals';
import {
  buildCertColumns,
  computeCertColumnWidths,
  FIXED_CERT_COLUMNS,
  getCertCellValue,
} from '../certTable';

const sampleRows: member_cert_summary_ext[] = [
  {
    id: 1,
    full_name: 'Jane Doe',
    username: 'M101',
    status: 'Active',
    status_order: 1,
    certs: [
      { type: 'med', type_display: 'Medical', description: 'WFR 2027-05', color: '#47C39A', count: 1 },
      { type: 'cpr', description: 'Current', color: '#47C39A', count: 1 },
    ],
  },
  {
    id: 2,
    full_name: 'Alexander Bartholomew Montgomery-Smythe',
    username: 'M9999',
    status: 'Probationary',
    status_order: 2,
    certs: [
      { type: 'med', type_display: 'Medical', description: 'EMT-B', color: '#47C39A', count: 1 },
      { type: 'cpr', description: 'Expired 2024-01-01 (needs renewal)', color: '#F07676', count: 1 },
    ],
  },
];

it('preserves canonical cert.type as key when type_display differs', () => {
  const certCols = buildCertColumns(sampleRows);
  expect(certCols).toHaveLength(2);
  expect(certCols[0]).toMatchObject({ key: 'med', label: 'Medical' });
  expect(certCols[1]).toMatchObject({ key: 'cpr', label: 'cpr' });

  expect(getCertCellValue(sampleRows[0], certCols[0])).toBe('WFR 2027-05');
  expect(getCertCellValue(sampleRows[1], certCols[0])).toBe('EMT-B');
});

it('computes a width for every fixed and cert column on first load', () => {
  const allCols = [...FIXED_CERT_COLUMNS, ...buildCertColumns(sampleRows)];
  const widths = computeCertColumnWidths(allCols, sampleRows, 1);

  expect(widths).toHaveLength(allCols.length);
  for (let i = 0; i < allCols.length; i++) {
    expect(widths[i]).toBeGreaterThanOrEqual(allCols[i].bounds.min);
    expect(widths[i]).toBeLessThanOrEqual(allCols[i].bounds.max);
  }
  // Very long Name and CPR descriptions should clamp at their column maxes
  expect(widths[0]).toBe(FIXED_CERT_COLUMNS[0].bounds.max);
  expect(widths[4]).toBe(allCols[4].bounds.max);
});

it('scales column widths with fontScale', () => {
  const allCols = [...FIXED_CERT_COLUMNS, ...buildCertColumns(sampleRows)];
  const baseWidths = computeCertColumnWidths(allCols, sampleRows, 1);
  const largeWidths = computeCertColumnWidths(allCols, sampleRows, 1.5);

  for (let i = 0; i < allCols.length; i++) {
    expect(largeWidths[i]).toBeGreaterThan(baseWidths[i]);
  }
});

it('returns empty cert columns when data is undefined', () => {
  expect(buildCertColumns(undefined)).toEqual([]);
});
