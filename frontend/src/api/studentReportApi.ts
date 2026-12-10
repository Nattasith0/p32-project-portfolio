import { getSessionCsrfToken } from './authApi'
import { isScheduleDate } from './courseScheduleApi'
import { isReportRound } from './reportRounds'
import type { ReportRound } from './reportRounds'
import { getReportPdfInputError, isPdfSize, readPdfResponse } from './reportFile'
import { projectReportProgress, readReportProgress } from './reportProgress'
import type { ReportProgress } from './reportProgress'
import { projectReportReceipt, readReportReceiving } from './reportReceipt'
import type { ReportReceipt } from './reportReceipt'

const PROJECTS_PATH = '/api/v1/projects'
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const REPORT_STATUSES = ['awaiting_advisor', 'changes_requested', 'advisor_approved'] as const

export type ReportProject = {
  projectId: string
  groupLabel: string
  courseCode: string
  academicYear: number
  termCode: string
}

export type StudentReport = {
  versionNumber: number
  submittedAt: string
  status: typeof REPORT_STATUSES[number]
  advisorFeedback: string | null
  progress?: ReportProgress
}

export type StudentReportAdvisorReview = { reviewedByName: string | null; reviewedAt: string | null }

export type StudentReportHistoryVersion = StudentReport & {
  // ค่า null ของชื่อหรือเวลา คือไม่มีข้อมูล ส่วน advisorReview ที่เป็น undefined คือ API ยังไม่ส่งข้อมูลผู้ตรวจ
  submittedByName: string | null
  // null คือฉบับที่ส่งก่อนมีการบันทึกช่วงรับ ส่วน undefined คือ API ยังไม่ส่งข้อมูลนี้
  receipt?: ReportReceipt | null
  advisorReview?: StudentReportAdvisorReview | null
  files: {
    pdfBytes: number
    hasSignedPdf: boolean
    signedPdfBytes: number | null
  } | null
}

export type StudentReportFileKind = 'original' | 'signed'

export class StudentReportApiError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super('Report request failed')
    this.name = 'StudentReportApiError'
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && value.length === 36 && UUID_PATTERN.test(value)
}

function isNonEmptyText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function isVersion(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 2147483647
}

function isReportStatus(value: unknown): value is StudentReport['status'] {
  return REPORT_STATUSES.some((status) => status === value)
}

function versionsPath(projectId: string, roundNumber: ReportRound) {
  if (!isUuid(projectId) || !isReportRound(roundNumber)) throw new TypeError('Invalid report target')
  return `${PROJECTS_PATH}/${projectId.toLowerCase()}/report-rounds/${roundNumber}/versions`
}

async function readError(response: Response, signal?: AbortSignal) {
  const data: unknown = await response.json().catch(() => null)
  signal?.throwIfAborted()
  const code = isRecord(data) && typeof data.code === 'string' ? data.code : 'REPORT_REQUEST_FAILED'
  return new StudentReportApiError(response.status, code)
}

const requestOptions = {
  credentials: 'same-origin',
  cache: 'no-store',
  redirect: 'error',
  headers: { Accept: 'application/json' },
} as const

export async function listStudentReportProjects(after: string | null, signal?: AbortSignal) {
  if (after !== null && !isUuid(after)) throw new TypeError('Invalid project cursor')
  const path = after === null ? PROJECTS_PATH : `${PROJECTS_PATH}?after=${after.toLowerCase()}`
  const response = await fetch(path, { ...requestOptions, signal })
  if (response.status !== 200) throw await readError(response, signal)
  const data: unknown = await response.json()
  if (!isRecord(data) || !Array.isArray(data.projects) || data.projects.length > 20 ||
      (data.nextCursor !== null && !isUuid(data.nextCursor))) {
    throw new TypeError('Invalid student project page')
  }

  const projects: ReportProject[] = []
  let previousId = after?.toLowerCase() ?? ''
  for (const project of data.projects as unknown[]) {
    if (!isRecord(project) || !isUuid(project.projectId) ||
        !isNonEmptyText(project.groupLabel) || !isNonEmptyText(project.courseCode) ||
        !isNonEmptyText(project.termCode) || !isVersion(project.academicYear)) {
      throw new TypeError('Invalid student project')
    }

    const projectId = project.projectId.toLowerCase()
    if (projectId <= previousId) throw new TypeError('Invalid student project order')
    previousId = projectId
    projects.push({
      projectId,
      groupLabel: project.groupLabel,
      courseCode: project.courseCode,
      academicYear: project.academicYear,
      termCode: project.termCode,
    })
  }

  const nextCursor = data.nextCursor?.toLowerCase() ?? null
  if (nextCursor !== null && (projects.length !== 20 || nextCursor !== previousId)) {
    throw new TypeError('Invalid next project cursor')
  }
  return { projects, nextCursor }
}

