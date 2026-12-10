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
import { up as addExamCertification, down as dropExamCertification } from '../../../migrations/1794423600000_add-exam-advisor-certification.js'
import { up as requireSimilarity, down as dropSimilarityRequirement } from '../../../migrations/1794427200000_require-exam-similarity-evidence.js'

// PLAN-13: ย้ายข้อมูลจากโครงสร้างก่อนมีขั้นรับรองของที่ปรึกษา สร้างคำขอทุกสถานะด้วยฟังก์ชันชุดเดิมก่อน แล้วจึงลง migration ใหม่
const id = (suffix) => `00000000-0000-4000-8000-${String(suffix).padStart(12, '0')}`
const [student, advisor, manager, examiner] = [1, 2, 3, 7].map(id)
const offering = id(11)
const states = ['pending', 'returned', 'complete', 'ineligible', 'eligible', 'scheduled', 'resulted']
const projectOf = Object.fromEntries(states.map((state, index) => [state, id(100 + index)]))
const pdf = (label) => Buffer.from('%PDF-1.7\nlegacy ' + label + '\n%%EOF\n')
const requests = {}
let database

async function run(migration) {
  const statements = []
  migration({ sql: (sql) => statements.push(sql) })
  for (const sql of statements) await database.exec(sql)
}

async function as(role, operation) {
  await database.exec(role ? 'SET ROLE ' + role : 'RESET ROLE')
  try { return await operation() } finally { await database.exec('RESET ROLE') }
}

const one = (sql, values) => as('p32_app', async () => (await database.query(sql, values)).rows[0])
const outcome = async (sql, values) => (await one(`SELECT ${sql} AS value`, values)).value
const owner = async (sql, values) => (await database.query(sql, values)).rows

const TABLES = ['exam_requests', 'exam_document_reviews', 'exam_eligibility_decisions', 'exam_schedule_revisions',
  'exam_schedule_members', 'exam_results', 'exam_correction_items', 'exam_correction_versions', 'thesis_versions']

async function snapshot() {
  const result = {}
  for (const table of TABLES) {
    result[table] = (await owner(`SELECT md5(row_to_json(t)::TEXT) AS digest FROM p32.${table} AS t ORDER BY 1`)).map((row) => row.digest)
  }
  return result
}

async function functionState() {
  return owner(`SELECT p.oid::regprocedure::TEXT AS name, pg_get_functiondef(p.oid) AS body,
      has_function_privilege('p32_app', p.oid, 'EXECUTE') AS app, pg_get_userbyid(p.proowner) AS owner
    FROM pg_proc AS p JOIN pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = 'p32' ORDER BY 1`)
}

const list = (role, actor, project = null) => outcome('p32.list_exam_requests($1, $2, $3, NULL)', [actor, role, project])
const advisorList = (pending) => outcome('p32.list_advisor_exam_requests($1, $2, NULL)', [advisor, pending])
const documents = (request, value) => outcome("p32.record_exam_document_review($1, $2, $3, 'ตรวจเอกสาร')", [manager, request, value])
const eligibility = (request, value) => outcome("p32.record_exam_eligibility($1, $2, $3, 'ผู้มีอำนาจ', 'ผล', $4)",
  [manager, request, value, pdf('evidence ' + request)])
const certify = (request, label = request) => outcome("p32.record_exam_advisor_review($1, $2, 'certified', '', $3)",
  [advisor, request, pdf('signed ' + label)])
const schedule = (request, revision) => outcome(
  "p32.save_exam_schedule($1, $2, $3, DATE '2027-01-12', TIME '09:00', 'ห้องสอบ', $4::jsonb, $5)",
  [manager, request, revision, JSON.stringify([
    { role: 'chair', name: 'ประธาน', username: examiner, affiliation: 'internal_program' },
    { role: 'member', name: 'กรรมการ 1', affiliation: 'internal_program' },
    { role: 'member', name: 'กรรมการ 2', affiliation: 'internal_program' },
    { role: 'advisor', name: 'ที่ปรึกษา', username: advisor, affiliation: 'internal_program' },
  ]), pdf('appointment')])
const examResult = (request) => outcome("p32.record_exam_result($1, 'course_manager', $2, 1, 'passed', 'ผ่านตามเอกสาร', $3)",
  [manager, request, pdf('assessment')])

let before_, oldFunctions, oldLists

