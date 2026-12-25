import { createHash } from 'node:crypto'

export function digestJson(value) {
  const canonical = JSON.stringify(value, (_key, entry) => {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return entry
    return Object.fromEntries(Object.keys(entry).sort().map((key) => [key, entry[key]]))
  })
  return createHash('sha256').update(canonical).digest('hex')
}

export function digestImportPackage(batch) {
  return digestJson(['mock-package-v1', batch])
}

export function digestImportRecord(period, data) {
  return digestJson([
    'mock-record-v1', period.academic_year_id, period.term_id, data,
  ])
}

export function fingerprintImportPreview(batch, preview) {
  return digestJson(['mock-preview-v1', digestImportPackage(batch), preview])
}
