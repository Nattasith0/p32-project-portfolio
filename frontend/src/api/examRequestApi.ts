import { readExamResult, type ExamResult } from './examResultApi'
import { getSessionCsrfToken } from './authApi'
import { readExamSchedule, type ExamSchedule } from './examScheduleApi'
import { getReportPdfInputError, isPdfSize, readPdfResponse } from './reportFile'

export const examFiles = [
  { kind: 'form', label: 'แบบขอสอบ ENG.P.03' },
  { kind: 'manuscript', label: 'ร่างปริญญานิพนธ์' },
  { kind: 'supporting', label: 'เอกสารประกอบ' },
] as const

type ExamFileKind = typeof examFiles[number]['kind']
export type ExamDownloadKind = ExamFileKind | 'certification' | 'evidence'
export type ExamArea = 'student' | 'advisor' | 'course-manager'
export type ReviewStage = 'document-review' | 'eligibility'
export type AdvisorView = 'pending' | 'all'

const advisorOutcomes = ['certified', 'changes_requested'] as const
const documentOutcomes = ['documents_complete', 'changes_requested'] as const
const eligibilityOutcomes = ['eligible', 'ineligible'] as const
const similarityOutcomes = ['acceptable', 'revision_required'] as const
type AdvisorOutcome = typeof advisorOutcomes[number]
type DocumentOutcome = typeof documentOutcomes[number]
type EligibilityOutcome = typeof eligibilityOutcomes[number]
export type SimilarityOutcome = typeof similarityOutcomes[number]
export type ExamStatus = 'submitted' | 'advisor_certified' | DocumentOutcome | EligibilityOutcome

type Review<Outcome> = { outcome: Outcome; note: string; recordedAt: string }

export type SimilarityCheck = {
  sequence: number
  similarityPercent: number
  outcome: SimilarityOutcome
  considerer: string
  note: string
  recordedAt: string
  recordedByName: string
  reportBytes: number
}

export type ExamRequest = {
  requestId: string
  projectId: string
  groupLabel: string
  courseCode: string
  academicYear: number
  termCode: string
  versionNumber: number
  title: string
  submittedAt: string
  status: ExamStatus
  // null คือยังไม่มีผลของที่ปรึกษา รวมคำขอที่พิจารณาไว้ก่อนมีขั้นรับรอง
  advisorReview: (Review<AdvisorOutcome> & { reviewerName: string }) | null
  // ผลตรวจความซ้ำจากภายนอกส่งให้เฉพาะผู้ดูแลรายวิชา บทบาทอื่นเป็น null
  similarity: { checks: SimilarityCheck[]; latestCheckedVersion: number | null } | null
  schedule: ExamSchedule | null
  examResult: ExamResult | null
  resultRecorder: string | null
  documentReview: Review<DocumentOutcome> | null
  eligibility: (Review<EligibilityOutcome> & { authority: string }) | null
  // null เมื่อ API รุ่นก่อน migration ไม่ส่งข้อมูล ไม่ได้แปลว่าไม่มีไฟล์
  submittedByName: string | null
  fileBytes: Record<ExamFileKind, number> & { certification: number | null; evidence: number | null } | null
}

export class ExamRequestError extends Error {
  constructor(readonly status: number, readonly code?: string) {
    super('Exam request failed')
  }
}

export class ExamRequestInputError extends Error {}

const options = { credentials: 'same-origin', cache: 'no-store', redirect: 'error' } as const

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && value.length === 36 && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value)
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const isTime = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value))
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0

function isReview<Outcome extends string>(value: unknown, outcomes: readonly Outcome[]): value is Review<Outcome> {
  return isObject(value) && outcomes.some((outcome) => outcome === value.outcome) &&
    typeof value.note === 'string' && isTime(value.recordedAt)
}

