import { getSessionCsrfToken } from './authApi'
import { getReportPdfInputError, isPdfSize, readPdfResponse } from './reportFile'

const STATUS = ['submitted', 'approved', 'changes_requested', 'withdrawal_recommended'] as const
export type ContinuationStatus = typeof STATUS[number]
export type Decision = Exclude<ContinuationStatus, 'submitted'>
export type Area = 'student' | 'advisor' | 'course-manager'
export type AssessmentArea = Exclude<Area, 'student'>
export type AssessmentFileKind = 'assessment' | 'exception'
export type ExceptionOutcome = 'granted' | 'declined'

// PLAN-14: ผลประเมินของที่ปรึกษา ผลเข้าเกณฑ์ปกติคำนวณที่ฐานข้อมูล ไม่ใช่ผลอนุมัติคำขอ
export type Assessment = {
  sequence: number
  progressPercent: number
  chapter1Complete: boolean
  chapter2Complete: boolean
  chapter3Complete: boolean
  meetsNormalCriteria: boolean
  criteriaRevision: string
  assessedByName: string
  assessedAt: string
  evidenceBytes: number
  exception: {
    outcome: ExceptionOutcome
    reason: string
    decidedByName: string
    decidedAt: string
    evidenceBytes: number
  } | null
}

export type ContinuationRequest = {
  requestId: string
  projectId: string
  groupLabel: string
  courseCode: string
  termCode: string
  academicYear: number
  versionNumber: number
  title: string
  submittedAt: string
  status: ContinuationStatus
  note: string | null
  recordedAt: string | null
  // null เมื่อ API รุ่นก่อน migration ไม่ส่งข้อมูลผู้ส่งและไฟล์ ไม่ได้แปลว่าไม่มีไฟล์
  submittedByName: string | null
  files: {
    formPdfBytes: number
    hasEvidencePdf: boolean
    evidencePdfBytes: number | null
  } | null
  // null เมื่อพื้นที่นี้ไม่ได้รับผลประเมิน (นักศึกษา หรือ API รุ่นก่อน)
  assessments: Assessment[] | null
  // true เมื่อเป็นคำขอฉบับล่าสุดของโครงงาน ส่งเฉพาะคิวที่ปรึกษา
  isLatest: boolean | null
}

export type ContinuationFileKind = 'form' | 'evidence'

const FILE_FIELDS = ['submittedByName', 'formPdfBytes', 'hasEvidencePdf', 'evidencePdfBytes'] as const

export class ContinuationError extends Error {
  constructor(readonly status: number, readonly code: string | null = null) {
    super('Continuation request failed')
  }
}

const options = { credentials: 'same-origin', cache: 'no-store', redirect: 'error' } as const

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && value.length === 36 && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value)
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isDateTime(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
}

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''
const isSequence = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 1

function readException(value: unknown): Assessment['exception'] {
  if (value === null) return null
  if (!isObject(value) || (value.outcome !== 'granted' && value.outcome !== 'declined') || !isText(value.reason) ||
      !isText(value.decidedByName) || !isDateTime(value.decidedAt) || !isPdfSize(value.evidenceBytes)) {
    throw new TypeError('Invalid continuation exception')
  }
  return {
    outcome: value.outcome, reason: value.reason, decidedByName: value.decidedByName,
    decidedAt: value.decidedAt, evidenceBytes: value.evidenceBytes,
  }
}

// ฐานข้อมูลส่งผลล่าสุดก่อน ข้อยกเว้นมีได้เฉพาะผลที่ไม่เข้าเกณฑ์ปกติ
function readAssessments(value: unknown): Assessment[] {
  if (!Array.isArray(value)) throw new TypeError('Invalid continuation assessments')
  return value.map((item: unknown, index) => {
    if (!isObject(item) || !isSequence(item.sequence) ||
        (index > 0 && item.sequence >= (value[index - 1] as { sequence: number }).sequence) ||
        typeof item.progressPercent !== 'number' || !(item.progressPercent >= 0 && item.progressPercent <= 100) ||
        typeof item.chapter1Complete !== 'boolean' || typeof item.chapter2Complete !== 'boolean' ||
        typeof item.chapter3Complete !== 'boolean' || typeof item.meetsNormalCriteria !== 'boolean' ||
        !isText(item.criteriaRevision) || !isText(item.assessedByName) || !isDateTime(item.assessedAt) ||
        !isPdfSize(item.evidenceBytes) || (item.meetsNormalCriteria && item.exception !== null)) {
      throw new TypeError('Invalid continuation assessment')
    }
    return {
      sequence: item.sequence, progressPercent: item.progressPercent,
      chapter1Complete: item.chapter1Complete, chapter2Complete: item.chapter2Complete, chapter3Complete: item.chapter3Complete,
      meetsNormalCriteria: item.meetsNormalCriteria, criteriaRevision: item.criteriaRevision,
      assessedByName: item.assessedByName, assessedAt: item.assessedAt, evidenceBytes: item.evidenceBytes,
      exception: readException(item.exception),
    }
  })
}

