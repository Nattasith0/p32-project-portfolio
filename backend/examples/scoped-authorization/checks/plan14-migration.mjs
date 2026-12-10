import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { up as createUsers } from '../../../migrations/1793509633028_create-users.js'
import { up as createRoles } from '../../../migrations/1793512532893_create-roles-and-user-roles.js'
import { up as createAuthSessions } from '../../../migrations/1793591551835_create-auth-sessions.js'
import { up as createReportWorkflow } from '../../../migrations/1794268800000_create-report-workflow.js'
import { up as createAdvisorReportReview } from '../../../migrations/1794272400000_add-advisor-report-review.js'
import { up as createReportRevisions } from '../../../migrations/1794276000000_add-student-report-revisions.js'
import { up as createSignedApprovals } from '../../../migrations/1794279600000_add-signed-report-approvals.js'
import { up as createCourseManagerReviews } from '../../../migrations/1794283200000_add-course-manager-report-reviews.js'
import { up as createStudentProjectList } from '../../../migrations/1794286800000_add-student-report-project-list.js'
import { up as createReportProgress } from '../../../migrations/1794290400000_add-report-progress-details.js'
import { up as createCourseAnnouncements } from '../../../migrations/1794294000000_add-course-announcements.js'
import { up as createCourseSchedule } from '../../../migrations/1794297600000_add-course-schedule.js'
import { up as createCourseCalendarMonth } from '../../../migrations/1794301200000_add-course-calendar-month.js'
import { up as createCourseAnnouncementImages } from '../../../migrations/1794304800000_add-course-announcement-images.js'
import { up as createCourseDocuments } from '../../../migrations/1794308400000_add-course-documents.js'
import { up as enableReportRounds } from '../../../migrations/1794312000000_enable-three-report-rounds.js'
import { up as linkReportDeadlines } from '../../../migrations/1794315600000_link-report-round-deadlines.js'
import { up as createContinuation } from '../../../migrations/1794319200000_create-continuation-requests.js'
import { up as createExamRequests } from '../../../migrations/1794322800000_create-exam-requests.js'
import { up as createExamRequestReviews } from '../../../migrations/1794326400000_create-exam-request-reviews.js'
import { up as createExamSchedules } from '../../../migrations/1794330000000_create-exam-schedules.js'
import { up as createExamResults } from '../../../migrations/1794333600000_create-exam-results.js'
import { up as createExamCorrections } from '../../../migrations/1794337200000_create-exam-corrections.js'
import { up as createThesisReviews } from '../../../migrations/1794340800000_create-thesis-reviews.js'
import { up as createThesisBindingDecisions } from '../../../migrations/1794344400000_create-thesis-binding-decisions.js'
import { up as createSpecialCases } from '../../../migrations/1794348000000_create-special-cases.js'
import { up as createPortfolioDrafts } from '../../../migrations/1794351600000_create-portfolio-drafts.js'
import { up as addPortfolioPreviewSelection } from '../../../migrations/1794355200000_add-portfolio-preview-selection.js'
import { up as addPortfolioAttachments } from '../../../migrations/1794358800000_add-portfolio-attachments.js'
import { up as addPortfolioSharing } from '../../../migrations/1794362400000_add-portfolio-sharing.js'
import { up as addEngse212FormDownloads } from '../../../migrations/1794366000000_add-engse212-form-downloads.js'
import { up as addReportNotifications } from '../../../migrations/1794369600000_add-report-notifications.js'
import { up as addCourseReportStatusExport } from '../../../migrations/1794373200000_add-course-report-submission-status-export.js'
import { up as addCourseReportProgressSummary } from '../../../migrations/1794376800000_add-course-report-progress-summary.js'
import { up as addPortfolioRevisionAudit } from '../../../migrations/1794380400000_add-portfolio-revision-audit.js'
import { up as addStudentReportVersionFiles } from '../../../migrations/1794384000000_add-student-report-version-files.js'
import { up as addContinuationFileHistory } from '../../../migrations/1794387600000_add-continuation-file-history.js'
import { up as addExamRequestFileHistory } from '../../../migrations/1794391200000_add-exam-request-file-history.js'
import { up as addExamCorrectionFileHistory } from '../../../migrations/1794394800000_add-exam-correction-file-history.js'
import { up as addThesisFileHistory } from '../../../migrations/1794398400000_add-thesis-file-history.js'
import { up as addAppointmentHistory } from '../../../migrations/1794402000000_add-student-appointment-history.js'
import { up as enforceInternalCommittee } from '../../../migrations/1794405600000_enforce-internal-exam-committee.js'
import { up as addReportHistoryActors } from '../../../migrations/1794409200000_add-student-report-history-actors.js'
import { up as addDocumentHistory } from '../../../migrations/1794412800000_create-project-document-history.js'
import { up as addReportWindows } from '../../../migrations/1794416400000_add-report-submission-windows.js'
import { up as confirmWindowRules } from '../../../migrations/1794420000000_confirm-report-window-rules.js'
import { up as createSchema } from '../../../migrations/1793506907556_create-p32-schema.js'
import { up as addExamCertification } from '../../../migrations/1794423600000_add-exam-advisor-certification.js'
import { up as requireSimilarity } from '../../../migrations/1794427200000_require-exam-similarity-evidence.js'