function readAdvisorReview(value: unknown): ExamRequest['advisorReview'] {
  if (value === null || value === undefined) return null
  if (!isReview(value, advisorOutcomes) || !('reviewerName' in value) || !isText(value.reviewerName) ||
      (value.outcome === 'changes_requested' && !value.note.trim())) {
    throw new TypeError('Invalid advisor review')
  }
  return value as ExamRequest['advisorReview']
}

function isSimilarityCheck(value: unknown, index: number): value is SimilarityCheck {
  return isObject(value) && value.sequence === index + 1 && typeof value.similarityPercent === 'number' &&
    value.similarityPercent >= 0 && value.similarityPercent <= 100 &&
    similarityOutcomes.some((outcome) => outcome === value.outcome) && isText(value.considerer) && isText(value.note) &&
    isTime(value.recordedAt) && isText(value.recordedByName) && isPdfSize(value.reportBytes)
}

function readSimilarity(value: Record<string, unknown>, version: number): ExamRequest['similarity'] {
  if (!('similarityChecks' in value) && !('latestCheckedVersion' in value)) return null
  const { similarityChecks: checks, latestCheckedVersion: latest } = value
  if (!Array.isArray(checks) || !checks.every(isSimilarityCheck) || (latest !== null && !isCount(latest)) ||
      (checks.length > 0 && (latest === null || latest < version))) {
    throw new TypeError('Invalid similarity checks')
  }
  return { checks, latestCheckedVersion: latest }
}

function readRequest(value: unknown, area: ExamArea): ExamRequest {
  if (!isObject(value) || !isUuid(value.requestId) || !isUuid(value.projectId) ||
      typeof value.title !== 'string' || typeof value.groupLabel !== 'string' ||
      typeof value.courseCode !== 'string' || typeof value.termCode !== 'string' ||
      typeof value.academicYear !== 'number' || !Number.isSafeInteger(value.academicYear) ||
      typeof value.versionNumber !== 'number' || !Number.isSafeInteger(value.versionNumber) || value.versionNumber < 1 ||
      typeof value.submittedAt !== 'string' || !Number.isFinite(Date.parse(value.submittedAt))) {
    throw new TypeError('Invalid exam request')
  }
  const advisorReview = readAdvisorReview(value.advisorReview)
  const documentReview = value.documentReview ?? null
  const eligibility = value.eligibility ?? null
  if ((documentReview !== null && !isReview(documentReview, documentOutcomes)) ||
      (eligibility !== null && (area === 'advisor' || !isReview(eligibility, eligibilityOutcomes) ||
        !('authority' in eligibility) || typeof eligibility.authority !== 'string' || !eligibility.authority.trim() ||
        documentReview?.outcome !== 'documents_complete'))) {
    throw new TypeError('Invalid exam review status')
  }
  // สถานะตามลำดับเดียวกับ p32.exam_request_status ส่วนที่ปรึกษาเห็นสถานะผลสิทธิ์สอบโดยไม่ได้รับรายละเอียด
  const expected = eligibility?.outcome ?? (advisorReview?.outcome === 'changes_requested' ? 'changes_requested'
    : documentReview?.outcome ?? (advisorReview ? 'advisor_certified' : 'submitted'))
  const hiddenDecision = area === 'advisor' && documentReview?.outcome === 'documents_complete' &&
    eligibilityOutcomes.some((outcome) => outcome === value.status)
  if (value.status !== expected && !hiddenDecision) throw new TypeError('Invalid exam review status')
  const schedule = value.schedule == null ? null : readExamSchedule(value.schedule)
  if (schedule !== null && eligibility?.outcome !== 'eligible') throw new TypeError('Invalid schedule state')
  const examResult = readExamResult(value.examResult)
  const resultRecorder = value.resultRecorder ?? null
  if ((examResult && examResult.scheduleRevision !== schedule?.revision) ||
      (resultRecorder !== null && typeof resultRecorder !== 'string')) throw new TypeError('Invalid exam result state')
  const { submittedByName, fileBytes } = readFileDetails(value, advisorReview?.outcome === 'certified', eligibility !== null)
  const similarity = area === 'course-manager' ? readSimilarity(value, value.versionNumber) : null
  return {
    ...value, advisorReview, documentReview, eligibility, similarity, schedule, examResult, resultRecorder,
    submittedByName, fileBytes,
  } as ExamRequest
}