export async function getLatestStudentReport(projectId: string, signal?: AbortSignal, roundNumber: ReportRound = 1): Promise<StudentReport | null> {
  const response = await fetch(`${versionsPath(projectId, roundNumber)}/latest`, { ...requestOptions, signal })
  if (response.status !== 200) {
    const error = await readError(response, signal)
    if (error.status === 404 && error.code === 'REPORT_NOT_FOUND') return null
    throw error
  }

  const data: unknown = await response.json()
  if (!isRecord(data) || data.projectId !== projectId.toLowerCase() || data.roundNumber !== roundNumber) {
    throw new TypeError('Invalid student report identity')
  }
  return readStudentReport(data)
}

function readStudentReport(data: unknown): StudentReport {
  if (!isRecord(data) || !isVersion(data.versionNumber) || !isReportStatus(data.status) ||
      typeof data.submittedAt !== 'string' || !Number.isFinite(Date.parse(data.submittedAt)) ||
      (data.advisorFeedback !== null && typeof data.advisorFeedback !== 'string')) {
    throw new TypeError('Invalid student report')
  }
  return {
    versionNumber: data.versionNumber,
    submittedAt: data.submittedAt,
    status: data.status,
    advisorFeedback: data.advisorFeedback,
    ...projectReportProgress(data.progress ?? undefined),
  }
}

function isTextOrMissing(value: unknown): value is string | null {
  return value === null || typeof value === 'string'
}

// ผลตรวจต้องตรงกับสถานะของฉบับเดียวกัน: ฉบับรอตรวจไม่มีผู้ตรวจ ฉบับที่ตรวจแล้วต้องมีรายการผลตรวจ
function readHistoryActors(data: Record<string, unknown>, status: StudentReport['status']) {
  const submittedByName = data.submittedByName ?? null
  if (!isTextOrMissing(submittedByName)) throw new TypeError('Invalid report submitter')
  const review = data.advisorReview
  if (review === undefined) return { submittedByName }
  if (review === null) {
    if (status !== 'awaiting_advisor') throw new TypeError('Missing report review')
    return { submittedByName, advisorReview: null }
  }
  if (status === 'awaiting_advisor' || !isRecord(review) || !isTextOrMissing(review.reviewedByName) ||
      !isTextOrMissing(review.reviewedAt) ||
      (review.reviewedAt !== null && !Number.isFinite(Date.parse(review.reviewedAt)))) {
    throw new TypeError('Invalid report review')
  }
  return { submittedByName, advisorReview: { reviewedByName: review.reviewedByName, reviewedAt: review.reviewedAt } }
}

function readHistoryVersion(data: unknown, roundNumber: ReportRound): StudentReportHistoryVersion {
  const report = readStudentReport(data)
  if (!isRecord(data)) throw new TypeError('Invalid report history version')
  const version = { ...report, ...readHistoryActors(data, report.status), ...projectReportReceipt(data.receipt, roundNumber) }
  if (!('pdfBytes' in data) && !('hasSignedPdf' in data) && !('signedPdfBytes' in data)) {
    return { ...version, files: null }
  }
  if (!isPdfSize(data.pdfBytes) || typeof data.hasSignedPdf !== 'boolean' ||
      (data.hasSignedPdf ? !isPdfSize(data.signedPdfBytes) : data.signedPdfBytes !== null)) {
    throw new TypeError('Invalid report file metadata')
  }
  return {
    ...version,
    files: { pdfBytes: data.pdfBytes, hasSignedPdf: data.hasSignedPdf, signedPdfBytes: data.signedPdfBytes as number | null },
  }
}

