import { getSessionCsrfToken } from './authApi'
import { getReportPdfInputError } from './reportFile'

const root = '/api/v1/special-cases'
export const specialCaseKinds = {
  withdrawal: 'ถอนรายวิชา', incomplete: 'ขอ I', member_change: 'เปลี่ยนสมาชิก',
  topic_change: 'เปลี่ยนหัวข้อ', other: 'อื่น ๆ',
} as const
export const specialCaseOutcomes = { approved: 'อนุมัติ', declined: 'ไม่อนุมัติ', withdrawn: 'ถอนคำขอ' } as const

export type SpecialCaseProject = {
  projectId: string; groupLabel: string; courseCode: string; academicYear: number; termCode: string; canDelegate: boolean
}
export type SpecialCase = {
  caseId: string
  kind: keyof typeof specialCaseKinds
  reason: string
  recordedAt: string
  recordedBy: string
  decision: {
    outcome: keyof typeof specialCaseOutcomes; authority: string; note: string; recordedAt: string; recordedBy: string
    // วันเริ่มและครบกำหนดตามเอกสารอนุมัติคำร้อง I; null เมื่อไม่ใช้ หรือผลเดิมไม่ได้เก็บไว้
    incompletePeriod: { startDate: string; dueDate: string } | null
  } | null
}
type Page<T> = { nextCursor: string | null } & T

export class SpecialCaseError extends Error {
  constructor(readonly status: number, message = '') { super(message) }
}

const isDay = (value: unknown): value is string => typeof value === 'string' && /^(20\d\d|2100)-\d\d-\d\d$/.test(value) &&
  new Date(value + 'T00:00:00Z').toJSON()?.startsWith(value) === true

// FR-14.04: ตรวจก่อนส่งด้วยข้อความเดียวกับ Backend ซึ่งตรวจซ้ำเสมอ คืนข้อความว่างเมื่อผ่าน
export function incompletePeriodError(outcome: string, startDate: string, dueDate: string) {
  if (outcome !== 'approved') return startDate || dueDate ? 'วันเริ่มและวันครบกำหนดใช้กับผลอนุมัติคำร้อง I เท่านั้น' : ''
  if (!startDate && !dueDate) return 'ผลอนุมัติคำร้อง I ต้องระบุวันเริ่มและวันครบกำหนดตามเอกสารอนุมัติ'
  if (!startDate) return 'กรุณาระบุวันเริ่มตามเอกสารอนุมัติคำร้อง I'
  if (!dueDate) return 'กรุณาระบุวันครบกำหนดตามเอกสารอนุมัติคำร้อง I'
  if (!isDay(startDate) || !isDay(dueDate)) return 'วันเริ่มและวันครบกำหนดต้องเป็นวันที่จริงรูปแบบปี ค.ศ.'
  return dueDate < startDate ? 'วันครบกำหนดต้องไม่อยู่ก่อนวันเริ่ม' : ''
}

export function specialCaseErrorMessage(error: unknown) {
  if (error instanceof SpecialCaseError) {
    if (error.message) return error.message
    if (error.status === 401) return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
    if (error.status === 403 || error.status === 404) return 'ไม่พบรายการที่คุณมีสิทธิ์เข้าถึง'
    if (error.status === 409) return 'รายการนี้ถูกบันทึกแล้ว กรุณาโหลดข้อมูลล่าสุด'
    if (error.status === 413) return 'ไฟล์ PDF ต้องมีขนาดไม่เกิน 5 MiB'
    if (error.status === 400 || error.status === 415) return 'กรุณาตรวจข้อมูลหรือไฟล์ PDF ผู้รับมอบหมายต้องเป็นที่ปรึกษาหรือกรรมการสอบของโครงงานนี้'
  }
  return 'ดำเนินการไม่สำเร็จ กรุณาโหลดข้อมูลล่าสุด'
}