// เอกสารลงนามมีเฉพาะฉบับที่ที่ปรึกษารับรอง และหลักฐานมีเฉพาะฉบับที่บันทึกผลพิจารณาสิทธิ์สอบแล้ว
function readFileDetails(value: Record<string, unknown>, certified: boolean, hasEligibility: boolean) {
  if (!('submittedByName' in value) && !('fileBytes' in value)) return { submittedByName: null, fileBytes: null }
  const sizes = value.fileBytes
  if (typeof value.submittedByName !== 'string' || !value.submittedByName.trim() || !isObject(sizes) ||
      examFiles.some(({ kind }) => !isPdfSize(sizes[kind])) ||
      (certified ? !isPdfSize(sizes.certification) : (sizes.certification ?? null) !== null) ||
      (hasEligibility ? !isPdfSize(sizes.evidence) : sizes.evidence !== null) ||
      Object.keys(sizes).some((key) => key !== 'certification' && key !== 'evidence' && !examFiles.some(({ kind }) => kind === key))) {
    throw new TypeError('Invalid exam request file metadata')
  }
  return {
    submittedByName: value.submittedByName,
    fileBytes: {
      form: sizes.form as number, manuscript: sizes.manuscript as number, supporting: sizes.supporting as number,
      certification: (sizes.certification ?? null) as number | null, evidence: sizes.evidence as number | null,
    },
  }
}

function target(id: string) {
  if (!isUuid(id)) throw new TypeError('Invalid exam request target')
  return id.toLowerCase()
}

const root = (area: ExamArea) => `/api/v1/${area}/exam-requests`
const studentProject = (projectId: string) => `${root('student')}/projects/${target(projectId)}`

async function readPage(url: string, area: ExamArea, projectId: string | null, signal: AbortSignal) {
  const response = await fetch(url, { ...options, signal })
  if (response.status !== 200) throw new ExamRequestError(response.status)
  const page: unknown = await response.json()
  if (!isObject(page) || !Array.isArray(page.requests) || page.requests.length > 20 ||
      (page.nextCursor !== null && !isUuid(page.nextCursor))) throw new TypeError('Invalid exam request page')
  const requests = page.requests.map((item) => readRequest(item, area))
  if ((projectId !== null && requests.some((item) => item.projectId !== projectId)) ||
      new Set(requests.map((item) => item.requestId)).size !== requests.length ||
      (page.nextCursor !== null && (requests.length !== 20 || page.nextCursor !== requests.at(-1)?.requestId))) {
    throw new TypeError('Invalid exam request targets')
  }
  return { requests, nextCursor: page.nextCursor }
}

export async function listExamRequests(area: ExamArea, projectId: string | null, after: string | null, signal: AbortSignal) {
  const base = projectId === null ? root(area) : studentProject(projectId)
  return readPage(base + (after === null ? '' : `?after=${target(after)}`), area, projectId, signal)
}

// pending คือคิวรอพิจารณา all คือทุกฉบับของโครงงานที่ได้รับมอบหมายปัจจุบัน
export async function listAdvisorExamRequests(view: AdvisorView, after: string | null, signal: AbortSignal) {
  if (view !== 'pending' && view !== 'all') throw new TypeError('Invalid advisor view')
  const query = `?view=${view}` + (after === null ? '' : `&after=${target(after)}`)
  return readPage(root('advisor') + query, 'advisor', null, signal)
}

export function examPdfUrl(area: ExamArea, requestId: string, file: ExamDownloadKind) {
  const known = file === 'certification' || (file === 'evidence' && area !== 'advisor') ||
    examFiles.some(({ kind }) => kind === file)
  if (!known) throw new TypeError('Invalid exam request file')
  return `${root(area)}/${target(requestId)}/${file}`
}

