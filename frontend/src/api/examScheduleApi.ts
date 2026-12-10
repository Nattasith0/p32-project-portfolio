import { readExamResult, type ExamResult } from './examResultApi'
import { getSessionCsrfToken } from './authApi'
import { getReportPdfInputError, isPdfSize, readPdfResponse } from './reportFile'

export type ExamScheduleArea = 'student' | 'course-manager' | 'examiner'
export type CommitteeRole = 'chair' | 'member' | 'advisor'
export type CommitteeMember = { role: CommitteeRole; name: string; username?: string | null; affiliation?: 'internal_program' | null }
export type ExamSchedule = {
  revision: number
  examDate: string
  startTime: string
  room: string
  committee: CommitteeMember[]
}

const requestOptions = { credentials: 'same-origin', cache: 'no-store', redirect: 'error' } as const
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i
export const committeeLabels: Record<CommitteeRole, string> = {
  chair: 'ประธานกรรมการ', member: 'กรรมการ', advisor: 'ที่ปรึกษาโครงงาน',
}

export class ExamScheduleError extends Error {
  constructor(readonly status: number, readonly code = '') { super('Exam schedule request failed') }
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function target(id: string) {
  if (id.length !== 36 || !uuid.test(id)) throw new TypeError('Invalid exam schedule target')
  return id.toLowerCase()
}

function isRevision(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 2147483647
}

function revisionTarget(revision: number) {
  if (!isRevision(revision)) throw new TypeError('Invalid exam schedule revision')
  return revision
}

export function readExamSchedule(value: unknown): ExamSchedule {
  if (!record(value) || typeof value.revision !== 'number' || !Number.isSafeInteger(value.revision) || value.revision < 1 ||
      typeof value.examDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.examDate) || !Number.isFinite(Date.parse(value.examDate)) ||
      typeof value.startTime !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value.startTime) ||
      typeof value.room !== 'string' || !Array.isArray(value.committee) || value.committee.length < 3 || value.committee.length > 10) {
    throw new TypeError('Invalid exam schedule')
  }
  const committee = value.committee.map((item: unknown): CommitteeMember => {
    if (!record(item) || (item.role !== 'chair' && item.role !== 'member' && item.role !== 'advisor') ||
        typeof item.name !== 'string' || (item.username != null && typeof item.username !== 'string') ||
        (item.affiliation != null && item.affiliation !== 'internal_program')) {
      throw new TypeError('Invalid exam committee')
    }
    return { role: item.role, name: item.name, username: item.username, affiliation: item.affiliation ?? null }
  })
  return { revision: value.revision, examDate: value.examDate, startTime: value.startTime, room: value.room, committee }
}

export function appointmentUrl(area: ExamScheduleArea, requestId: string, revision: number) {
  return `/api/v1/${area}/exam-schedules/${target(requestId)}/appointment/${revisionTarget(revision)}`
}

export type AppointmentRevision = { revision: number; recordedAt: string; pdfBytes: number }
// currentRevision บอกฉบับที่ใช้เป็นกำหนดสอบปัจจุบัน ฉบับที่เลขน้อยกว่าคือฉบับที่ถูกแทนที่แล้ว
export type AppointmentHistory = { currentRevision: number | null; revisions: AppointmentRevision[]; nextBefore: number | null }

const HISTORY_PAGE_SIZE = 20

function readAppointmentHistory(value: unknown, before: number | null): AppointmentHistory {
  const invalid = () => new TypeError('Invalid appointment history')
  if (!record(value) || !Array.isArray(value.revisions) || value.revisions.length > HISTORY_PAGE_SIZE) throw invalid()
  const { currentRevision, nextBefore } = value
  if ((currentRevision !== null && !isRevision(currentRevision)) || (nextBefore !== null && !isRevision(nextBefore))) {
    throw invalid()
  }
  // เลขฉบับต้องเรียงจากใหม่ไปเก่า ไม่ซ้ำ ไม่เกินฉบับปัจจุบัน และอยู่ก่อน cursor ที่ขอ
  let ceiling = before === null ? currentRevision ?? 0 : Math.min(before - 1, currentRevision ?? 0)
  const revisions = value.revisions.map((item: unknown): AppointmentRevision => {
    if (!record(item) || !isRevision(item.revision) || item.revision > ceiling ||
        typeof item.recordedAt !== 'string' || !Number.isFinite(Date.parse(item.recordedAt)) || !isPdfSize(item.pdfBytes)) {
      throw invalid()
    }
    ceiling = item.revision - 1
    return { revision: item.revision, recordedAt: item.recordedAt, pdfBytes: item.pdfBytes }
  })
  if (before === null && currentRevision !== null && revisions[0]?.revision !== currentRevision) throw invalid()
  if (nextBefore !== null && (revisions.length !== HISTORY_PAGE_SIZE || nextBefore !== revisions.at(-1)?.revision)) throw invalid()
  return { currentRevision, revisions, nextBefore }
}

// ประวัติหลักฐานแต่งตั้งเปิดเฉพาะนักศึกษาสมาชิก จึงเรียกเส้นทาง student เท่านั้น
export async function listAppointmentHistory(requestId: string, before: number | null, signal: AbortSignal) {
  const query = before === null ? '' : '?before=' + revisionTarget(before)
  const response = await fetch(`/api/v1/student/exam-schedules/${target(requestId)}/appointment${query}`, { ...requestOptions, signal })
  if (response.status !== 200) throw new ExamScheduleError(response.status)
  const data: unknown = await response.json()
  signal.throwIfAborted()
  return readAppointmentHistory(data, before)
}

