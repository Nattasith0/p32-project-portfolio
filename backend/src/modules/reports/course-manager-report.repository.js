import { projectReportProgress } from './report-progress.js'
import { attachReportReceipts } from './report-receipts.js'

export function createCourseManagerReportRepository(database) {
  if (typeof database?.query !== 'function') {
    throw new TypeError('A database query executor is required')
  }

  async function listSigned({ userId, roundNumber = 1, afterProjectId }) {
    const { rows } = await database.query(
      'SELECT * FROM p32.list_course_manager_reports_with_progress($1::uuid, $2::smallint, $3::uuid)',
      [userId, roundNumber, afterProjectId],
    )
    const reports = rows.slice(0, 20).map((row) => ({
      projectId: row.project_id,
      groupLabel: row.group_label,
      roundNumber,
      versionNumber: row.version_number,
      approvedAt: row.approved_at,
      reviewedAt: row.reviewed_at,
      reviewFeedback: row.review_feedback,
      ...projectReportProgress(row),
    }))
    return {
      reports: await attachReportReceipts(database, { userId, role: 'course_manager' }, reports, (report) => report),
      nextCursor: rows.length > 20 ? reports.at(-1).projectId : null,
    }
  }

  async function getSignedPdf({ userId, projectId, roundNumber = 1, versionNumber }) {
    const { rows } = await database.query(
      'SELECT p32.get_course_manager_signed_pdf($1::uuid, $2::uuid, $3::smallint, $4::integer) AS pdf',
      [userId, projectId, roundNumber, versionNumber],
    )
    return rows[0].pdf
  }

  async function recordReview({ userId, projectId, roundNumber = 1, versionNumber, feedback }) {
    const { rows } = await database.query(
      'SELECT p32.record_course_manager_report_review($1::uuid, $2::uuid, $3::smallint, $4::integer, $5::text) AS outcome',
      [userId, projectId, roundNumber, versionNumber, feedback],
    )
    return rows[0].outcome
  }

  async function readSubmissionStatus({ userId, offeringId, roundNumber }) {
    const { rows: [{ report }] } = await database.query(
      'SELECT p32.get_course_report_submission_status($1::uuid, $2::uuid, $3::smallint) AS report',
      [userId, offeringId, roundNumber],
    )
    return report
  }

  async function readProgressSummary({ userId, offeringId, roundNumber }) {
    const { rows: [{ report }] } = await database.query(
      'SELECT p32.get_course_report_progress_summary($1::uuid, $2::uuid, $3::smallint) AS report',
      [userId, offeringId, roundNumber],
    )
    return report
  }

  return { listSigned, getSignedPdf, recordReview, readSubmissionStatus, readProgressSummary }
}
