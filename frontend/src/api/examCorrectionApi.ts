import { getSessionCsrfToken } from './authApi'
import { getReportPdfInputError, isPdfSize, readPdfResponse } from './reportFile'

export type CorrectionArea = 'student' | 'advisor' | 'course-manager' | 'examiner'
export type CorrectionCheck = { itemNumber: number; outcome: 'accepted' | 'changes_required'; note: string | null }
export type CorrectionVersion = {
  version: number
  note: string
  submittedAt: string
  status: 'pending' | 'changes_required' | 'accepted'
  reviewedAt: string | null
  reviewer: string | null
  checks: CorrectionCheck[]
  // null เมื่อ API รุ่นก่อน migration ไม่ส่งข้อมูล ไม่ได้แปลว่าไม่มีไฟล์
  submittedByName: string | null
  pdfBytes: number | null
}
export const windowStatuses = ['missing_reference', 'open', 'overdue', 'completed_on_time', 'completed_late'] as const
type Announcement = { sequence: number; announcedOn: string; recordedByName: string; recordedAt: string }
export type AnnouncementRecord = Announcement & { note: string; evidenceBytes: number }
// PLAN-14: กรอบแก้ปกติ 14 วันนับจากวันประกาศผลที่บันทึกพร้อมหลักฐาน ไม่มีวันประกาศก็ไม่มีวันครบกำหนด
export type CorrectionWindow = {
  daysAllowed: number
  announcement: Announcement | null
  dueOn: string | null
  status: typeof windowStatuses[number]
  completedOn: string | null
  // ส่งเฉพาะผู้ดูแลรายวิชา
  history: AnnouncementRecord[] | null
}
export type CorrectionPage = {
  // null เมื่อ API รุ่นก่อนไม่ส่งข้อมูลกรอบแก้
  window: CorrectionWindow | null
  canSetItems: boolean
  items: { itemNumber: number; instruction: string }[]
  versions: CorrectionVersion[]
  nextBefore: number | null
}
type AdvisorCorrection = {
  requestId: string
  title: string
  groupLabel: string
  courseCode: string
  academicYear: number
  termCode: string
  feedback: string
}
type AdvisorQueue = { requests: AdvisorCorrection[]; nextCursor: string | null }

export class CorrectionError extends Error {
  constructor(readonly status: number, message = '') { super(message) }
}

const statuses = ['pending', 'changes_required', 'accepted'] as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isVersionNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value < 2147483647
}

function isDateTime(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
}

function readCheck(value: unknown): CorrectionCheck {
  if (!isRecord(value) || !isVersionNumber(value.itemNumber) ||
      (value.outcome !== 'accepted' && value.outcome !== 'changes_required') ||
      (value.note !== null && typeof value.note !== 'string') ||
      (value.outcome === 'changes_required' && !value.note)) throw new TypeError('Invalid correction check')
  return { itemNumber: value.itemNumber, outcome: value.outcome, note: value.note }
}

// ผลตรวจรายข้อมีเมื่อฉบับนั้นถูกตรวจแล้วเท่านั้น และผ่านเมื่อทุกข้อผ่าน
function readVersion(value: unknown): CorrectionVersion {
  if (!isRecord(value) || !isVersionNumber(value.version) || typeof value.note !== 'string' ||
      !isDateTime(value.submittedAt) || !statuses.some((status) => status === value.status) ||
      !Array.isArray(value.checks)) throw new TypeError('Invalid correction version')
  const status = value.status as CorrectionVersion['status']
  const checks = value.checks.map(readCheck)
  const reviewed = status !== 'pending'
  if (reviewed ? !isDateTime(value.reviewedAt) || typeof value.reviewer !== 'string' || !checks.length ||
      (status === 'accepted') !== checks.every(({ outcome }) => outcome === 'accepted')
    : value.reviewedAt !== null || value.reviewer !== null || checks.length) throw new TypeError('Invalid correction review')
  let submittedByName: string | null = null
  let pdfBytes: number | null = null
  if ('submittedByName' in value || 'pdfBytes' in value) {
    if (typeof value.submittedByName !== 'string' || !value.submittedByName.trim() || !isPdfSize(value.pdfBytes)) {
      throw new TypeError('Invalid correction file metadata')
    }
    submittedByName = value.submittedByName
    pdfBytes = value.pdfBytes
  }
  return {
    version: value.version, note: value.note, submittedAt: value.submittedAt, status,
    reviewedAt: reviewed ? value.reviewedAt as string : null, reviewer: reviewed ? value.reviewer as string : null,
    checks, submittedByName, pdfBytes,
  }
}

const isDay = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value))

function readAnnouncement(value: unknown): Announcement {
  if (!isRecord(value) || !isVersionNumber(value.sequence) || !isDay(value.announcedOn) ||
      typeof value.recordedByName !== 'string' || !value.recordedByName.trim() || !isDateTime(value.recordedAt)) {
    throw new TypeError('Invalid exam announcement')
  }
  return { sequence: value.sequence, announcedOn: value.announcedOn, recordedByName: value.recordedByName, recordedAt: value.recordedAt }
}