export async function downloadAppointmentPdf(requestId: string, revision: number, signal: AbortSignal) {
  const response = await fetch(appointmentUrl('student', requestId, revision), { ...requestOptions, signal })
  if (response.status !== 200) throw new ExamScheduleError(response.status)
  const blob = await readPdfResponse(response, signal)
  return { blob, filename: `exam-appointment-${target(requestId)}-v${revision}.pdf` }
}

export function scheduleErrorMessage(error: unknown) {
  if (error instanceof ExamScheduleError) {
    if (error.status === 401) return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
    if (error.status === 403 || error.status === 404) return 'ไม่พบกำหนดสอบที่คุณมีสิทธิ์เข้าถึง'
    if (error.status === 409) return 'สถานะหรือกำหนดสอบเปลี่ยนแล้ว กรุณาโหลดข้อมูลล่าสุด'
    if (error.status === 413) return 'ไฟล์หลักฐานต้องมีขนาดไม่เกิน 5 MiB'
    if (error.code === 'INVALID_EXAM_COMMITTEE') return 'ต้องมีประธาน 1 คน กรรมการในหลักสูตรอย่างน้อย 2 คน และที่ปรึกษา พร้อมตรวจสังกัด รายชื่อซ้ำ และบัญชี'
    if (error.status === 400) return 'กรุณาตรวจวัน เวลา ห้องสอบ และหลักฐาน'
  }
  return 'เชื่อมต่อไม่สำเร็จ กรุณาโหลดข้อมูลล่าสุด'
}

export async function saveExamSchedule(
  requestId: string, form: FormData, revision: number, committee: CommitteeMember[], signal: AbortSignal,
) {
  // Read old schedules permissively, but require an explicit internal affiliation on every new revision.
  if (committee.length < 4 || committee.length > 10 ||
      committee.some((person) => person.affiliation !== 'internal_program') ||
      committee.filter(({ role }) => role === 'chair').length !== 1 ||
      committee.filter(({ role }) => role === 'advisor').length < 1 ||
      committee.filter(({ role }) => role === 'member').length < 2) {
    throw new ExamScheduleError(400, 'INVALID_EXAM_COMMITTEE')
  }
  const file = form.get('appointment')
  if (!(file instanceof File) || getReportPdfInputError(file)) throw new ExamScheduleError(400)
  form.set('appointment', file.type === 'application/pdf' ? file : new File([file], file.name, { type: 'application/pdf' }))
  form.set('revision', String(revision))
  form.set('committee', JSON.stringify(committee))
  const token = await getSessionCsrfToken(signal)
  if (token === null) throw new ExamScheduleError(401)
  const response = await fetch(`/api/v1/course-manager/exam-schedules/${target(requestId)}`, {
    ...requestOptions, method: 'POST', headers: { 'X-CSRF-Token': token }, body: form, signal,
  })
  if (response.status !== 204) {
    const data: unknown = await response.json().catch(() => null)
    throw new ExamScheduleError(response.status, record(data) && typeof data.code === 'string' ? data.code : '')
  }
}

export type AssignedExam = {
  requestId: string; title: string; groupLabel: string; courseCode: string; academicYear: number; termCode: string; schedule: ExamSchedule
  examResult: ExamResult | null; canRecordResult: boolean
}

export async function listAssignedExams(after: string | null, signal: AbortSignal) {
  const response = await fetch('/api/v1/examiner/exam-schedules' + (after ? '?after=' + target(after) : ''), { ...requestOptions, signal })
  if (response.status !== 200) throw new ExamScheduleError(response.status)
  const data: unknown = await response.json()
  if (!record(data) || !Array.isArray(data.exams) || data.exams.length > 20 ||
      (data.nextCursor !== null && (typeof data.nextCursor !== 'string' || !uuid.test(data.nextCursor)))) {
    throw new TypeError('Invalid assigned exam list')
  }
  const exams = data.exams.map((item: unknown): AssignedExam => {
    if (!record(item) || typeof item.requestId !== 'string' || !uuid.test(item.requestId) ||
        typeof item.title !== 'string' || typeof item.groupLabel !== 'string' || typeof item.courseCode !== 'string' ||
        typeof item.academicYear !== 'number' || typeof item.termCode !== 'string') throw new TypeError('Invalid assigned exam')
    const schedule = readExamSchedule(item.schedule)
    const examResult = readExamResult(item.examResult)
    if (examResult && examResult.scheduleRevision !== schedule.revision) throw new TypeError('Invalid exam result schedule')
    return { requestId: item.requestId, title: item.title, groupLabel: item.groupLabel, courseCode: item.courseCode,
      academicYear: item.academicYear, termCode: item.termCode, schedule, examResult, canRecordResult: item.canRecordResult === true }
  })
  if (data.nextCursor !== null && (exams.length !== 20 || data.nextCursor !== exams.at(-1)?.requestId)) {
    throw new TypeError('Invalid assigned exam cursor')
  }
  return { exams, nextCursor: data.nextCursor }
}
