import { getSessionCsrfToken } from './authApi'
import { getReportPdfInputError, isPdfSize, readPdfResponse } from './reportFile'

export type ThesisArea = 'student' | 'advisor' | 'course-manager'
export const bindingOutcomes = { approved: 'อนุมัติเข้าเล่ม', changes_required: 'ส่งกลับให้แก้ไข' } as const
type BindingOutcome = keyof typeof bindingOutcomes
export const thesisOutcomes = { passed: 'ผ่าน', changes_required: 'ต้องแก้ไข', not_applicable: 'ไม่เกี่ยวข้อง' } as const
type ThesisOutcome = keyof typeof thesisOutcomes
type ThesisItem = { itemNumber: number; label: string }
export type ThesisCheck = { itemNumber: number; outcome: ThesisOutcome; note: string | null }
// ผลตรวจที่บันทึกไว้กับฉบับ ชื่อข้อเป็นข้อความ ณ เวลาตรวจ และเป็น null เมื่อข้อมูลเดิมไม่ได้เก็บไว้
export type RecordedThesisCheck = ThesisCheck & { label: string | null }
export type ThesisVersion = {
  version: number
  submittedAt: string
  status: 'pending' | 'changes_required' | 'endorsed'
  reviewer: string | null
  reviewedAt: string | null
  checklistRevision: string | null
  checks: RecordedThesisCheck[] | null
  bindingDecision: { outcome: BindingOutcome; note: string | null; decidedAt: string; decider: string } | null
  // null เมื่อ API รุ่นก่อน migration ไม่ส่งข้อมูล ไม่ได้แปลว่าไม่มีไฟล์
  submittedByName: string | null
  pdfBytes: number | null
}
export type ThesisPage = {
  checklist: ThesisItem[]; versions: ThesisVersion[]; nextBefore: number | null
  // รุ่นเช็กลิสต์ที่จะใช้บันทึกผลครั้งถัดไป null เมื่อ API รุ่นก่อนไม่ส่งข้อมูล
  checklistRevision: string | null
}
type AdvisorThesis = {
  requestId: string; title: string; groupLabel: string; courseCode: string; academicYear: number; termCode: string
  // เฉพาะคิวผู้ดูแลรายวิชา: สถานะหลักฐานส่งเล่ม null คือยังไม่มีเล่มที่อนุมัติเข้าเล่ม
  receiptStatus?: string | null
}
type AdvisorQueue = { requests: AdvisorThesis[]; nextCursor: string | null }

export class ThesisError extends Error {
  constructor(readonly status: number, message = '') { super(message) }
}

export function thesisErrorMessage(error: unknown) {
  if (error instanceof ThesisError) {
    if (error.message) return error.message
    if (error.status === 401) return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
    if (error.status === 403 || error.status === 404) return 'ไม่พบเล่มที่คุณมีสิทธิ์เข้าถึง'
    if (error.status === 409) return 'สถานะหรือฉบับเปลี่ยนแล้ว กรุณาโหลดข้อมูลล่าสุด'
    if (error.status === 413) return 'ไฟล์ PDF ต้องมีขนาดไม่เกิน 5 MiB'
    if (error.status === 400) return 'กรุณาตรวจข้อมูลเล่มและผลตรวจรายข้อ'
  }
  return 'ดำเนินการไม่สำเร็จ กรุณาโหลดข้อมูลล่าสุด'
}

export function thesisPath(area: ThesisArea, requestId: string) {
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(requestId)) throw new TypeError('Invalid exam request ID')
  return `/api/v1/${area}/theses/${requestId.toLowerCase()}`
}

const statuses = ['pending', 'changes_required', 'endorsed'] as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isVersionNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value < 2147483647
}

function isDateTime(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== ''
}

function readItem(value: unknown): ThesisItem {
  if (!isRecord(value) || !isVersionNumber(value.itemNumber) || !isText(value.label)) {
    throw new TypeError('Invalid thesis checklist item')
  }
  return { itemNumber: value.itemNumber, label: value.label }
}

function readRecordedCheck(value: unknown): RecordedThesisCheck {
  if (!isRecord(value) || !isVersionNumber(value.itemNumber) ||
      !Object.hasOwn(thesisOutcomes, String(value.outcome)) ||
      (value.label != null && !isText(value.label)) || (value.note != null && typeof value.note !== 'string')) {
    throw new TypeError('Invalid thesis check')
  }
  return {
    itemNumber: value.itemNumber, outcome: value.outcome as ThesisOutcome,
    label: (value.label as string | null | undefined) ?? null, note: (value.note as string | null | undefined) ?? null,
  }
}