function readHistory(value: unknown): AnnouncementRecord[] {
  if (!Array.isArray(value)) throw new TypeError('Invalid exam announcement history')
  let previous = Infinity
  return value.map((item: unknown) => {
    const record = readAnnouncement(item)
    const { note, evidenceBytes } = item as Record<string, unknown>
    if (record.sequence >= previous || typeof note !== 'string' || !note.trim() || !isPdfSize(evidenceBytes)) {
      throw new TypeError('Invalid exam announcement history')
    }
    previous = record.sequence
    return { ...record, note, evidenceBytes }
  })
}

function readWindow(value: unknown): CorrectionWindow | null {
  if (value === undefined) return null
  if (!isRecord(value) || !isVersionNumber(value.daysAllowed) || !windowStatuses.some((status) => status === value.status) ||
      (value.dueOn !== null && !isDay(value.dueOn)) || (value.completedOn !== null && !isDay(value.completedOn))) {
    throw new TypeError('Invalid correction window')
  }
  const status = value.status as CorrectionWindow['status']
  const announcement = value.announcement === null ? null : readAnnouncement(value.announcement)
  const missing = status === 'missing_reference'
  if (missing !== (announcement === null) || missing !== (value.dueOn === null) ||
      (!missing && status.startsWith('completed') !== (value.completedOn !== null))) {
    throw new TypeError('Invalid correction window state')
  }
  return {
    daysAllowed: value.daysAllowed, announcement, dueOn: value.dueOn as string | null, status,
    completedOn: value.completedOn as string | null,
    history: value.history === undefined ? null : readHistory(value.history),
  }
}

function readPage(value: unknown, before: number | null): CorrectionPage {
  if (!isRecord(value) || typeof value.canSetItems !== 'boolean' || !Array.isArray(value.items) ||
      !Array.isArray(value.versions) || value.versions.length > 10 ||
      (value.nextBefore !== null && !isVersionNumber(value.nextBefore))) throw new TypeError('Invalid correction page')
  const items = value.items.map((item) => {
    if (!isRecord(item) || !isVersionNumber(item.itemNumber) || typeof item.instruction !== 'string') {
      throw new TypeError('Invalid correction item')
    }
    return { itemNumber: item.itemNumber, instruction: item.instruction }
  })
  const versions = value.versions.map(readVersion)
  let previous = before ?? Infinity
  for (const { version } of versions) {
    if (version >= previous) throw new TypeError('Invalid correction version order')
    previous = version
  }
  if (value.nextBefore !== null && (versions.length !== 10 || value.nextBefore !== previous)) {
    throw new TypeError('Invalid correction cursor')
  }
  return { canSetItems: value.canSetItems, items, versions, nextBefore: value.nextBefore, window: readWindow(value.window) }
}

export function correctionErrorMessage(error: unknown) {
  if (error instanceof CorrectionError) {
    if (error.message) return error.message
    if (error.status === 401) return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
    if (error.status === 403 || error.status === 404) return 'คุณไม่มีสิทธิ์เข้าถึงรายการแก้ไขนี้'
    if (error.status === 409) return 'รายการหรือฉบับเปลี่ยนแล้ว กรุณาโหลดข้อมูลล่าสุด'
    if (error.status === 413) return 'ไฟล์ PDF ต้องมีขนาดไม่เกิน 5 MiB'
    if (error.status === 400) return 'กรุณาตรวจรายการแก้ไขและข้อมูลที่ส่ง'
  }
  return 'ดำเนินการไม่สำเร็จ กรุณาโหลดข้อมูลล่าสุด'
}

function requestPath(area: CorrectionArea, requestId: string) {
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(requestId)) throw new TypeError('Invalid exam request ID')
  return `/api/v1/${area}/exam-corrections/${requestId.toLowerCase()}`
}

export function correctionPdfUrl(area: CorrectionArea, requestId: string, version: number) {
  if (!isVersionNumber(version)) throw new TypeError('Invalid correction version')
  return `${requestPath(area, requestId)}/versions/${version}/pdf`
}

// ดาวน์โหลดผ่าน fetch เพื่อแสดงข้อความเมื่อ session หรือสิทธิ์เปลี่ยน แทนการเปิดหน้า JSON ของ API
export async function downloadCorrectionPdf(area: CorrectionArea, requestId: string, version: number, signal?: AbortSignal) {
  return downloadPdf(correctionPdfUrl(area, requestId, version), `exam-correction-${requestId.toLowerCase()}-v${version}.pdf`, signal)
}

export function announcementPdfUrl(requestId: string, sequence: number) {
  if (!isVersionNumber(sequence)) throw new TypeError('Invalid exam announcement')
  return `${requestPath('course-manager', requestId)}/announcements/${sequence}/pdf`
}

export async function downloadAnnouncementPdf(requestId: string, sequence: number, signal?: AbortSignal) {
  return downloadPdf(announcementPdfUrl(requestId, sequence), `exam-announcement-${requestId.toLowerCase()}-${sequence}.pdf`, signal)
}

