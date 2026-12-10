import {
  isReportTimestamp, isReviewFeedbackValid, listReportReviewQueue, reviewReportPath, submitReportReviewDecision,
} from './reportReviewApi'
import type { ReportRound } from './reportRounds'
import type { ReviewReportTarget } from './reportReviewApi'
import { projectReportProgress } from './reportProgress'

const ROLE = 'course-manager'

export function listCourseManagerReports(after: string | null, signal?: AbortSignal, roundNumber: ReportRound = 1) {
  return listReportReviewQueue(ROLE, after, (row) => {
    if (!isReportTimestamp(row.approvedAt) ||
        (row.reviewedAt !== null && !isReportTimestamp(row.reviewedAt)) ||
        (row.reviewFeedback !== null && typeof row.reviewFeedback !== 'string') ||
        (row.reviewedAt === null && row.reviewFeedback !== null)) {
      throw new TypeError('Invalid course manager review status')
    }
    return {
      approvedAt: row.approvedAt, reviewedAt: row.reviewedAt, reviewFeedback: row.reviewFeedback,
      ...projectReportProgress(row.progress),
    }
  }, signal, roundNumber)
}

export type CourseManagerReport = Awaited<ReturnType<typeof listCourseManagerReports>>['reports'][number]

export function signedReportPdfUrl(report: ReviewReportTarget) {
  return `${reviewReportPath(ROLE, report)}/pdf`
}

export async function recordCourseManagerReview(report: ReviewReportTarget, feedback: string, signal?: AbortSignal) {
  const note = feedback.trim()
  if (note && !isReviewFeedbackValid(note)) throw new TypeError('Invalid review note')

  await submitReportReviewDecision(
    `${reviewReportPath(ROLE, report)}/review`,
    JSON.stringify(note ? { feedback: note } : {}),
    { 'Content-Type': 'application/json' },
    signal,
  )
}