import { up as addPlan14, down as dropPlan14 } from '../../../migrations/1794430800000_add-plan14-evaluation-and-periods.js'

// PLAN-14: ลง migration บนข้อมูลที่สร้างด้วยโครงสร้างก่อนหน้า แล้วตรวจว่าไม่แก้แถวเดิม ถอยกลับได้ตรงตัว และไม่เติมผลหรือวันย้อนหลัง
const id = (suffix) => `00000000-0000-4000-8000-${String(suffix).padStart(12, '0')}`
const [student, advisor, manager] = [1, 2, 3].map(id)
const offering = id(11)
const project = id(100)
const caseId = id(200)
const pdf = (label) => Buffer.from('%PDF-1.7\nlegacy ' + label + '\n%%EOF\n')
let database, continuationId, examId, legacyRows, legacyFunctions, legacyReads

async function run(migration) {
  const statements = []
  migration({ sql: (sql) => statements.push(sql) })
  for (const sql of statements) await database.exec(sql)
}

async function as(role, operation) {
  await database.exec('SET ROLE ' + role)
  try { return await operation() } finally { await database.exec('RESET ROLE') }
}

const value = (sql, values) => as('p32_app', async () => (await database.query(`SELECT ${sql} AS value`, values)).rows[0].value)
const owner = async (sql, values) => (await database.query(sql, values)).rows

const TABLES = ['continuation_requests', 'continuation_decisions', 'exam_requests', 'exam_results', 'exam_correction_items', 'exam_correction_versions', 'exam_correction_reviews',
  'thesis_versions', 'thesis_reviews', 'special_cases', 'special_case_decisions']

async function snapshot() {
  const result = {}
  for (const table of TABLES) {
    result[table] = (await owner(`SELECT md5(row_to_json(t)::TEXT) AS digest FROM p32.${table} AS t ORDER BY 1`)).map((row) => row.digest)
  }
  return result
}

const functionState = () => owner(`SELECT p.oid::regprocedure::TEXT AS name, pg_get_functiondef(p.oid) AS body,
    has_function_privilege('p32_app', p.oid, 'EXECUTE') AS app, pg_get_userbyid(p.proowner) AS owner
  FROM pg_proc AS p WHERE p.pronamespace = 'p32'::regnamespace ORDER BY 1`)

const reads = async () => ({
  studentContinuation: await value("p32.list_continuation_requests($1, 'student', $2, NULL)", [student, project]),
  managerContinuation: await value("p32.list_continuation_requests($1, 'course_manager', NULL, NULL)", [manager]),
  corrections: await value("p32.get_exam_corrections($1, 'student', $2, NULL)", [student, examId]),
  thesis: await value("p32.get_thesis($1, 'advisor', $2, NULL)", [advisor, examId]),
  cases: await value('p32.list_special_cases($1, $2, NULL)', [manager, project]),
})

