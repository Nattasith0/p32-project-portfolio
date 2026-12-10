import { getSessionCsrfToken } from './authApi'
import { getReportPdfInputError } from './reportFile'

export const examResultLabels = {
  passed: 'ผ่านโดยไม่ต้องแก้ไข',
  passed_with_revisions: 'ผ่านแบบต้องแก้ไข',
  failed: 'ไม่ผ่าน',
} as const

export type ExamOutcome = keyof typeof examResultLabels
export type ExamResult = { outcome: ExamOutcome; note: string | null; recordedAt: string; scheduleRevision: number }
export type ExamResultArea = 'course-manager' | 'examiner'

export function readExamResult(value: unknown): ExamResult | null {
  if (value == null) return null
  if (typeof value !== 'object' || !('outcome' in value) || typeof value.outcome !== 'string' ||
      !Object.hasOwn(examResultLabels, value.outcome) || !('note' in value) ||
      (value.note !== null && typeof value.note !== 'string') ||
      !('recordedAt' in value) || typeof value.recordedAt !== 'string' || !Number.isFinite(Date.parse(value.recordedAt)) ||
      !('scheduleRevision' in value) || typeof value.scheduleRevision !== 'number' ||
      !Number.isSafeInteger(value.scheduleRevision) || value.scheduleRevision < 1) {
    throw new TypeError('Invalid exam result')
  }
  return { outcome: value.outcome as ExamOutcome, note: value.note, recordedAt: value.recordedAt, scheduleRevision: value.scheduleRevision }
}

export class ExamResultError extends Error {
  constructor(readonly status: number, message = '') { super(message) }
}

export function examResultErrorMessage(error: unknown) {
  if (error instanceof ExamResultError) {
    if (error.message) return error.message
    if (error.status === 401) return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
    if (error.status === 403 || error.status === 404) return 'คุณไม่มีสิทธิ์ดำเนินการกับรายการนี้'
    if (error.status === 409) return 'กำหนดสอบหรือผลสอบเปลี่ยนแล้ว กรุณาโหลดข้อมูลล่าสุด'
    if (error.status === 413) return 'ไฟล์ PDF ต้องมีขนาดไม่เกิน 5 MiB'
    if (error.status === 400) return 'กรุณาตรวจข้อมูลผลสอบ เอกสารประเมิน หรือบัญชีที่มอบหมาย'
  }
  return 'บันทึกไม่สำเร็จ กรุณาโหลดข้อมูลล่าสุดก่อนลองอีกครั้ง'
}

function path(area: ExamResultArea, requestId: string) {
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(requestId)) throw new TypeError('Invalid exam request ID')
  return `/api/v1/${area}/exam-schedules/${requestId.toLowerCase()}`
}

export function examAssessmentUrl(area: ExamResultArea, requestId: string, revision: number) {
  return `${path(area, requestId)}/assessment/${revision}`
}

async function write(url: string, method: 'POST' | 'PUT', body: string | FormData, signal: AbortSignal) {
  const token = await getSessionCsrfToken(signal)
  if (token === null) throw new ExamResultError(401)
  const headers: Record<string, string> = { 'X-CSRF-Token': token }
  if (typeof body === 'string') headers['Content-Type'] = 'application/json'
  const response = await fetch(url, { method, body, headers, signal, credentials: 'same-origin', cache: 'no-store', redirect: 'error' })
  if (response.status !== 204) throw new ExamResultError(response.status)
}

export function setExamResultRecorder(requestId: string, revision: number, username: string | null, signal: AbortSignal) {
  return write(path('course-manager', requestId) + '/result-recorder', 'PUT', JSON.stringify({ revision, username }), signal)
}

export function recordExamResult(area: ExamResultArea, requestId: string, revision: number, form: FormData, signal: AbortSignal) {
  const file = form.get('assessment')
  const error = getReportPdfInputError(file instanceof File ? file : null)
  if (!(file instanceof File) || error) throw new ExamResultError(400, error ?? 'กรุณาเลือกไฟล์ PDF')
  const outcome = form.get('outcome')
  const note = String(form.get('note') ?? '').trim()
  if (typeof outcome !== 'string' || !Object.hasOwn(examResultLabels, outcome)) throw new ExamResultError(400, 'กรุณาเลือกผลสอบ')
  if (outcome !== 'passed' && !note) throw new ExamResultError(400, 'กรุณาระบุสิ่งที่ต้องแก้ไขหรือเหตุผลที่ไม่ผ่าน')
  form.set('note', note)
  form.set('assessment', file.type === 'application/pdf' ? file : new File([file], file.name, { type: 'application/pdf' }))
  form.set('revision', String(revision))
  return write(path(area, requestId) + '/result', 'POST', form, signal)
}