before(async () => {
  database = new PGlite()
  await database.exec('CREATE ROLE p32_migrator; CREATE ROLE p32_app;')
  await run(createSchema)
  await as('p32_migrator', async () => {
    for (const migration of [createUsers, createRoles, createAuthSessions, createReportWorkflow, createAdvisorReportReview, createReportRevisions, createSignedApprovals, createCourseManagerReviews, createStudentProjectList, createReportProgress, createCourseAnnouncements, createCourseSchedule, createCourseCalendarMonth, createCourseAnnouncementImages, createCourseDocuments, enableReportRounds, linkReportDeadlines, createContinuation, createExamRequests, createExamRequestReviews, createExamSchedules, createExamResults, createExamCorrections, createThesisReviews, createThesisBindingDecisions, createSpecialCases, createPortfolioDrafts, addPortfolioPreviewSelection, addPortfolioAttachments, addPortfolioSharing, addEngse212FormDownloads, addReportNotifications, addCourseReportStatusExport, addCourseReportProgressSummary, addPortfolioRevisionAudit, addStudentReportVersionFiles, addContinuationFileHistory, addExamRequestFileHistory, addExamCorrectionFileHistory, addThesisFileHistory, addAppointmentHistory, enforceInternalCommittee, addReportHistoryActors, addDocumentHistory, addReportWindows, confirmWindowRules]) await run(migration)
  })
  for (const [user, role] of [[student, 'student'], [advisor, 'advisor'], [manager, 'course_manager'], [examiner, 'examiner']]) {
    await owner(`INSERT INTO p32.users (user_id, username, email, display_name, password_hash, is_active, email_verified_at)
      VALUES ($1, $2, $3, $2, '$argon2id$fixture', TRUE, now())`, [user, user, user + '@example.test'])
    await owner('INSERT INTO p32.user_roles (user_id, role_code, assigned_by) VALUES ($1, $2, $1)', [user, role])
  }
  await owner("INSERT INTO p32.course_offerings VALUES ($1, 'LEGACY', 2569, '1')", [offering])
  await owner('INSERT INTO p32.course_manager_assignments VALUES ($1, $2)', [offering, manager])
  for (const state of states) {
    await owner('INSERT INTO p32.projects VALUES ($1, $2, $3)', [projectOf[state], offering, state])
    await owner("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'advisor')", [projectOf[state], student, advisor])
    const saved = await one('SELECT * FROM p32.submit_exam_request($1, $2, $3, $4, $5, $6)',
      [student, projectOf[state], 'คำขอเดิม ' + state, pdf('form ' + state), pdf('manuscript ' + state), pdf('supporting ' + state)])
    assert.equal(saved.outcome, 'saved')
    requests[state] = saved.saved_id
  }
  assert.equal(await documents(requests.returned, 'changes_requested'), 'saved')
  for (const state of ['complete', 'ineligible', 'eligible', 'scheduled', 'resulted']) {
    assert.equal(await documents(requests[state], 'documents_complete'), 'saved')
  }
  assert.equal(await eligibility(requests.ineligible, 'ineligible'), 'saved')
  for (const state of ['eligible', 'scheduled', 'resulted']) assert.equal(await eligibility(requests[state], 'eligible'), 'saved')
  for (const state of ['scheduled', 'resulted']) assert.equal(await schedule(requests[state], 0), 'saved')
  assert.equal(await examResult(requests.resulted), 'saved')

  before_ = await snapshot()
  oldFunctions = await functionState()
  oldLists = await list('student', student)
})

after(async () => { await database?.close() })

test('migration keeps legacy rows byte for byte and can be reverted to the exact previous functions before new records exist', async () => {
  await as('p32_migrator', () => run(addExamCertification))
  assert.deepEqual(await snapshot(), before_)
  await as('p32_migrator', () => run(dropExamCertification))
  assert.deepEqual(await functionState(), oldFunctions)
  assert.deepEqual(await list('student', student), oldLists)
  await as('p32_migrator', () => run(addExamCertification))
  assert.deepEqual(await snapshot(), before_)
  assert.deepEqual(await owner('SELECT count(*)::int AS n FROM p32.exam_advisor_reviews'), [{ n: 0 }])
})

test('legacy requests report the missing certification and keep the evidence the course manager already recorded', async () => {
  const mine = Object.fromEntries((await list('student', student)).map((item) => [item.title.split(' ')[1], item]))
  assert.deepEqual(Object.fromEntries(Object.entries(mine).map(([state, item]) => [state, item.status])), {
    pending: 'submitted', returned: 'changes_requested', complete: 'documents_complete', ineligible: 'ineligible',
    eligible: 'eligible', scheduled: 'eligible', resulted: 'eligible',
  })
  for (const item of Object.values(mine)) {
    assert.equal(item.advisorReview, null)
    assert.equal(item.fileBytes.certification, null)
  }
  for (const old of oldLists) {
    const now = mine[old.title.split(' ')[1]]
    for (const key of ['documentReview', 'eligibility', 'schedule', 'examResult', 'submittedAt', 'versionNumber']) {
      assert.deepEqual(now[key], old[key], key)
    }
  }
  const managed = (await list('course_manager', manager)).map((item) => item.requestId).sort()
  assert.deepEqual(managed, states.filter((state) => state !== 'pending').map((state) => requests[state]).sort())
  // คิวที่ปรึกษา: ฉบับที่ยังไม่มีผลตรวจ และฉบับที่เอกสารครบแต่ยังไม่ลงผลสิทธิ์สอบ (เจ้าของยืนยัน 3 ธันวาคม 2569)
  assert.deepEqual((await advisorList(true)).map((item) => item.requestId).sort(), [requests.pending, requests.complete].sort())
  assert.equal((await advisorList(false)).length, states.length)
  const rows = (await owner('SELECT item FROM p32.project_document_rows($1, $2, $3)', [advisor, 'advisor', projectOf.resulted])).map((row) => row.item)
  assert.ok(rows.some((item) => item.type === 'exam' && item.certification === null))
})