function readRequest(value: unknown, area: Area): ContinuationRequest {
  if (!isObject(value) || !isUuid(value.requestId) || !isUuid(value.projectId) ||
      typeof value.title !== 'string' || typeof value.groupLabel !== 'string' ||
      typeof value.courseCode !== 'string' || typeof value.termCode !== 'string' ||
      typeof value.academicYear !== 'number' || !Number.isSafeInteger(value.academicYear) ||
      typeof value.versionNumber !== 'number' || !Number.isSafeInteger(value.versionNumber) || value.versionNumber < 1 ||
      !isDateTime(value.submittedAt) || !STATUS.includes(value.status as ContinuationStatus) ||
      (value.status === 'submitted' ? value.note !== null || value.recordedAt !== null :
        typeof value.note !== 'string' || !isDateTime(value.recordedAt))) {
    throw new TypeError('Invalid continuation request')
  }
  const base = {
    requestId: value.requestId, projectId: value.projectId, groupLabel: value.groupLabel,
    courseCode: value.courseCode, termCode: value.termCode, academicYear: value.academicYear,
    versionNumber: value.versionNumber, title: value.title, submittedAt: value.submittedAt,
    status: value.status as ContinuationStatus, note: value.note as string | null, recordedAt: value.recordedAt as string | null,
    assessments: area === 'advisor' || (area === 'course-manager' && value.assessments !== undefined)
      ? readAssessments(value.assessments) : null,
    isLatest: null as boolean | null,
  }
  if (area === 'advisor') {
    // ที่ปรึกษาเปิดได้เฉพาะแบบคำขอ ไม่ได้รับข้อมูลหลักฐานผลพิจารณาของผู้ดูแล
    if (!isText(value.submittedByName) || !isPdfSize(value.formPdfBytes) || typeof value.isLatest !== 'boolean') {
      throw new TypeError('Invalid continuation file metadata')
    }
    return {
      ...base, isLatest: value.isLatest, submittedByName: value.submittedByName,
      files: { formPdfBytes: value.formPdfBytes, hasEvidencePdf: false, evidencePdfBytes: null },
    }
  }
  if (FILE_FIELDS.every((field) => !(field in value))) return { ...base, submittedByName: null, files: null }

  // ผลพิจารณาทุกครั้งต้องมี PDF หลักฐาน จึงมีหลักฐานเมื่อสถานะไม่ใช่รอผลเท่านั้น
  const hasEvidence = value.status !== 'submitted'
  if (typeof value.submittedByName !== 'string' || value.submittedByName.trim() === '' ||
      !isPdfSize(value.formPdfBytes) || value.hasEvidencePdf !== hasEvidence ||
      (hasEvidence ? !isPdfSize(value.evidencePdfBytes) : value.evidencePdfBytes !== null)) {
    throw new TypeError('Invalid continuation file metadata')
  }
  return {
    ...base,
    submittedByName: value.submittedByName,
    files: { formPdfBytes: value.formPdfBytes, hasEvidencePdf: hasEvidence, evidencePdfBytes: value.evidencePdfBytes as number | null },
  }
}

function target(id: string) {
  if (!isUuid(id)) throw new TypeError('Invalid continuation target')
  return id.toLowerCase()
}

const root = (area: Area) => `/api/v1/${area}/continuation`
const studentProject = (projectId: string) => `${root('student')}/projects/${target(projectId)}`

export async function listContinuation(area: Area, projectId: string | null, after: string | null, signal: AbortSignal) {
  const base = projectId === null ? root(area) : studentProject(projectId)
  const response = await fetch(base + (after === null ? '' : `?after=${target(after)}`), { ...options, signal })
  if (response.status !== 200) throw new ContinuationError(response.status)
  const page: unknown = await response.json()
  if (!isObject(page) || !Array.isArray(page.requests) || page.requests.length > 20 ||
      (page.nextCursor !== null && !isUuid(page.nextCursor))) throw new TypeError('Invalid continuation page')
  const requests = page.requests.map((item: unknown) => readRequest(item, area))
  if ((projectId !== null && requests.some((item) => item.projectId !== projectId)) ||
      new Set(requests.map((item) => item.requestId)).size !== requests.length ||
      (page.nextCursor !== null && (requests.length !== 20 || page.nextCursor !== requests.at(-1)?.requestId))) {
    throw new TypeError('Invalid continuation targets')
  }
  return { requests, nextCursor: page.nextCursor }
}

export function continuationPdfUrl(area: Area, requestId: string, file: ContinuationFileKind) {
  if (file !== 'form' && (file !== 'evidence' || area === 'advisor')) throw new TypeError('Invalid continuation file')
  return `${root(area)}/${target(requestId)}/${file}`
}

