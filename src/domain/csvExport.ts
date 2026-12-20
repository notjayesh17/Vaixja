export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function rowsToCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]);
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCsvCell(row[h])).join(','));
  }
  return lines.join('\r\n');
}

export function buildAllTablesCsvBundle(tables: Record<string, Record<string, unknown>[]>): string {
  const sections: string[] = [];
  for (const [tableName, rows] of Object.entries(tables)) {
    sections.push(`TABLE: ${tableName}`);
    sections.push(rows.length > 0 ? rowsToCsv(rows) : '(empty)');
    sections.push('');
  }
  return sections.join('\r\n');
}
