import { projectReportProgress } from './report-progress.js'
import { attachReportReceipts } from './report-receipts.js'

export function createReportSubmissionRepository(database) {
  if (typeof database?.query !== 'function') {
    throw new TypeError('A database query executor is required')
  }

  async function submitReport({ userId, projectId, roundNumber = 1, previousVersion, pdf, progress }) {
    const { rows } = await database.query(
      'SELECT p32.submit_report_for_round($1::uuid, $2::uuid, $3::smallint, $4::integer, $5::bytea, $6::text, $7::text) AS outcome',
      [userId, projectId, roundNumber, previousVersion, pdf, progress?.progressSummary ?? null, progress?.nextSteps ?? null],
    )
    return rows[0]?.outcome
  }

  function submitFirstReport(report) {
    return submitReport({ ...report, previousVersion: 0 })
  }

  async function getLatestReport({ userId, projectId, roundNumber = 1 }) {
    const { rows } = await database.query(
      'SELECT * FROM p32.get_student_latest_report_with_progress($1::uuid, $2::uuid, $3::smallint)',
      [userId, projectId, roundNumber],
    )
    const row = rows[0]
    if (!row) return null

    let status = 'awaiting_advisor'
    if (row.advisor_decision === 'changes_requested') status = 'changes_requested'
    if (row.advisor_decision === 'approved') status = 'advisor_approved'

    return {
      projectId,
      roundNumber,
      versionNumber: row.version_number,
      submittedAt: row.submitted_at,
      status,
      advisorFeedback: row.advisor_feedback,
      ...projectReportProgress(row),
    }
  }

  async function listHistory({ userId, projectId, roundNumber, beforeVersion }) {
    const { rows: [{ page }] } = await database.query(
      'SELECT p32.list_student_report_round_history($1::uuid, $2::uuid, $3::smallint, $4::integer) AS page',
      [userId, projectId, roundNumber, beforeVersion],
    )
    if (page === null) return null
    const { rows: [{ receiving }] } = await database.query(
      'SELECT p32.get_student_report_receiving($1::uuid, $2::uuid, $3::smallint) AS receiving',
      [userId, projectId, roundNumber],
    )
    // สิทธิ์อาจถูกถอนระหว่างสองคำสั่ง ให้ถือว่าเปิดไม่ได้ทั้งคำตอบ
    if (receiving === null) return null
    const versions = await attachReportReceipts(database, { userId, role: 'student' }, page.versions.slice(0, 20),
      (version) => ({ projectId, roundNumber, versionNumber: version.versionNumber }))
    return {
      projectId, roundNumber, dueOn: page.dueOn, receiving, versions,
      nextCursor: page.versions.length > 20 ? versions.at(-1).versionNumber : null,
    }
  }

  // kind: 'original' คือ PDF ที่นักศึกษาส่ง, 'signed' คือ PDF ฉบับรับรองของที่ปรึกษา คืน null เมื่อเปิดไม่ได้
  async function getVersionPdf({ userId, projectId, roundNumber, versionNumber, kind }) {
    const { rows } = await database.query(
      'SELECT p32.get_student_report_pdf($1::uuid, $2::uuid, $3::smallint, $4::integer, $5::text) AS pdf',
      [userId, projectId, roundNumber, versionNumber, kind],
    )
    return rows[0]?.pdf ?? null
  }

  async function listProjects({ userId, afterProjectId }) {
    const { rows } = await database.query(
      'SELECT * FROM p32.list_student_report_projects($1::uuid, $2::uuid)',
      [userId, afterProjectId],
    )
    const projects = rows.slice(0, 20).map((row) => ({
      projectId: row.project_id,
      groupLabel: row.group_label,
      courseCode: row.course_code,
      academicYear: row.academic_year,
      termCode: row.term_code,
    }))
    return {
      projects,
      nextCursor: rows.length > 20 ? projects.at(-1).projectId : null,
    }
  }

  return { submitFirstReport, listProjects, getLatestReport, listHistory, getVersionPdf, submitRevision: submitReport }
}