test('legacy pending and documents-complete requests need the advisor before the next course manager step', async () => {
  assert.equal(await documents(requests.pending, 'documents_complete'), 'not_found')
  assert.equal(await certify(requests.pending), 'saved')
  assert.equal(await documents(requests.pending, 'documents_complete'), 'saved')

  assert.equal(await eligibility(requests.complete, 'eligible'), 'conflict')
  assert.equal(await certify(requests.complete), 'saved')
  const [item] = await list('student', student, projectOf.complete)
  assert.deepEqual([item.status, item.documentReview.outcome, item.advisorReview.outcome], ['documents_complete', 'documents_complete', 'certified'])
  assert.ok(Date.parse(item.documentReview.recordedAt) < Date.parse(item.advisorReview.recordedAt))
  assert.deepEqual((await advisorList(true)).map((entry) => entry.requestId), [])
  assert.equal(await eligibility(requests.complete, 'eligible'), 'saved')

  for (const state of ['returned', 'ineligible', 'eligible', 'scheduled', 'resulted']) assert.equal(await certify(requests[state]), 'conflict', state)
})

test('legacy returned, eligible, scheduled and examined requests keep their later steps', async () => {
  const revised = await one('SELECT * FROM p32.revise_exam_request($1, $2, $3, $4, $5, $6, $7)',
    [student, projectOf.returned, requests.returned, 'ฉบับใหม่', pdf('f2'), pdf('m2'), pdf('s2')])
  assert.equal(revised.outcome, 'saved')
  assert.equal(await documents(revised.saved_id, 'documents_complete'), 'not_found')
  assert.equal(await schedule(requests.eligible, 0), 'saved')
  assert.equal(await schedule(requests.scheduled, 1), 'saved')
  assert.equal(await examResult(requests.scheduled), 'conflict')
  assert.equal(await outcome('p32.submit_thesis($1, $2, 0, $3)', [student, requests.resulted, pdf('thesis')]), 1)
})

test('legacy documents-complete request can instead be returned by the advisor and revised', async () => {
  const extra = id(120)
  await owner("INSERT INTO p32.projects VALUES ($1, $2, 'extra')", [extra, offering])
  await owner("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'advisor')", [extra, student, advisor])
  // จำลองคำขอเดิมที่เอกสารครบ โดยเพิ่มแถวตรง ๆ เพราะฟังก์ชันใหม่ไม่ยอมให้ตรวจก่อนรับรองแล้ว
  const [{ request_id: request }] = await owner(`INSERT INTO p32.exam_requests (project_id, title, submitted_by, form_pdf, manuscript_pdf, supporting_pdf)
    VALUES ($1, 'คำขอเดิม extra', $2, $3, $3, $3) RETURNING request_id`, [extra, student, pdf('extra')])
  await owner(`INSERT INTO p32.exam_document_reviews (request_id, outcome, note, recorded_by)
    VALUES ($1, 'documents_complete', 'ตรวจก่อนมีขั้นรับรอง', $2)`, [request, manager])
  assert.equal(await outcome("p32.record_exam_advisor_review($1, $2, 'changes_requested', 'แก้ก่อนรับรอง', NULL)", [advisor, request]), 'saved')
  const [item] = await list('student', student, extra)
  assert.deepEqual([item.status, item.documentReview.outcome, item.advisorReview.outcome], ['changes_requested', 'documents_complete', 'changes_requested'])
  assert.equal(await eligibility(request, 'eligible'), 'conflict')
  assert.ok((await list('course_manager', manager)).some((entry) => entry.requestId === request))
  const revised = await one('SELECT * FROM p32.revise_exam_request($1, $2, $3, $4, $5, $6, $7)',
    [student, extra, request, 'ฉบับใหม่', pdf('f3'), pdf('m3'), pdf('s3')])
  assert.deepEqual([revised.outcome, revised.saved_version], ['saved', 2])
})