// ดาวน์โหลดผ่าน fetch เพื่อแสดงข้อความเมื่อ session หรือสิทธิ์เปลี่ยน แทนการเปิดหน้า JSON ของ API
export async function downloadExamPdf(
  area: ExamArea, item: Pick<ExamRequest, 'requestId' | 'projectId' | 'versionNumber'>, file: ExamDownloadKind,
  signal?: AbortSignal,
) {
  return downloadVersionPdf(examPdfUrl(area, item.requestId, file), item, file, signal)
}

export async function downloadSimilarityPdf(
  item: Pick<ExamRequest, 'requestId' | 'projectId' | 'versionNumber'>, sequence: number, signal?: AbortSignal,
) {
  if (!isCount(sequence)) throw new TypeError('Invalid similarity check')
  const path = `${root('course-manager')}/${target(item.requestId)}/similarity-checks/${sequence}`
  return downloadVersionPdf(path, item, `similarity-${sequence}`, signal)
}

async function downloadVersionPdf(
  path: string, item: Pick<ExamRequest, 'projectId' | 'versionNumber'>, suffix: string, signal?: AbortSignal,
) {
  if (!isUuid(item.projectId) || !isCount(item.versionNumber)) throw new TypeError('Invalid exam request file target')
  const response = await fetch(path, { ...options, signal, headers: { Accept: 'application/pdf' } })
  if (response.status !== 200) throw new ExamRequestError(response.status)
  const blob = await readPdfResponse(response, signal)
  return { blob, filename: `exam-request-${item.projectId.toLowerCase()}-v${item.versionNumber}-${suffix}.pdf` }
}

export async function submitExamRequest(projectId: string, form: FormData, signal: AbortSignal, previousRequestId: string | null = null) {
  const title = form.get('title')
  if (typeof title !== 'string' || !title.trim() || [...title.trim()].length > 200) {
    throw new ExamRequestInputError('กรุณากรอกชื่อโครงงาน 1–200 ตัวอักษร')
  }

  const body = new FormData()
  body.set('title', title.trim())
  for (const { kind, label } of examFiles) body.set(kind, readPdfField(form, kind, label))

  const token = await getSessionCsrfToken(signal)
  if (token === null) throw new ExamRequestError(401)
  const base = studentProject(projectId)
  const url = previousRequestId === null ? base : `${base}/revisions/${target(previousRequestId)}`
  const response = await fetch(url, {
    ...options, method: 'POST', headers: { 'X-CSRF-Token': token }, body, signal,
  })
  if (response.status !== 201) throw new ExamRequestError(response.status)
}

function readPdfField(form: FormData, name: string, label: string) {
  const file = form.get(name)
  const error = getReportPdfInputError(file instanceof File ? file : null)
  if (!(file instanceof File) || error) throw new ExamRequestInputError(`${label} — ${error ?? 'กรุณาเลือกไฟล์ PDF'}`)
  return file.type === 'application/pdf' ? file : new File([file], file.name, { type: 'application/pdf' })
}

function readTextField(form: FormData, name: string, limit: number, label: string, optional = false) {
  const raw = form.get(name)
  const text = typeof raw === 'string' ? raw.trim() : ''
  if ((!text && !optional) || !text.isWellFormed() || text.includes('\0') || [...text].length > limit) {
    throw new ExamRequestInputError(`กรุณากรอก${label} ${optional ? 'ไม่เกิน ' : '1–'}${limit.toLocaleString('en-US')} ตัวอักษร`)
  }
  return text
}

// การบันทึกผลทุกขั้นตอบ 204 และอ่านรหัสข้อผิดพลาดเพื่อแยกข้อความเมื่อชนกัน
async function postRecord(url: string, body: string | FormData, signal: AbortSignal) {
  const token = await getSessionCsrfToken(signal)
  if (token === null) throw new ExamRequestError(401)
  const headers: Record<string, string> = { 'X-CSRF-Token': token }
  if (typeof body === 'string') headers['Content-Type'] = 'application/json'
  const response = await fetch(url, { ...options, method: 'POST', headers, body, signal })
  if (response.status === 204) return
  const data: unknown = await response.json().catch(() => null)
  throw new ExamRequestError(response.status, isObject(data) && typeof data.code === 'string' ? data.code : undefined)
}

