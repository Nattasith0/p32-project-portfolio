import { projectReportProgress } from './report-progress.js'
import { attachReportReceipts } from './report-receipts.js'

export function createAdvisorReportRepository(database) {
  if (typeof database?.query !== 'function') {
    throw new TypeError('A database query executor is required')
  }

  async function listPending({ userId, roundNumber = 1, afterProjectId }) {
    const { rows } = await database.query(
      'SELECT * FROM p32.list_advisor_report_queue_with_progress($1::uuid, $2::smallint, $3::uuid)',
      [userId, roundNumber, afterProjectId],
    )
    const reports = rows.slice(0, 20).map((row) => ({
      projectId: row.project_id,
      groupLabel: row.group_label,
      roundNumber,
      versionNumber: row.version_number,
      submittedAt: row.submitted_at,
      ...projectReportProgress(row),
    }))
    return {
      reports: await attachReportReceipts(database, { userId, role: 'advisor' }, reports, (report) => report),
      nextCursor: rows.length > 20 ? reports.at(-1).projectId : null,
    }
  }

  async function listExceptions({ userId, afterProjectId }) {
    const { rows: [{ page }] } = await database.query(
      'SELECT p32.list_advisor_report_exceptions($1::uuid, $2::uuid) AS page',
      [userId, afterProjectId],
    )
    const projects = page.slice(0, 20)
    return { projects, nextCursor: page.length > 20 ? projects.at(-1).projectId : null }
  }

  async function runException(sql, values) {
    const { rows } = await database.query(sql, values)
    return rows[0].outcome
  }

  function grantException({ userId, projectId, roundNumber, baseVersion, reason, scope, expiresAt }) {
    return runException(
      'SELECT p32.record_report_exception($1::uuid, $2::uuid, $3::smallint, $4::integer, $5::text, $6::text, $7::timestamptz) AS outcome',
      [userId, projectId, roundNumber, baseVersion, reason, scope, expiresAt],
    )
  }

  function cancelException({ userId, projectId, roundNumber, exceptionId, reason }) {
    return runException(
      'SELECT p32.cancel_report_exception($1::uuid, $2::uuid, $3::smallint, $4::uuid, $5::text) AS outcome',
      [userId, projectId, roundNumber, exceptionId, reason],
    )
  }

  function setExceptionExpiry({ userId, projectId, roundNumber, exceptionId, expiresAt }) {
    return runException(
      'SELECT p32.set_report_exception_expiry($1::uuid, $2::uuid, $3::smallint, $4::uuid, $5::timestamptz) AS outcome',
      [userId, projectId, roundNumber, exceptionId, expiresAt],
    )
  }

  async function getPdf({ userId, projectId, roundNumber = 1, versionNumber }) {
    const { rows } = await database.query(
      'SELECT p32.get_advisor_report_pdf($1::uuid, $2::uuid, $3::smallint, $4::integer) AS pdf',
      [userId, projectId, roundNumber, versionNumber],
    )
    return rows[0].pdf
  }

  async function returnForChanges({ userId, projectId, roundNumber = 1, versionNumber, feedback }) {
    const { rows } = await database.query(
      'SELECT p32.return_advisor_report($1::uuid, $2::uuid, $3::smallint, $4::integer, $5::text) AS outcome',
      [userId, projectId, roundNumber, versionNumber, feedback],
    )
    return rows[0].outcome
  }

  async function approveWithPdf({ userId, projectId, roundNumber = 1, versionNumber, pdf }) {
    const { rows } = await database.query(
      'SELECT p32.approve_report_with_pdf($1::uuid, $2::uuid, $3::smallint, $4::integer, $5::bytea) AS outcome',
      [userId, projectId, roundNumber, versionNumber, pdf],
    )
    return rows[0].outcome
  }

  return { listPending, getPdf, returnForChanges, approveWithPdf, listExceptions, grantException, cancelException, setExceptionExpiry }
}
