import { getReportPdfInputError } from './reportFile'
import {
  isReportTimestamp, isReviewFeedbackValid, listReportReviewQueue, reviewReportPath, submitReportReviewDecision,
} from './reportReviewApi'
import type { ReportRound } from './reportRounds'
import type { ReviewReportTarget } from './reportReviewApi'
import { projectReportProgress } from './reportProgress'

const ROLE = 'advisor'

export function listAdvisorReports(after: string | null, signal?: AbortSignal, roundNumber: ReportRound = 1) {
  return listReportReviewQueue(ROLE, after, (row) => {
    if (!isReportTimestamp(row.submittedAt)) throw new TypeError('Invalid advisor report submission time')
    return { submittedAt: row.submittedAt, ...projectReportProgress(row.progress) }
  }, signal, roundNumber)
}

export type AdvisorReport = Awaited<ReturnType<typeof listAdvisorReports>>['reports'][number]

export function advisorReportPdfUrl(report: ReviewReportTarget) {
  return `${reviewReportPath(ROLE, report)}/pdf`
}

export async function returnAdvisorReport(report: ReviewReportTarget, feedback: string, signal?: AbortSignal) {
  if (!isReviewFeedbackValid(feedback)) throw new TypeError('Invalid advisor feedback')
  await submitReportReviewDecision(
    `${reviewReportPath(ROLE, report)}/request-changes`,
    JSON.stringify({ feedback: feedback.trim() }),
    { 'Content-Type': 'application/json' },
    signal,
  )
}

export async function approveAdvisorReport(
  report: ReviewReportTarget, file: File, confirmed: boolean, signal?: AbortSignal,
) {
  if (!confirmed) throw new TypeError('Signed PDF confirmation is required')
  const inputError = getReportPdfInputError(file)
  if (inputError) throw new TypeError(inputError)
  await submitReportReviewDecision(
    `${reviewReportPath(ROLE, report)}/signed-approval`,
    file,
    { 'Content-Type': 'application/pdf', 'X-P32-Signed-Pdf-Confirmed': 'true' },
    signal,
  )
}
