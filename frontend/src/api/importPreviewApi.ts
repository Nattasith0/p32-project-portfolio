import { getSessionCsrfToken } from './authApi'

export const MAX_PREVIEW_BYTES = 16 * 1024

const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/
const ISSUE_PATTERN = /^[A-Z][A-Z_]{0,63}$/
const FINGERPRINT_PATTERN = /^[0-9a-f]{64}$/
const RECEIPT_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const CONFLICT_CODES = new Set(['BATCH_ID_CONFLICT', 'IMPORT_NOT_READY', 'PREVIEW_CHANGED', 'IMPORT_BUSY'])
const STATUSES = ['ready', 'pending', 'error', 'already_imported'] as const

type RowStatus = (typeof STATUSES)[number]

type PreviewRow = {
  index: number
  sourceRecordId: string | null
  sourceRecordVersion: number | null
  targetId: string | null
  matchedOfferingId: string | null
  status: RowStatus
  issues: string[]
}

type ImportPreview = {
  batch: { id: string; interfaceId: 'IF01' | 'IF02'; year: string; term: string; referenceVersion: string }
  rows: PreviewRow[]
  canConfirm: boolean
  receiptId: string | null
  previewFingerprint: string | null
}

export class ImportPreviewError extends Error {
  constructor(readonly code: string) {
    super('Mock import preview failed')
    this.name = 'ImportPreviewError'
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && value === value.trim() && ID_PATTERN.test(value)
}

function isOptionalId(value: unknown): value is string | null {
  return value === null || isId(value)
}

function isVersion(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isSafeInteger(value) && value > 0)
}

function isRowStatus(value: unknown): value is RowStatus {
  return STATUSES.some((status) => status === value)
}

function isReceipt(value: unknown): value is string {
  return typeof value === 'string' && value.length === 36 && RECEIPT_PATTERN.test(value)
}

function isFingerprint(value: unknown): value is string {
  return typeof value === 'string' && value.length === 64 && FINGERPRINT_PATTERN.test(value)
}

function readPreview(data: unknown): ImportPreview {
  if (!isRecord(data) || !isRecord(data.batch) || !Array.isArray(data.rows) ||
      data.rows.length === 0 || typeof data.canConfirm !== 'boolean') {
    throw new TypeError('Invalid import preview response')
  }

  const { id, interfaceId, period, referenceVersion } = data.batch
  if (!isId(id) || (interfaceId !== 'IF01' && interfaceId !== 'IF02') ||
      !isRecord(period) || !isId(period.academic_year_id) || !isId(period.term_id) ||
      !isId(referenceVersion)) {
    throw new TypeError('Invalid import preview batch')
  }

  const rows = Array.from(data.rows, (row: unknown, index): PreviewRow => {
    if (!isRecord(row)) throw new TypeError('Invalid import preview row')
    const { sourceRecordId, sourceRecordVersion, targetId, matchedOfferingId, status, issues } = row
    if (row.index !== index || !isOptionalId(sourceRecordId) || !isVersion(sourceRecordVersion) ||
        !isOptionalId(targetId) || !isOptionalId(matchedOfferingId) || !isRowStatus(status) ||
        !Array.isArray(issues) ||
        Array.from(issues).some((issue) => typeof issue !== 'string' || !ISSUE_PATTERN.test(issue))) {
      throw new TypeError('Invalid import preview row')
    }
    return { index, sourceRecordId, sourceRecordVersion, targetId, matchedOfferingId, status, issues: [...issues] }
  })
  const canConfirm = rows.some((row) => row.status === 'ready') &&
    rows.every((row) => row.status === 'ready' || row.status === 'already_imported')
  if (canConfirm !== data.canConfirm) throw new TypeError('Invalid import preview eligibility')

  const { receiptId, previewFingerprint } = data
  if (receiptId !== null && !isReceipt(receiptId)) throw new TypeError('Invalid import preview receipt')
  const requiresFingerprint = canConfirm && receiptId === null
  if (requiresFingerprint ? !isFingerprint(previewFingerprint) : previewFingerprint !== null) {
    throw new TypeError('Invalid import preview fingerprint')
  }
  if (previewFingerprint !== null && !isFingerprint(previewFingerprint)) {
    throw new TypeError('Invalid import preview fingerprint')
  }

  return {
    batch: { id, interfaceId, year: period.academic_year_id, term: period.term_id, referenceVersion },
    rows,
    canConfirm,
    receiptId,
    previewFingerprint,
  }
}

async function readMockFile(file: File) {
  if (file.size === 0 || file.size > MAX_PREVIEW_BYTES) throw new ImportPreviewError('FILE_SIZE')
  const text = await file.text()
  let input: unknown
  try {
    input = JSON.parse(text)
  } catch {
    throw new ImportPreviewError('INVALID_MOCK_BATCH')
  }
  if (!isRecord(input) || input.schema_version !== 'mock-v1' ||
      (input.interface_id !== 'IF01' && input.interface_id !== 'IF02')) {
    throw new ImportPreviewError('INVALID_MOCK_BATCH')
  }

  return text
}

async function postMockImport(path: string, body: string, signal?: AbortSignal, fingerprint?: string) {
  const token = await getSessionCsrfToken(signal)
  if (token === null) throw new ImportPreviewError('AUTH_REQUIRED')
  signal?.throwIfAborted()
  const response = await fetch(path, {
    method: 'POST',
    signal,
    credentials: 'same-origin',
    cache: 'no-store',
    redirect: 'error',
    headers: {
      Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': token,
      ...(fingerprint === undefined ? {} : { 'X-Preview-Fingerprint': fingerprint }),
    },
    body,
  })

  if (response.status === 401) throw new ImportPreviewError('AUTH_REQUIRED')
  if (response.status === 404) throw new ImportPreviewError('MOCK_DISABLED')
  if (response.status === 400) throw new ImportPreviewError('INVALID_MOCK_BATCH')
  if (response.status === 413) throw new ImportPreviewError('FILE_SIZE')
  if (response.status === 403) {
    const error: unknown = await response.json().catch(() => null)
    throw new ImportPreviewError(isRecord(error) && error.code === 'FORBIDDEN' ? 'FORBIDDEN' : 'REQUEST_REJECTED')
  }
  if (response.status === 409) {
    const error: unknown = await response.json().catch(() => null)
    const code = isRecord(error) && typeof error.code === 'string' ? error.code : ''
    throw new ImportPreviewError(CONFLICT_CODES.has(code) ? code : 'REQUEST_FAILED')
  }
  if (response.status !== 200) throw new ImportPreviewError('REQUEST_FAILED')
  return response.json()
}

export async function requestImportPreview(file: File, signal?: AbortSignal): Promise<ImportPreview> {
  const body = await readMockFile(file)
  return readPreview(await postMockImport('/api/v1/admin/imports/mock-preview', body, signal))
}

export async function requestImportConfirmation(file: File, fingerprint: string, signal?: AbortSignal) {
  if (!isFingerprint(fingerprint)) throw new ImportPreviewError('PREVIEW_CHANGED')
  const body = await readMockFile(file)
  const data: unknown = await postMockImport('/api/v1/admin/imports/mock-confirm', body, signal, fingerprint)
  if (!isRecord(data) || !isReceipt(data.receiptId) || typeof data.replayed !== 'boolean') {
    throw new TypeError('Invalid import confirmation response')
  }
  return { receiptId: data.receiptId, replayed: data.replayed }
}
