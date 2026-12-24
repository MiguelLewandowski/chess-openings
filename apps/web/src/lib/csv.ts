export type CsvValue = string | number | null

// RFC 4180: a field with a separator, quote or line break goes in quotes, with quotes doubled.
// A leading = + - @ would run as a formula in a spreadsheet, so it gets a quote mark first.
function field(value: CsvValue): string {
  let text = value === null ? '' : String(value)
  if (/^[=+\-@]/.test(text)) text = `'${text}`
  return /[",;\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function csv(rows: readonly (readonly CsvValue[])[], separator: ',' | ';' = ','): string {
  return rows.map((row) => row.map(field).join(separator)).join('\r\n') + '\r\n'
}
