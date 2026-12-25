import { getSessionCsrfToken } from './authApi'
import { projectReportReceipt } from './reportReceipt'
import type { ReportReceipt } from './reportReceipt'
import { isReportRound } from './reportRounds'
import type { ReportRound } from './reportRounds'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type ReviewRole = 'advisor' | 'course-manager'

export type ReviewReportTarget = {
  projectId: string
  versionNumber: number
  roundNumber?: ReportRound
}

export type ReviewReport = ReviewReportTarget & { groupLabel: string; roundNumber: ReportRound; receipt?: ReportReceipt | null }

export class ReportReviewApiError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super('Report review request failed')
    this.name = 'ReportReviewApiError'
  }
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && value.length === 36 && UUID_PATTERN.test(value)
}

function isVersion(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 2147483647
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isReportTimestamp(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
}

export function isReviewFeedbackValid(feedback: string) {
  const text = feedback.trim()
  return text.length > 0 && text.isWellFormed() && !text.includes('\0') && [...text].length <= 2000
}

function queuePath(role: ReviewRole) {
  return `/api/v1/${role}/reports`
}

export function reviewReportPath(role: ReviewRole, { projectId, versionNumber, roundNumber = 1 }: ReviewReportTarget) {
  if (!isUuid(projectId) || !isVersion(versionNumber) || !isReportRound(roundNumber)) throw new TypeError('Invalid report target')
  return `${queuePath(role)}/${projectId.toLowerCase()}/report-rounds/${roundNumber}/versions/${versionNumber}`
}

export async function readReviewError(response: Response, signal?: AbortSignal) {
  const data: unknown = await response.json().catch(() => null)
  signal?.throwIfAborted()
  return new ReportReviewApiError(
    response.status,
    isRecord(data) && typeof data.code === 'string' ? data.code : 'REPORT_REQUEST_FAILED',
  )
}

export const requestOptions = {
  credentials: 'same-origin',
  cache: 'no-store',
  redirect: 'error',
  headers: { Accept: 'application/json' },
} as const

export async function listReportReviewQueue<T>(
  role: ReviewRole,
  after: string | null,
  readDetails: (row: Record<string, unknown>) => T,
  signal?: AbortSignal,
  roundNumber: ReportRound = 1,
) {
  if ((after !== null && !isUuid(after)) || !isReportRound(roundNumber)) throw new TypeError('Invalid report queue filter')
  const params = new URLSearchParams()
  if (after !== null) params.set('after', after.toLowerCase())
  if (roundNumber !== 1) params.set('round', String(roundNumber))
  const query = params.toString()
  const path = queuePath(role) + (query ? '?' + query : '')
  const response = await fetch(path, { ...requestOptions, signal })
  if (response.status !== 200) throw await readReviewError(response, signal)
  const data: unknown = await response.json()
  if (!isRecord(data) || !Array.isArray(data.reports) || data.reports.length > 20 ||
      (data.nextCursor !== null && !isUuid(data.nextCursor))) {
    throw new TypeError('Invalid report queue page')
  }

  const reports: (ReviewReport & T)[] = []
  let previousId = after?.toLowerCase() ?? ''
  for (const row of data.reports as unknown[]) {
    if (!isRecord(row) || !isUuid(row.projectId) || row.roundNumber !== roundNumber || !isVersion(row.versionNumber) ||
        typeof row.groupLabel !== 'string' || !row.groupLabel.trim()) {
      throw new TypeError('Invalid report queue item')
    }
    const projectId = row.projectId.toLowerCase()
    if (projectId <= previousId) throw new TypeError('Invalid report order')
    previousId = projectId
    reports.push({
      ...readDetails(row), ...projectReportReceipt(row.receipt, roundNumber),
      projectId, roundNumber, versionNumber: row.versionNumber, groupLabel: row.groupLabel,
    })
  }

  const nextCursor = data.nextCursor?.toLowerCase() ?? null
  if (nextCursor !== null && (reports.length !== 20 || nextCursor !== previousId)) {
    throw new TypeError('Invalid next report cursor')
  }
  return { reports, nextCursor }
}

export async function submitReportReviewDecision(
  path: string, body: BodyInit, headers: Record<string, string>, signal?: AbortSignal,
) {
  const token = await getSessionCsrfToken(signal)
  if (token === null) throw new ReportReviewApiError(401, 'AUTH_REQUIRED')
  signal?.throwIfAborted()

  const response = await fetch(path, {
    ...requestOptions,
    method: 'POST',
    signal,
    headers: { ...requestOptions.headers, ...headers, 'X-CSRF-Token': token },
    body,
  })
  if (response.status !== 204) throw await readReviewError(response, signal)
}