before(async () => {
  database = new PGlite()
  await database.exec('CREATE ROLE p32_migrator; CREATE ROLE p32_app;')
  await run(createSchema)
  await as('p32_migrator', async () => {
    for (const migration of [createUsers, createRoles, createAuthSessions, createReportWorkflow, createAdvisorReportReview, createReportRevisions, createSignedApprovals, createCourseManagerReviews, createStudentProjectList, createReportProgress, createCourseAnnouncements, createCourseSchedule, createCourseCalendarMonth, createCourseAnnouncementImages, createCourseDocuments, enableReportRounds, linkReportDeadlines, createContinuation, createExamRequests, createExamRequestReviews, createExamSchedules, createExamResults, createExamCorrections, createThesisReviews, createThesisBindingDecisions, createSpecialCases, createPortfolioDrafts, addPortfolioPreviewSelection, addPortfolioAttachments, addPortfolioSharing, addEngse212FormDownloads, addReportNotifications, addCourseReportStatusExport, addCourseReportProgressSummary, addPortfolioRevisionAudit, addStudentReportVersionFiles, addContinuationFileHistory, addExamRequestFileHistory, addExamCorrectionFileHistory, addThesisFileHistory, addAppointmentHistory, enforceInternalCommittee, addReportHistoryActors, addDocumentHistory, addReportWindows, confirmWindowRules, addExamCertification, requireSimilarity]) await run(migration)
  })
  for (const [user, role] of [[student, 'student'], [advisor, 'advisor'], [manager, 'course_manager']]) {
    await owner(`INSERT INTO p32.users (user_id, username, email, display_name, password_hash, is_active, email_verified_at)
      VALUES ($1, $2, $3, $2, '$argon2id$fixture', TRUE, now())`, [user, user, user + '@example.test'])
    await owner('INSERT INTO p32.user_roles (user_id, role_code, assigned_by) VALUES ($1, $2, $1)', [user, role])
  }
  await owner("INSERT INTO p32.course_offerings VALUES ($1, 'LEGACY', 2569, '1')", [offering])
  await owner('INSERT INTO p32.course_manager_assignments VALUES ($1, $2)', [offering, manager])
  await owner("INSERT INTO p32.projects VALUES ($1, $2, 'legacy')", [project, offering])
  await owner("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'advisor')", [project, student, advisor])
  ;[{ request_id: continuationId }] = await owner(`INSERT INTO p32.continuation_requests (project_id, version_number, title, submitted_by, form_pdf)
    VALUES ($1, 1, 'คำขอทำต่อเดิม', $2, $3) RETURNING request_id`, [project, student, pdf('continuation')])
  await owner(`INSERT INTO p32.continuation_decisions (request_id, outcome, note, recorded_by, evidence_pdf)
    VALUES ($1, 'approved', 'ผลเดิม', $2, $3)`, [continuationId, manager, pdf('decision')])
  ;[{ request_id: examId }] = await owner(`INSERT INTO p32.exam_requests (project_id, title, submitted_by, form_pdf, manuscript_pdf, supporting_pdf)
    VALUES ($1, 'คำขอสอบเดิม', $2, $3, $3, $3) RETURNING request_id`, [project, student, pdf('exam')])
  await owner("INSERT INTO p32.exam_document_reviews (request_id, outcome, note, recorded_by) VALUES ($1, 'documents_complete', 'ครบ', $2)", [examId, manager])
  await owner(`INSERT INTO p32.exam_eligibility_decisions (request_id, outcome, authority, note, recorded_by, evidence_pdf)
    VALUES ($1, 'eligible', 'ผู้มีอำนาจ', 'มีสิทธิ์', $2, $3)`, [examId, manager, pdf('eligibility')])
  await owner(`INSERT INTO p32.exam_schedule_revisions (request_id, revision, exam_date, start_time, room, recorded_by, appointment_pdf)
    VALUES ($1, 1, DATE '2026-11-20', TIME '09:00', 'ห้อง', $2, $3)`, [examId, manager, pdf('appointment')])
  await owner(`INSERT INTO p32.exam_results (request_id, schedule_revision, outcome, note, recorded_by, assessment_pdf)
    VALUES ($1, 1, 'passed_with_revisions', 'แก้', $2, $3)`, [examId, manager, pdf('result')])
  await owner("INSERT INTO p32.exam_correction_items (request_id, item_number, instruction, recorded_by) VALUES ($1, 1, 'ข้อแก้', $2)", [examId, manager])
  await owner("INSERT INTO p32.exam_correction_versions (request_id, version, submitted_by, note, pdf) VALUES ($1, 1, $2, 'แก้แล้ว', $3)", [examId, student, pdf('correction')])
  await owner('INSERT INTO p32.exam_correction_reviews (request_id, version, reviewed_by, accepted) VALUES ($1, 1, $2, TRUE)', [examId, advisor])
  await owner('INSERT INTO p32.thesis_versions (request_id, version, submitted_by, pdf) VALUES ($1, 1, $2, $3)', [examId, student, pdf('thesis')])
  await owner(`INSERT INTO p32.thesis_reviews (request_id, version, reviewed_by, endorsed, checklist_revision, checks)
    VALUES ($1, 1, $2, FALSE, 'p32-dev-v0', '[{"itemNumber":1,"label":"ชื่อหมวดเดิม","outcome":"changes_required"}]')`, [examId, advisor])
  assert.equal(await value("p32.create_special_case($1, $2, $3, 'incomplete', 'คำร้องเดิม', $4)", [manager, project, caseId, pdf('case')]), 'saved')
  assert.equal(await value("p32.record_special_case_decision($1, $2, 'approved', 'ผู้มีอำนาจ', 'อนุมัติเดิม', $3)", [manager, caseId, pdf('approval')]), 'saved')
  legacyRows = await snapshot()
  legacyFunctions = await functionState()
  legacyReads = await reads()
})