export async function certifyExamRequest(requestId: string, form: FormData, signal: AbortSignal) {
  const url = `${root('advisor')}/${target(requestId)}/certification`
  if (form.get('confirmed') !== 'true') throw new ExamRequestInputError('กรุณายืนยันว่าไฟล์ที่ลงนามตรงกับคำขอฉบับที่ตรวจ')
  const body = new FormData()
  body.set('confirmed', 'true')
  body.set('note', readTextField(form, 'note', 2000, 'หมายเหตุ', true))
  body.set('signed', readPdfField(form, 'signed', 'เอกสารที่ลงนาม'))
  await postRecord(url, body, signal)
}

export async function returnExamRequest(requestId: string, form: FormData, signal: AbortSignal) {
  const url = `${root('advisor')}/${target(requestId)}/return`
  await postRecord(url, JSON.stringify({ note: readTextField(form, 'note', 2000, 'ข้อเสนอแนะ') }), signal)
}

// previous คือจำนวนผลตรวจของฉบับนี้ที่เห็นตอนกรอก ใช้กันการส่งซ้ำและบันทึกทับกัน
export async function recordExamSimilarity(requestId: string, previous: number, form: FormData, signal: AbortSignal) {
  const url = `${root('course-manager')}/${target(requestId)}/similarity-checks`
  if (!Number.isSafeInteger(previous) || previous < 0) throw new TypeError('Invalid similarity sequence')
  const raw = form.get('similarityPercent')
  const percent = typeof raw === 'string' ? raw.trim() : ''
  if (!/^(?:100(?:\.0{1,2})?|[1-9]?\d(?:\.\d{1,2})?)$/.test(percent)) {
    throw new ExamRequestInputError('กรุณากรอกร้อยละความซ้ำ 0–100 ทศนิยมไม่เกิน 2 ตำแหน่ง')
  }
  const outcome = form.get('outcome')
  if (!similarityOutcomes.some((value) => value === outcome)) throw new ExamRequestInputError('กรุณาเลือกผลพิจารณา')
  const body = new FormData()
  body.set('previous', String(previous))
  body.set('similarityPercent', percent)
  body.set('outcome', String(outcome))
  body.set('considerer', readTextField(form, 'considerer', 200, 'ชื่อหรือตำแหน่งผู้พิจารณา'))
  body.set('note', readTextField(form, 'note', 2000, 'รายละเอียดการพิจารณา'))
  body.set('report', readPdfField(form, 'report', 'รายงานผลตรวจภายนอก'))
  await postRecord(url, body, signal)
}

export async function recordExamReview(requestId: string, stage: ReviewStage, form: FormData, signal: AbortSignal) {
  const outcome = form.get('outcome')
  const outcomes = stage === 'document-review' ? documentOutcomes : eligibilityOutcomes
  if (!outcomes.some((value) => value === outcome)) throw new ExamRequestInputError('กรุณาเลือกผล')
  const note = readTextField(form, 'note', 2000, 'หมายเหตุหรือรายละเอียดผล')
  let body: string | FormData

  if (stage === 'document-review') {
    body = JSON.stringify({ outcome, note })
  } else {
    const authority = readTextField(form, 'authority', 200, 'ชื่อหรือตำแหน่งผู้พิจารณา')
    const file = readPdfField(form, 'evidence', 'หลักฐานผลพิจารณา')
    body = new FormData()
    body.set('outcome', String(outcome))
    body.set('note', note)
    body.set('authority', authority)
    body.set('evidence', file)
  }

  await postRecord(`${root('course-manager')}/${target(requestId)}/${stage}`, body, signal)
}