export function studentReportPdfUrl(
  projectId: string, roundNumber: ReportRound, versionNumber: number, kind: StudentReportFileKind,
) {
  const base = versionsPath(projectId, roundNumber)
  if (!isVersion(versionNumber) || (kind !== 'original' && kind !== 'signed')) {
    throw new TypeError('Invalid report file target')
  }
  return base + '/' + versionNumber + (kind === 'signed' ? '/signed-pdf' : '/pdf')
}

export async function downloadStudentReportPdf(
  projectId: string, roundNumber: ReportRound, versionNumber: number, kind: StudentReportFileKind,
  signal?: AbortSignal,
) {
  const response = await fetch(studentReportPdfUrl(projectId, roundNumber, versionNumber, kind), {
    ...requestOptions, signal, headers: { Accept: 'application/pdf' },
  })
  if (response.status !== 200) throw await readError(response, signal)
  const blob = await readPdfResponse(response, signal)
  return {
    blob,
    filename: 'report-' + projectId.toLowerCase() + '-round-' + roundNumber + '-v' + versionNumber + '-' + kind + '.pdf',
  }
}

export async function listStudentReportHistory(
  projectId: string, roundNumber: ReportRound, before: number | null, signal?: AbortSignal,
) {
  if (before !== null && !isVersion(before)) throw new TypeError('Invalid report history cursor')
  const query = before === null ? '' : `?before=${before}`
  const response = await fetch(versionsPath(projectId, roundNumber) + '/history' + query, { ...requestOptions, signal })
  if (response.status !== 200) throw await readError(response, signal)
  const data: unknown = await response.json()
  if (!isRecord(data) || data.projectId !== projectId.toLowerCase() || data.roundNumber !== roundNumber ||
      (data.dueOn !== null && !isScheduleDate(data.dueOn)) || !Array.isArray(data.versions) || data.versions.length > 20 ||
      (data.nextCursor !== null && !isVersion(data.nextCursor))) {
    throw new TypeError('Invalid report history')
  }
  const versions = data.versions.map((version: unknown) => readHistoryVersion(version, roundNumber))
  let previous = before ?? Infinity
  for (const version of versions) {
    if (version.versionNumber >= previous) throw new TypeError('Invalid report history order')
    previous = version.versionNumber
  }
  if (data.nextCursor !== null && (versions.length !== 20 || data.nextCursor !== previous)) {
    throw new TypeError('Invalid report history cursor')
  }
  const receiving = data.receiving === undefined ? undefined : readReportReceiving(data.receiving)
  return { dueOn: data.dueOn, versions, nextCursor: data.nextCursor, ...(receiving && { receiving }) }
}

export async function submitStudentReport(
  projectId: string, previousVersion: number | null, file: File, signal?: AbortSignal, progress?: ReportProgress,
  roundNumber: ReportRound = 1,
) {
  const base = versionsPath(projectId, roundNumber)
  if (previousVersion !== null && (!isVersion(previousVersion) || previousVersion === 2147483647)) {
    throw new TypeError('Invalid previous report version')
  }
  const inputError = getReportPdfInputError(file)
  if (inputError) throw new TypeError(inputError)

  let body: File | FormData = file
  const headers: Record<string, string> = { ...requestOptions.headers }
  if (progress) {
    const details = readReportProgress(progress)
    const form = new FormData()
    form.set('pdf', file)
    form.set('progressSummary', details.progressSummary)
    form.set('nextSteps', details.nextSteps)
    body = form
  } else {
    headers['Content-Type'] = 'application/pdf'
  }

  const token = await getSessionCsrfToken(signal)
  if (token === null) throw new StudentReportApiError(401, 'AUTH_REQUIRED')
  signal?.throwIfAborted()

  const path = previousVersion === null ? base : `${base}/${previousVersion}/revisions`
  const response = await fetch(path, {
    ...requestOptions,
    method: 'POST',
    signal,
    headers: { ...headers, 'X-CSRF-Token': token },
    body,
  })
  if (response.status !== 201) throw await readError(response, signal)

  const data: unknown = await response.json()
  const expectedVersion = (previousVersion ?? 0) + 1
  if (!isRecord(data) || data.projectId !== projectId.toLowerCase() ||
      data.roundNumber !== roundNumber || data.versionNumber !== expectedVersion || data.status !== 'awaiting_advisor') {
    throw new TypeError('Invalid report submission response')
  }
  return expectedVersion
}