function readBindingDecision(value: unknown): ThesisVersion['bindingDecision'] {
  if (value === null) return null
  if (!isRecord(value) || !Object.hasOwn(bindingOutcomes, String(value.outcome)) || !isDateTime(value.decidedAt) ||
      !isText(value.decider) || (value.note !== null && typeof value.note !== 'string') ||
      (value.outcome === 'changes_required' && !value.note)) throw new TypeError('Invalid binding decision')
  return {
    outcome: value.outcome as BindingOutcome, note: value.note as string | null,
    decidedAt: value.decidedAt, decider: value.decider,
  }
}

// การรับรองของที่ปรึกษาต้องมีผลตรวจครบ และผลพิจารณาเข้าเล่มมีได้เฉพาะฉบับที่รับรองแล้ว
function readReview(value: Record<string, unknown>, status: ThesisVersion['status']) {
  const bindingDecision = readBindingDecision(value.bindingDecision)
  if (bindingDecision !== null && status !== 'endorsed') throw new TypeError('Invalid binding decision state')
  if (status === 'pending') {
    if (value.reviewer !== null || value.reviewedAt !== null || value.checklistRevision !== null || value.checks !== null) {
      throw new TypeError('Invalid pending thesis review')
    }
    return { reviewer: null, reviewedAt: null, checklistRevision: null, checks: null, bindingDecision }
  }
  if (!isText(value.reviewer) || !isDateTime(value.reviewedAt) || !isText(value.checklistRevision) ||
      !Array.isArray(value.checks) || !value.checks.length) throw new TypeError('Invalid thesis review')
  const checks = value.checks.map(readRecordedCheck)
  const needsChanges = checks.some(({ outcome }) => outcome === 'changes_required')
  if (new Set(checks.map(({ itemNumber }) => itemNumber)).size !== checks.length ||
      (status === 'endorsed' ? needsChanges || !checks.some(({ outcome }) => outcome === 'passed') : !needsChanges)) {
    throw new TypeError('Invalid thesis review outcome')
  }
  return { reviewer: value.reviewer, reviewedAt: value.reviewedAt, checklistRevision: value.checklistRevision, checks, bindingDecision }
}

function readVersion(value: unknown): ThesisVersion {
  if (!isRecord(value) || !isVersionNumber(value.version) || !isDateTime(value.submittedAt) ||
      !statuses.some((status) => status === value.status)) throw new TypeError('Invalid thesis version')
  const status = value.status as ThesisVersion['status']
  let submittedByName: string | null = null
  let pdfBytes: number | null = null
  if ('submittedByName' in value || 'pdfBytes' in value) {
    if (!isText(value.submittedByName) || !isPdfSize(value.pdfBytes)) throw new TypeError('Invalid thesis file metadata')
    submittedByName = value.submittedByName
    pdfBytes = value.pdfBytes
  }
  return { version: value.version, submittedAt: value.submittedAt, status, ...readReview(value, status), submittedByName, pdfBytes }
}

function readPage(value: unknown, before: number | null): ThesisPage {
  if (!isRecord(value) || !Array.isArray(value.checklist) || !Array.isArray(value.versions) || value.versions.length > 10 ||
      (value.nextBefore !== null && !isVersionNumber(value.nextBefore))) throw new TypeError('Invalid thesis page')
  const checklist = value.checklist.map(readItem)
  const versions = value.versions.map(readVersion)
  let previous = before ?? Infinity
  for (const { version } of versions) {
    if (version >= previous) throw new TypeError('Invalid thesis version order')
    previous = version
  }
  if (value.nextBefore !== null && (versions.length !== 10 || value.nextBefore !== previous)) {
    throw new TypeError('Invalid thesis cursor')
  }
  const checklistRevision = value.checklistRevision ?? null
  if (checklistRevision !== null && !isText(checklistRevision)) throw new TypeError('Invalid thesis checklist revision')
  return { checklist, versions, nextBefore: value.nextBefore, checklistRevision }
}

export function thesisPdfUrl(area: ThesisArea, requestId: string, version: number) {
  if (!isVersionNumber(version)) throw new TypeError('Invalid thesis version')
  return `${thesisPath(area, requestId)}/versions/${version}/pdf`
}

// ดาวน์โหลดผ่าน fetch เพื่อแสดงข้อความเมื่อ session หรือสิทธิ์เปลี่ยน แทนการเปิดหน้า JSON ของ API
export async function downloadThesisPdf(area: ThesisArea, requestId: string, version: number, signal?: AbortSignal) {
  const path = thesisPdfUrl(area, requestId, version)
  const response = await fetch(path, {
    signal, credentials: 'same-origin', cache: 'no-store', redirect: 'error', headers: { Accept: 'application/pdf' },
  })
  if (response.status !== 200) throw new ThesisError(response.status)
  const blob = await readPdfResponse(response, signal)
  return { blob, filename: `thesis-${requestId.toLowerCase()}-v${version}.pdf` }
}