after(async () => { await database?.close() })

test('PLAN-14 migration keeps legacy rows and reverts to the exact previous functions while no new records exist', async () => {
  await as('p32_migrator', () => run(addPlan14))
  assert.deepEqual(await snapshot(), legacyRows)
  await as('p32_migrator', () => run(dropPlan14))
  assert.deepEqual(await functionState(), legacyFunctions)
  assert.deepEqual(await reads(), legacyReads)
  await as('p32_migrator', () => run(addPlan14))
  assert.deepEqual(await snapshot(), legacyRows)
})

test('PLAN-14 reads of legacy data add no assessment, announcement date or I period and keep the recorded checklist', async () => {
  const now = await reads()
  assert.deepEqual(now.studentContinuation, legacyReads.studentContinuation)
  assert.deepEqual(now.managerContinuation, legacyReads.managerContinuation.map((item) => ({ ...item, assessments: [] })))
  const { window, ...corrections } = now.corrections
  assert.deepEqual(corrections, legacyReads.corrections)
  // การแก้ที่ตรวจรับแล้วก่อนมีวันประกาศ ยังแสดงว่าไม่มีวันอ้างอิง ไม่สร้างกำหนดจากวันสอบหรือวันบันทึก
  assert.deepEqual([window.status, window.announcement, window.dueOn], ['missing_reference', null, null])
  assert.match(window.completedOn, /^\d{4}-\d\d-\d\d$/)
  const { checklistRevision, ...thesis } = now.thesis
  assert.deepEqual(thesis, legacyReads.thesis)
  assert.equal(checklistRevision, 'p32-dev-v1')
  assert.deepEqual([thesis.versions[0].checklistRevision, thesis.versions[0].checks[0].label], ['p32-dev-v0', 'ชื่อหมวดเดิม'])
  assert.equal(now.cases.cases[0].decision.incompletePeriod, null)
  assert.deepEqual(now.cases.cases.map(({ decision: { incompletePeriod, ...decision }, ...item }) => ({ ...item, decision })), legacyReads.cases.cases)
})

test('PLAN-14 replaced functions are closed to the application and new helpers are internal', async () => {
  const state = await functionState()
  for (const entry of state.filter((item) => item.name.includes('_before_plan14'))) assert.equal(entry.app, false, entry.name)
  for (const name of ['can_read_continuation_assessments', 'continuation_assessment_list', 'lock_assigned_advisor', 'exam_correction_window', 'project_document_rows']) {
    assert.equal(state.filter((item) => item.name.startsWith(`p32.${name}(`)).every((item) => !item.app), true, name)
  }
  for (const table of ['continuation_assessments', 'continuation_exceptions', 'exam_result_announcements', 'special_case_incomplete_periods']) {
    await assert.rejects(as('p32_app', () => database.query('SELECT * FROM p32.' + table)), { code: '42501' })
  }
})

test('PLAN-14 refuses to revert once an announcement date exists', async () => {
  assert.equal(await value("p32.record_exam_result_announcement($1, $2, 0, DATE '2026-11-25', 'ประกาศ', $3)", [manager, examId, pdf('announcement')]), 'saved')
  await assert.rejects(as('p32_migrator', () => run(dropPlan14)), /Preserve them before reverting/)
  assert.equal((await owner('SELECT count(*)::int AS n FROM p32.exam_result_announcements'))[0].n, 1)
})
