import type { member_cert_summary, member_cert_summary_ext } from '@/types/cert';

export interface ColumnBounds {
  min: number;
  max: number;
}

export interface FixedColumn {
  id: string;
  kind: 'fixed';
  key: 'full_name' | 'username' | 'status';
  label: string;
  bounds: ColumnBounds;
}

export interface CertColumn {
  id: string;
  kind: 'cert';
  key: string;
  label: string;
  bounds: ColumnBounds;
}

export type CertTableColumn = FixedColumn | CertColumn;

export const FIXED_CERT_COLUMNS: readonly FixedColumn[] = [
  { id: 'fixed:full_name', kind: 'fixed', key: 'full_name', label: 'Name', bounds: { min: 100, max: 220 } },
  { id: 'fixed:username', kind: 'fixed', key: 'username', label: 'ID', bounds: { min: 56, max: 140 } },
  { id: 'fixed:status', kind: 'fixed', key: 'status', label: 'Status', bounds: { min: 70, max: 150 } },
];

const CERT_COLUMN_BOUNDS: ColumnBounds = { min: 64, max: 180 };

const CELL_HORIZONTAL_CHROME = 18; // paddingHorizontal (8 * 2) + borderWidth (1 * 2)
const HEADER_ARROW_WIDTH = 20; // arrowImage width (16) + gap (4)
const HEADER_CHAR_WIDTH = 9.2;
const BODY_CHAR_WIDTH = 8.5;

export function buildCertColumns(rows: readonly member_cert_summary[] | undefined): CertColumn[] {
  const seen = new Set<string>();
  const columns: CertColumn[] = [];
  if (!rows) {
    return columns;
  }
  for (const row of rows) {
    for (const cert of row.certs ?? []) {
      if (!seen.has(cert.type)) {
        seen.add(cert.type);
        columns.push({
          id: `cert:${cert.type}`,
          kind: 'cert',
          key: cert.type,
          label: cert.type_display || cert.type,
          bounds: CERT_COLUMN_BOUNDS,
        });
      }
    }
  }
  return columns;
}

export function getCertCellValue(
  row: member_cert_summary_ext,
  column: CertTableColumn,
): string | undefined {
  if (column.kind === 'fixed') {
    return row[column.key];
  }
  return row.certs?.find(c => c.type === column.key)?.description;
}

function estimateTextWidth(text: string | undefined, charWidth: number, fontScale: number): number {
  if (!text) {
    return 0;
  }
  return text.length * charWidth * fontScale;
}

export function computeCertColumnWidths(
  columns: readonly CertTableColumn[],
  rows: readonly member_cert_summary_ext[],
  fontScale = 1,
): number[] {
  const effectiveScale = Math.max(1, fontScale);

  return columns.map((column) => {
    let maxWidth = estimateTextWidth(column.label, HEADER_CHAR_WIDTH, effectiveScale)
      + CELL_HORIZONTAL_CHROME
      + HEADER_ARROW_WIDTH;

    for (const row of rows) {
      const value = getCertCellValue(row, column);
      const cellWidth = estimateTextWidth(value, BODY_CHAR_WIDTH, effectiveScale)
        + CELL_HORIZONTAL_CHROME;
      if (cellWidth > maxWidth) {
        maxWidth = cellWidth;
      }
    }

    const minWidth = Math.ceil(column.bounds.min * effectiveScale);
    const maxAllowedWidth = Math.ceil(column.bounds.max * effectiveScale);
    return Math.ceil(Math.min(maxAllowedWidth, Math.max(minWidth, maxWidth)));
  });
}