// รหัสกรณีเดิมใช้ส่งซ้ำได้อย่างปลอดภัยเมื่อไม่ทราบผล แต่ 409 แปลว่ารหัสนั้นถูกบันทึกด้วยข้อมูลอื่นแล้ว ต้องออกรหัสใหม่
export function draftCaseIdAfter(draft: string, failure: unknown) {
  return failure instanceof SpecialCaseError && failure.status === 409 ? null : draft
}

function pathId(value: string) {
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value)) throw new TypeError('Invalid special case identifier')
  return value
}

function cursor(after: string | null) {
  return after ? '?after=' + encodeURIComponent(after) : ''
}

async function read<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal, credentials: 'same-origin', cache: 'no-store', redirect: 'error' })
  if (response.status !== 200) throw new SpecialCaseError(response.status)
  return response.json()
}

async function write(url: string, method: 'POST' | 'PUT', body: string | FormData, statuses: readonly number[], signal: AbortSignal) {
  const token = await getSessionCsrfToken(signal)
  if (token === null) throw new SpecialCaseError(401)
  const headers: Record<string, string> = { 'X-CSRF-Token': token }
  if (typeof body === 'string') headers['Content-Type'] = 'application/json'
  const response = await fetch(url, { method, body, headers, signal, credentials: 'same-origin', cache: 'no-store', redirect: 'error' })
  if (!statuses.includes(response.status)) {
    // เฉพาะข้อผิดพลาดวันของคำร้อง I ใช้ข้อความ Backend เพื่อบอกช่องที่ต้องแก้
    const failure = await response.json().catch(() => null) as { code?: unknown; message?: unknown } | null
    throw new SpecialCaseError(response.status, failure?.code === 'SPECIAL_CASE_PERIOD_INVALID' && typeof failure.message === 'string'
      ? failure.message : '')
  }
}

function normalizePdf(form: FormData) {
  const file = form.get('pdf')
  const error = getReportPdfInputError(file instanceof File ? file : null)
  if (!(file instanceof File) || error) throw new SpecialCaseError(400, error ?? 'กรุณาเลือกไฟล์ PDF')
  if (file.type !== 'application/pdf') form.set('pdf', new File([file], file.name, { type: 'application/pdf' }))
}

export function listSpecialCaseProjects(after: string | null, signal: AbortSignal) {
  return read<Page<{ projects: SpecialCaseProject[] }>>(root + '/projects' + cursor(after), signal)
}

function readIncompletePeriod(value: unknown) {
  if (value === undefined || value === null) return null
  const { startDate, dueDate } = value as { startDate?: unknown; dueDate?: unknown }
  if (!isDay(startDate) || !isDay(dueDate) || dueDate < startDate) throw new TypeError('Invalid incomplete period')
  return { startDate, dueDate }
}

export async function listSpecialCases(projectId: string, after: string | null, signal: AbortSignal) {
  const page = await read<Page<{ cases: SpecialCase[]; recorder: string | null }>>(root + '/projects/' + pathId(projectId) + cursor(after), signal)
  return {
    ...page,
    cases: page.cases.map((item) => item.decision === null ? item
      : { ...item, decision: { ...item.decision, incompletePeriod: readIncompletePeriod(item.decision.incompletePeriod) } }),
  }
}

export function assignSpecialCaseRecorder(projectId: string, username: string | null, signal: AbortSignal) {
  return write(root + '/projects/' + pathId(projectId) + '/recorder', 'PUT', JSON.stringify({ username }), [204], signal)
}

export function createSpecialCase(projectId: string, caseId: string, form: FormData, signal: AbortSignal) {
  normalizePdf(form)
  form.set('caseId', pathId(caseId))
  return write(root + '/projects/' + pathId(projectId), 'POST', form, [201, 200], signal)
}

export function recordSpecialCaseDecision(caseId: string, form: FormData, signal: AbortSignal) {
  normalizePdf(form)
  return write(root + '/' + pathId(caseId) + '/decision', 'POST', form, [204], signal)
}

export function specialCasePdfUrl(caseId: string, kind: 'case' | 'decision') {
  return root + '/' + pathId(caseId) + '/pdf/' + kind
}