export async function readThesisJson<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(path, { signal, credentials: 'same-origin', cache: 'no-store', redirect: 'error' })
  if (response.status !== 200) throw new ThesisError(response.status)
  return response.json()
}

const failureMessages: Record<string, string> = {
  THESIS_CHECKLIST_CHANGED: 'รุ่นเช็กลิสต์เปลี่ยนแล้ว กรุณาโหลดข้อมูลล่าสุดก่อนบันทึกผล',
  THESIS_RECEIPT_VERSION_NOT_APPROVED: 'อ้างได้เฉพาะเล่มรุ่นที่อนุมัติเข้าเล่มแล้ว กรุณาโหลดข้อมูลล่าสุด',
  THESIS_RECEIPT_CONFLICT: 'สถานะหลักฐานส่งเล่มเปลี่ยนแล้ว กรุณาโหลดข้อมูลล่าสุด',
  INVALID_THESIS_RECEIPT: 'กรุณาตรวจข้อมูลหลักฐานส่งเล่ม ผลตรวจ และเหตุผล',
}

export async function writeThesisChange(path: string, body: string | FormData, status: 201 | 204, signal: AbortSignal) {
  const token = await getSessionCsrfToken(signal)
  if (token === null) throw new ThesisError(401)
  const headers: Record<string, string> = { 'X-CSRF-Token': token }
  if (typeof body === 'string') headers['Content-Type'] = 'application/json'
  const response = await fetch(path, { method: 'POST', body, headers, signal, credentials: 'same-origin', cache: 'no-store', redirect: 'error' })
  if (response.status !== status) {
    const failure: unknown = await response.json().catch(() => null)
    const code = isRecord(failure) ? String(failure.code) : ''
    throw new ThesisError(response.status, Object.hasOwn(failureMessages, code) ? failureMessages[code] : '')
  }
}

export function listTheses(area: 'advisor' | 'course-manager', after: string | null, signal: AbortSignal) {
  const query = after ? '?after=' + encodeURIComponent(after) : ''
  return readThesisJson<AdvisorQueue>(`/api/v1/${area}/theses` + query, signal)
}

export function recordBindingDecision(requestId: string, version: number, form: FormData, signal: AbortSignal) {
  const outcome = form.get('outcome')
  const note = String(form.get('note') ?? '').trim()
  if ((outcome !== 'approved' && outcome !== 'changes_required') || [...note].length > 2000 ||
      (outcome === 'changes_required' && !note)) {
    throw new ThesisError(400, 'กรุณาเลือกผลพิจารณาและระบุเหตุผลเมื่อส่งกลับให้แก้ไข')
  }
  return writeThesisChange(thesisPath('course-manager', requestId) + `/versions/${version}/binding-decision`,
    JSON.stringify({ outcome, note: note || null }), 204, signal)
}

export async function getThesis(area: ThesisArea, requestId: string, before: number | null, signal: AbortSignal) {
  if (before !== null && !isVersionNumber(before)) throw new TypeError('Invalid thesis cursor')
  const query = before === null ? '' : '?before=' + before
  return readPage(await readThesisJson<unknown>(thesisPath(area, requestId) + query, signal), before)
}

export function submitThesis(requestId: string, previous: number, form: FormData, signal: AbortSignal) {
  const file = form.get('pdf')
  const error = getReportPdfInputError(file instanceof File ? file : null)
  if (!(file instanceof File) || error) throw new ThesisError(400, error ?? 'กรุณาเลือกไฟล์ PDF')
  form.set('previous', String(previous))
  if (file.type !== 'application/pdf') form.set('pdf', new File([file], file.name, { type: 'application/pdf' }))
  return writeThesisChange(thesisPath('student', requestId) + '/versions', form, 201, signal)
}

export function reviewThesis(
  requestId: string, version: number, items: ThesisCheck[], signal: AbortSignal, checklistRevision: string | null = null,
) {
  if (items.some(({ note, outcome }) => (outcome !== 'passed' && !note) || (note !== null && [...note].length > 500))) {
    throw new ThesisError(400, 'ระบุเหตุผลสำหรับข้อที่ต้องแก้ไขหรือไม่เกี่ยวข้อง โดยใช้ไม่เกิน 500 ตัวอักษรต่อข้อ')
  }
  if (items.every(({ outcome }) => outcome === 'not_applicable')) {
    throw new ThesisError(400, 'กรุณาบันทึกผลอย่างน้อยหนึ่งข้อเป็นผ่านหรือต้องแก้ไข')
  }
  const body = checklistRevision === null ? { items } : { items, checklistRevision }
  return writeThesisChange(thesisPath('advisor', requestId) + `/versions/${version}/review`, JSON.stringify(body), 204, signal)
}