// ดาวน์โหลดผ่าน fetch เพื่อแสดงข้อความเมื่อ session หรือสิทธิ์เปลี่ยน แทนการเปิดหน้า JSON ของ API
export async function downloadContinuationPdf(
  area: Area, item: Pick<ContinuationRequest, 'requestId' | 'projectId' | 'versionNumber'>, file: ContinuationFileKind,
  signal?: AbortSignal,
) {
  const path = continuationPdfUrl(area, item.requestId, file)
  if (!isUuid(item.projectId) || !Number.isSafeInteger(item.versionNumber) || item.versionNumber < 1) {
    throw new TypeError('Invalid continuation file target')
  }
  return download(path, `continuation-${item.projectId.toLowerCase()}-v${item.versionNumber}-${file}.pdf`, signal)
}

async function download(path: string, filename: string, signal?: AbortSignal) {
  const response = await fetch(path, { ...options, signal, headers: { Accept: 'application/pdf' } })
  if (response.status !== 200) throw new ContinuationError(response.status)
  return { blob: await readPdfResponse(response, signal), filename }
}

export function assessmentFileUrl(area: AssessmentArea, requestId: string, sequence: number, kind: AssessmentFileKind) {
  if ((area !== 'advisor' && area !== 'course-manager') || !isSequence(sequence) ||
      (kind !== 'assessment' && kind !== 'exception')) throw new TypeError('Invalid continuation file')
  return `${root(area)}/${target(requestId)}/assessments/${sequence}/${kind}`
}

export async function downloadAssessmentFile(
  area: AssessmentArea, item: Pick<ContinuationRequest, 'requestId' | 'projectId' | 'versionNumber'>,
  sequence: number, kind: AssessmentFileKind, signal?: AbortSignal,
) {
  const path = assessmentFileUrl(area, item.requestId, sequence, kind)
  if (!isUuid(item.projectId) || !isSequence(item.versionNumber)) throw new TypeError('Invalid continuation file target')
  return download(path, `continuation-${item.projectId.toLowerCase()}-v${item.versionNumber}-${kind}-${sequence}.pdf`, signal)
}

async function upload(path: string, file: File, fields: Record<string, string>, expectedStatus: number, signal: AbortSignal) {
  const invalid = getReportPdfInputError(file)
  if (invalid) throw new TypeError(invalid)
  const body = new FormData()
  for (const [key, value] of Object.entries(fields)) body.set(key, value)
  body.set('pdf', file)
  const token = await getSessionCsrfToken(signal)
  if (token === null) throw new ContinuationError(401)
  const response = await fetch(path, {
    ...options, method: 'POST', headers: { 'X-CSRF-Token': token }, body, signal,
  })
  if (response.status !== expectedStatus) {
    const failure: unknown = await response.json().catch(() => null)
    throw new ContinuationError(response.status, isObject(failure) && typeof failure.code === 'string' ? failure.code : null)
  }
}

export function submitContinuation(projectId: string, previous: string | null, title: string, file: File, signal: AbortSignal) {
  const fields: Record<string, string> = { title }
  if (previous !== null) fields.previousRequestId = target(previous)
  return upload(studentProject(projectId), file, fields, 201, signal)
}

export function recordContinuation(requestId: string, outcome: Decision, note: string, file: File, signal: AbortSignal) {
  return upload(`${root('course-manager')}/${target(requestId)}/decision`, file, { outcome, note }, 204, signal)
}

// รับ 0–100 ทศนิยมไม่เกิน 2 ตำแหน่ง ตรงกับที่ Backend และฐานข้อมูลตรวจ
export function isProgressPercent(value: string) {
  return /^\d{1,3}(\.\d{1,2})?$/.test(value) && Number(value) <= 100
}

export function recordAssessment(
  requestId: string, previous: number, result: { progressPercent: string; chapters: [boolean, boolean, boolean] | boolean[] },
  file: File, signal: AbortSignal,
) {
  if (!Number.isSafeInteger(previous) || previous < 0 || !isProgressPercent(result.progressPercent) || result.chapters.length !== 3) {
    throw new TypeError('Invalid continuation assessment')
  }
  const [chapter1, chapter2, chapter3] = result.chapters.map(String)
  return upload(`${root('advisor')}/${target(requestId)}/assessments`, file, {
    previous: String(previous), progressPercent: result.progressPercent,
    chapter1Complete: chapter1, chapter2Complete: chapter2, chapter3Complete: chapter3,
  }, 204, signal)
}

export function recordContinuationException(
  requestId: string, sequence: number, outcome: ExceptionOutcome, reason: string, file: File, signal: AbortSignal,
) {
  if (!isSequence(sequence)) throw new TypeError('Invalid continuation assessment')
  return upload(`${root('advisor')}/${target(requestId)}/assessments/${sequence}/exception`, file, { outcome, reason }, 204, signal)
}