test('refuses to revert once certifications exist', async () => {
  await assert.rejects(as('p32_migrator', () => run(dropExamCertification)), /Preserve them before reverting/)
  assert.ok((await owner('SELECT count(*)::int AS n FROM p32.exam_advisor_reviews'))[0].n > 0)
})


test('PLAN-13 confirmed similarity gate preserves legacy decisions, restores on down and rejects missing or mismatched evidence', async () => {
  const previousFunctions = await functionState()
  await as('p32_migrator', () => run(requireSimilarity))
  assert.equal((await owner("SELECT has_function_privilege('p32_app', 'p32.record_exam_eligibility_before_similarity_requirement(uuid,uuid,text,text,text,bytea)', 'EXECUTE') AS allowed"))[0].allowed, false)
  await as('p32_migrator', () => run(dropSimilarityRequirement))
  assert.deepEqual(await functionState(), previousFunctions)
  await as('p32_migrator', () => run(requireSimilarity))

  // Positive decisions that predate the policy remain valid; no evidence is fabricated.
  assert.equal((await list('student', student, projectOf.eligible))[0].status, 'eligible')
  assert.equal(await eligibility(requests.pending, 'eligible'), 'similarity_required')
  assert.equal(await outcome("p32.record_exam_eligibility($1, $2, 'eligible', 'ผู้พิจารณา', 'ผล', $3)",
    [student, requests.pending, pdf('not authorized')]), 'not_found')
  // A result belonging to another request (including an old version) cannot satisfy this request.
  await owner(`INSERT INTO p32.exam_similarity_checks (request_id, sequence, similarity_percent, outcome,
    considered_by, note, recorded_by, report_pdf, manuscript_sha256)
    SELECT request_id, 1, 8, 'acceptable', 'ผู้พิจารณา', 'ผลของอีกฉบับ', $2, $3, sha256(manuscript_pdf)
    FROM p32.exam_requests WHERE request_id = $1`, [requests.complete, manager, pdf('other request')])
  assert.equal(await eligibility(requests.pending, 'eligible'), 'similarity_required')
  await owner(`INSERT INTO p32.exam_similarity_checks (request_id, sequence, similarity_percent, outcome,
    considered_by, note, recorded_by, report_pdf, manuscript_sha256)
    VALUES ($1, 1, 8, 'acceptable', 'ผู้พิจารณา', 'ผิด hash', $2, $3, sha256($4::bytea))`,
    [requests.pending, manager, pdf('mismatched'), pdf('wrong manuscript')])
  assert.equal(await eligibility(requests.pending, 'eligible'), 'similarity_required')
  await owner(`UPDATE p32.exam_similarity_checks AS c SET manuscript_sha256 = sha256(req.manuscript_pdf),
    report_pdf = decode('30313233343536373839', 'hex') FROM p32.exam_requests AS req
    WHERE c.request_id = req.request_id AND c.request_id = $1`, [requests.pending])
  assert.equal(await eligibility(requests.pending, 'eligible'), 'similarity_required')
  await owner('DELETE FROM p32.exam_similarity_checks WHERE request_id = $1', [requests.pending])
  // Numeric percentage and the external consideration do not automatically make an eligibility decision.
  assert.equal(await outcome("p32.record_exam_similarity_check($1, $2, 0, 45.5, 'revision_required', 'ผู้พิจารณา', 'ให้ผู้รับผิดชอบพิจารณา', $3)",
    [manager, requests.pending, pdf('correct report')]), 'saved')
  assert.equal((await list('student', student, projectOf.pending))[0].eligibility, null)
  assert.equal(await eligibility(requests.pending, 'eligible'), 'saved')
  assert.equal(await eligibility(requests.pending, 'eligible'), 'conflict')

  // A negative decision needs the advisor + complete documents, but does not require an external check.
  const extra = id(121)
  await owner("INSERT INTO p32.projects VALUES ($1, $2, 'negative decision')", [extra, offering])
  await owner("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'advisor')", [extra, student, advisor])
  const [{ request_id: request }] = await owner(`INSERT INTO p32.exam_requests
    (project_id, title, submitted_by, form_pdf, manuscript_pdf, supporting_pdf)
    VALUES ($1, 'คำขอไม่มีสิทธิ์', $2, $3, $3, $3) RETURNING request_id`, [extra, student, pdf('negative')])
  assert.equal(await certify(request), 'saved')
  assert.equal(await documents(request, 'documents_complete'), 'saved')
  assert.equal(await eligibility(request, 'ineligible'), 'saved')
  // A decided request reports the stale state, not missing evidence that could no longer be recorded.
  assert.equal(await eligibility(request, 'eligible'), 'conflict')
})