async function downloadPdf(path: string, filename: string, signal?: AbortSignal) {
  const response = await fetch(path, {
    signal, credentials: 'same-origin', cache: 'no-store', redirect: 'error', headers: { Accept: 'application/pdf' },
  })
  if (response.status !== 200) throw new CorrectionError(response.status)
  const blob = await readPdfResponse(response, signal)
  return { blob, filename }
}

async function read<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(path, { signal, credentials: 'same-origin', cache: 'no-store', redirect: 'error' })
  if (response.status !== 200) throw new CorrectionError(response.status)
  return response.json()
}

async function write(path: string, body: string | FormData, status: 201 | 204, signal: AbortSignal) {
  const token = await getSessionCsrfToken(signal)
  if (token === null) throw new CorrectionError(401)
  const headers: Record<string, string> = { 'X-CSRF-Token': token }
  if (typeof body === 'string') headers['Content-Type'] = 'application/json'
  const response = await fetch(path, { method: 'POST', body, headers, signal, credentials: 'same-origin', cache: 'no-store', redirect: 'error' })
  if (response.status !== status) {
    const failure: unknown = await response.json().catch(() => null)
    throw new CorrectionError(response.status, isRecord(failure) && failure.code === 'EXAM_ANNOUNCEMENT_IN_FUTURE'
      ? 'วันประกาศผลต้องไม่อยู่หลังวันนี้ตามเวลาไทย' : '')
  }
}

export function listAdvisorCorrections(after: string | null, signal: AbortSignal) {
  const query = after ? '?after=' + encodeURIComponent(after) : ''
  return read<AdvisorQueue>('/api/v1/advisor/exam-corrections' + query, signal)
}

export async function getCorrections(area: CorrectionArea, requestId: string, before: number | null, signal: AbortSignal) {
  if (before !== null && !isVersionNumber(before)) throw new TypeError('Invalid correction cursor')
  const query = before === null ? '' : '?before=' + before
  return readPage(await read<unknown>(requestPath(area, requestId) + query, signal), before)
}

export function saveCorrectionItems(area: CorrectionArea, requestId: string, items: string[], signal: AbortSignal) {
  if (!items.length || items.length > 20 || items.some((item) => [...item].length > 500)) {
    throw new CorrectionError(400, 'กรุณากรอก 1–20 รายการ รายการละไม่เกิน 500 ตัวอักษร')
  }
  if (new Set(items).size !== items.length) throw new CorrectionError(400, 'กรุณาลบรายการแก้ไขที่ซ้ำกัน')
  return write(requestPath(area, requestId) + '/items', JSON.stringify({ items }), 204, signal)
}

export function submitCorrection(requestId: string, previous: number, form: FormData, signal: AbortSignal) {
  const file = form.get('pdf')
  const error = getReportPdfInputError(file instanceof File ? file : null)
  if (!(file instanceof File) || error) throw new CorrectionError(400, error ?? 'กรุณาเลือกไฟล์ PDF')
  const note = String(form.get('note') ?? '').trim()
  if (!note || [...note].length > 2000) throw new CorrectionError(400, 'กรุณาระบุสรุปการแก้ไข 1–2,000 ตัวอักษร')
  form.set('note', note)
  form.set('pdf', file.type === 'application/pdf' ? file : new File([file], file.name, { type: 'application/pdf' }))
  form.set('previous', String(previous))
  return write(requestPath('student', requestId) + '/versions', form, 201, signal)
}

export function reviewCorrection(requestId: string, version: number, items: CorrectionCheck[], signal: AbortSignal) {
  if (items.some(({ note, outcome }) => (outcome === 'changes_required' && !note) || (note && [...note].length > 500))) {
    throw new CorrectionError(400, 'กรุณาระบุข้อเสนอแนะสำหรับข้อที่ส่งกลับแก้ไข โดยใช้ไม่เกิน 500 ตัวอักษรต่อข้อ')
  }
  return write(requestPath('advisor', requestId) + `/versions/${version}/review`, JSON.stringify({ items }), 204, signal)
}

export function saveExamAnnouncement(requestId: string, previous: number, form: FormData, signal: AbortSignal) {
  const announcedOn = String(form.get('announcedOn') ?? '')
  if (!isDay(announcedOn) || !/^(20\d\d|2100)-/.test(announcedOn)) {
    throw new CorrectionError(400, 'กรุณาเลือกวันประกาศผลตามเอกสาร (ปี ค.ศ.)')
  }
  const note = String(form.get('note') ?? '').trim()
  if (!note || [...note].length > 2000) throw new CorrectionError(400, 'กรุณาระบุหมายเหตุ 1–2,000 ตัวอักษร')
  const file = form.get('pdf')
  const error = getReportPdfInputError(file instanceof File ? file : null)
  if (!(file instanceof File) || error) throw new CorrectionError(400, error ?? 'กรุณาเลือกไฟล์ PDF')
  const body = new FormData()
  body.set('previous', String(previous))
  body.set('announcedOn', announcedOn)
  body.set('note', note)
  body.set('pdf', file.type === 'application/pdf' ? file : new File([file], file.name, { type: 'application/pdf' }))
  return write(requestPath('course-manager', requestId) + '/announcements', body, 204, signal)
}
