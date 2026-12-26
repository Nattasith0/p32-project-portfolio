import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'
import { createContinuationRepository } from '../../../src/modules/continuation/continuation.repository.js'
import { createExamCorrectionRepository } from '../../../src/modules/exam-requests/exam-correction.repository.js'
import { createExamRequestRepository } from '../../../src/modules/exam-requests/exam-request.repository.js'
import { createThesisReviewRepository } from '../../../src/modules/exam-requests/thesis-review.repository.js'
import { createEmailWorker } from '../../../src/modules/notifications/delivery-worker.js'
import { createNotificationRepository } from '../../../src/modules/notifications/notification.repository.js'
import { createAdvisorReportRepository } from '../../../src/modules/reports/advisor-report.repository.js'
import { createReportSubmissionRepository } from '../../../src/modules/reports/report-submission.repository.js'
import { addUser, applyMigration, createFixtureDatabase, id } from './support/fixture-database.mjs'
import { startHttpApp, webOrigin } from './support/http-app.mjs'

// CFR-09.10–09.21 ไล่สายงานผ่าน API จริงแล้วดูว่าใครได้อีเมลและลิงก์พาไปหน้าไหน ไม่ส่งออกนอกเครื่อง
const MIGRATION = '1794481200000_extend-email-notifications.js'
const LINE_MIGRATION = '1794488400000_add-line-notifications.js'
const people = { student: 1, partner: 2, advisor: 3, coAdvisor: 4, manager: 5, chair: 6, member: 7, replacement: 8, otherStudent: 9, otherAdvisor: 10, otherManager: 11, otherExaminer: 12 }
for (const name of Object.keys(people)) people[name] = id(people[name])
const { student, partner, advisor, coAdvisor, manager, chair, member, replacement, otherStudent, otherAdvisor, otherManager } = people
const nameOf = (address) => Object.keys(people).find((name) => address === people[name] + '@example.test')
const roles = { student: 'student', partner: 'student', advisor: 'advisor', coAdvisor: 'advisor', manager: 'course_manager', chair: 'examiner', member: 'examiner',
  replacement: 'examiner', otherStudent: 'student', otherAdvisor: 'advisor', otherManager: 'course_manager', otherExaminer: 'examiner' }
const [course, otherCourse] = [id(50), id(51)]
const pdf = Buffer.from('%PDF-1.7\nfixture\n%%EOF\n')
const quiet = { error() {} }
let database, app, repository, outbox, project = 100, projectId

const worker = () => createEmailWorker({ repository, sendMail: async (message) => { outbox.push(message) }, webOrigin, logger: quiet })
const sql = (text, values) => app.asOwner(async (db) => (await db.query(text, values)).rows)
const inbox = () => outbox.map(({ to, text }) => nameOf(to) + ' ' + text.split('\n').find((line) => line.includes(webOrigin)).split(webOrigin)[1]).sort()
const send = (path, actor, fields) => app.request('/api/v1/' + path, { actor, method: 'POST',
  form: Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, Buffer.isBuffer(value) ? new Blob([value], { type: 'application/pdf' }) : value])) })
const post = (path, actor, json) => app.request('/api/v1/' + path, { actor, method: 'POST', json })

// ทำหนึ่งขั้นตอน แล้วเทียบผู้รับพร้อมหน้าปลายทางทั้งหมดของขั้นนั้น
async function step(label, pending, status, expected) {
  outbox = []
  const response = await pending
  const body = await response.text()
  assert.equal(response.status, status, label + ' ' + body)
  await worker().runOnce()
  assert.deepEqual(inbox(), [...expected].sort(), label)
  for (const { subject, text } of outbox) {
    // (?<!ก) กันคำว่า "ตอบกลับ" ข้อมูลสมมติที่ห้ามหลุดขึ้นต้นด้วย "ลับ"
    assert.doesNotMatch(subject + text, /(?<!ก)ลับ|CP-|ผ่าน|อนุมัติ|รับรอง|00000000/, label)
    assert.doesNotMatch(subject, /มีรายการใหม่ในระบบ/, label + ' has its own message')
  }
  return body ? JSON.parse(body) : null
}
const both = (page) => ['student ' + page, 'partner ' + page]

before(async () => {
  database = await createFixtureDatabase()
  for (const [name, userId] of Object.entries(people)) await addUser(database, userId, { roles: [roles[name]] })
  await database.query("INSERT INTO p32.course_offerings VALUES ($1, 'ENGSE212', 2569, '2'), ($2, 'ENGSE213', 2569, '2')", [course, otherCourse])
  await database.query('INSERT INTO p32.course_manager_assignments VALUES ($1, $2), ($3, $4)', [course, manager, otherCourse, otherManager])
  await database.query(`INSERT INTO p32.report_windows (course_offering_id, round_number, opens_at, closes_at, changed_by)
    VALUES ($1, 3, now() - INTERVAL '9 days', now() - INTERVAL '1 day', $2)`, [course, manager])
  await database.query("INSERT INTO p32.projects VALUES ($1, $2, 'CP-other')", [id(99), course])
  await database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'advisor')", [id(99), otherStudent, otherAdvisor])
  repository = createNotificationRepository(database)
  app = await startHttpApp(database, (db) => ({
    notificationRepository: repository, continuationRepository: createContinuationRepository(db),
    examRequestRepository: createExamRequestRepository(db), examCorrectionRepository: createExamCorrectionRepository(db),
    thesisReviewRepository: createThesisReviewRepository(db),
    advisorReportRepository: createAdvisorReportRepository(db), reportSubmissionRepository: createReportSubmissionRepository(db),
  }))
  for (const userId of Object.values(people)) await app.signIn(userId)
})
beforeEach(async () => {
  outbox = []
  project += 1
  projectId = id(project)
  await sql('DELETE FROM p32.email_deliveries')
  await sql("INSERT INTO p32.projects VALUES ($1, $2, 'CP-' || $3)", [projectId, course, String(project)])
  await sql(`INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'student'), ($1, $4, 'advisor'), ($1, $5, 'advisor')`,
    [projectId, student, partner, advisor, coAdvisor])
  await sql('INSERT INTO p32.notification_settings (user_id, email_enabled) SELECT user_id, TRUE FROM p32.users ON CONFLICT (user_id) DO UPDATE SET email_enabled = TRUE')
})
after(async () => { await app?.close(); await database?.close() })

const EXAM = '/student/exam-requests'
const examFields = { title: 'ลับ ชื่อโครงงาน', form: pdf, manuscript: pdf, supporting: pdf }
const requestExam = (previous) => send(`student/exam-requests/projects/${projectId}${previous ? '/revisions/' + previous : ''}`, student, examFields)
const certify = (requestId) => send(`advisor/exam-requests/${requestId}/certification`, advisor,
  { confirmed: 'true', note: '', signed: Buffer.from('%PDF-1.7\nsigned ' + requestId + '\n%%EOF\n') })
const reviewDocuments = (requestId, outcome = 'documents_complete') =>
  post(`course-manager/exam-requests/${requestId}/document-review`, manager, { outcome, note: 'ลับ หมายเหตุ' })
const decideEligibility = (requestId, outcome = 'eligible') => send(`course-manager/exam-requests/${requestId}/eligibility`, manager,
  { outcome, authority: 'ผู้รับผิดชอบรายวิชา', note: 'ลับ หมายเหตุ', evidence: pdf })
const committee = (chairman) => JSON.stringify([
  { role: 'chair', name: 'ลับ ประธาน', username: chairman, affiliation: 'internal_program' },
  { role: 'member', name: 'ลับ กรรมการ 1', username: member, affiliation: 'internal_program' },
  { role: 'member', name: 'ลับ กรรมการ 2', affiliation: 'internal_program' },
  { role: 'advisor', name: 'ลับ ที่ปรึกษา', username: advisor, affiliation: 'internal_program' },
])
const schedule = (requestId, revision = 0, chairman = chair) => send(`course-manager/exam-schedules/${requestId}`, manager,
  { revision: String(revision), examDate: '2027-01-12', startTime: '09:30', room: 'ลับ ห้อง 1', committee: committee(chairman), confirmed: 'true', appointment: pdf })
const recordResult = (requestId, outcome, revision = 1) => send(`course-manager/exam-schedules/${requestId}/result`, manager,
  { revision: String(revision), outcome, note: 'ลับ ผลสอบ', confirmed: 'true', assessment: pdf })
const okay = async (pending) => { const response = await pending; assert.ok(response.ok, response.status + ' ' + await response.clone().text()); return response }

// เตรียมคำขอสอบจนมีสิทธิ์สอบโดยไม่สนใจอีเมลระหว่างทาง
async function eligibleRequest() {
  const { requestId } = await (await okay(requestExam())).json()
  await okay(certify(requestId))
  await okay(reviewDocuments(requestId))
  await okay(send(`course-manager/exam-requests/${requestId}/similarity-checks`, manager,
    { previous: '0', similarityPercent: '12.5', outcome: 'acceptable', considerer: 'ผู้พิจารณา', note: 'ลับ', report: pdf }))
  await okay(decideEligibility(requestId))
  await worker().runOnce()
  return requestId
}
const seats = ['chair /examiner/exam-schedules', 'member /examiner/exam-schedules', 'advisor /examiner/exam-schedules']

test('CFR-09.10 and 09.11 a continuation request reaches the advisors and the course manager, and its decision reaches the students', async () => {
  const { requestId } = await step('submitted', send(`student/continuation/projects/${projectId}`, student, { title: 'ลับ ชื่อ', pdf }), 201,
    ['advisor /advisor/continuation', 'coAdvisor /advisor/continuation', 'manager /course-manager/continuation'])
  await step('decided', send(`course-manager/continuation/${requestId}/decision`, manager, { outcome: 'changes_requested', note: 'ลับ', pdf }), 204,
    both('/student/continuation'))
})

test('CFR-09.12 to 09.14 an exam request moves from the advisor to the course manager and every answer reaches the students', async () => {
  const advisors = ['advisor /advisor/exam-requests', 'coAdvisor /advisor/exam-requests']
  const first = await step('submitted', requestExam(), 201, advisors)
  await step('returned by the advisor', post(`advisor/exam-requests/${first.requestId}/return`, advisor, { note: 'ลับ แก้' }), 204, both(EXAM))
  const second = await step('new version', requestExam(first.requestId), 201, advisors)
  await step('certified', certify(second.requestId), 204, ['manager /course-manager/exam-requests'])
  await step('documents returned', reviewDocuments(second.requestId, 'changes_requested'), 204, both(EXAM))
  const third = await step('third version', requestExam(second.requestId), 201, advisors)
  await okay(certify(third.requestId))
  await worker().runOnce()
  await step('documents complete', reviewDocuments(third.requestId), 204, both(EXAM))
  await step('not eligible', decideEligibility(third.requestId, 'ineligible'), 204, both(EXAM))
})

test('CFR-09.15 a schedule reaches the students, every project advisor and only the committee of that revision, once each', async () => {
  const requestId = await eligibleRequest()
  const rest = [...both(EXAM), 'coAdvisor /advisor/overview']
  await step('scheduled', schedule(requestId), 204, [...seats, ...rest])
  await step('rescheduled', schedule(requestId, 1, replacement), 204, [...seats.slice(1), 'replacement /examiner/exam-schedules', ...rest])
})

test('CFR-09.15 a committee email waiting to be sent is dropped when that person is replaced', async () => {
  const requestId = await eligibleRequest()
  await okay(schedule(requestId))
  await okay(schedule(requestId, 1, replacement))
  outbox = []
  await worker().runOnce()
  assert.deepEqual(inbox().filter((line) => line.startsWith('chair')), [])
  assert.equal(inbox().filter((line) => line.startsWith('replacement')).length, 1)
})

test('CFR-09.15 the committee of an earlier request is not told about a schedule of a later one', async () => {
  const old = await eligibleRequest()
  await okay(schedule(old))
  await worker().runOnce()
  // คำขอฉบับใหม่ของโครงงานเดียวกันที่มีกรรมการชุดใหม่ ใส่ตรงในฐานเพื่อจำลองการสอบรอบใหม่
  const next = id(project + 5000)
  outbox = []
  await app.asOwner(async (db) => {
    await db.exec('BEGIN')
    await db.query(`INSERT INTO p32.exam_requests (request_id, project_id, version_number, title, submitted_by, form_pdf, manuscript_pdf, supporting_pdf)
      SELECT $1, project_id, version_number + 1, title, submitted_by, form_pdf, manuscript_pdf, supporting_pdf FROM p32.exam_requests WHERE request_id = $2`, [next, old])
    for (const table of ['exam_document_reviews', 'exam_eligibility_decisions', 'exam_schedule_revisions']) {
      const { rows } = await db.query("SELECT string_agg(quote_ident(column_name), ', ') AS names FROM information_schema.columns WHERE table_schema = 'p32' AND table_name = $1 AND column_name <> 'request_id' AND is_generated = 'NEVER'", [table])
      await db.query(`INSERT INTO p32.${table} (request_id, ${rows[0].names}) SELECT $1, ${rows[0].names} FROM p32.${table} WHERE request_id = $2`, [next, old])
    }
    await db.query(`INSERT INTO p32.exam_schedule_members (request_id, revision, position, member_role, display_name, user_id, affiliation)
      VALUES ($1, 1, 1, 'chair', 'ประธานใหม่', $2, 'internal_program')`, [next, replacement])
    await db.exec('COMMIT')
  })
  await worker().runOnce()
  assert.deepEqual(inbox().filter((line) => line.includes('/examiner/')), ['replacement /examiner/exam-schedules'])
})

test('CFR-09.16 to 09.21 the result, corrections, thesis and delivery evidence reach the right people', async () => {
  const requestId = await eligibleRequest()
  await okay(schedule(requestId))
  await worker().runOnce()
  await step('result', recordResult(requestId, 'passed_with_revisions'), 204, [...seats, ...both(EXAM), 'coAdvisor /advisor/overview'])
  await step('items are not an event', post(`course-manager/exam-corrections/${requestId}/items`, manager, { items: ['ลับ แก้บทที่ 2'] }), 204, [])

  const correct = (previous) => send(`student/exam-corrections/${requestId}/versions`, partner, { previous: String(previous), note: 'ลับ', pdf })
  const check = (version, item) => post(`advisor/exam-corrections/${requestId}/versions/${version}/review`, advisor, { items: [{ itemNumber: 1, ...item }] })
  const correctors = ['advisor /advisor/exam-corrections', 'coAdvisor /advisor/exam-corrections']
  await step('correction', correct(0), 201, correctors)
  await step('correction returned', check(1, { outcome: 'changes_required', note: 'ลับ' }), 204, both(EXAM))
  await step('second correction', correct(1), 201, correctors)
  await step('correction accepted', check(2, { outcome: 'accepted' }), 204, both(EXAM))

  const upload = (previous) => send(`student/theses/${requestId}/versions`, student, { previous: String(previous), pdf })
  const { checklist } = await (await okay(app.request('/api/v1/student/theses/' + requestId, { actor: student }))).json()
  const review = (version, first) => post(`advisor/theses/${requestId}/versions/${version}/review`, advisor,
    { items: checklist.map(({ itemNumber }, index) => index === 0 ? { itemNumber, ...first } : { itemNumber, outcome: 'passed' }) })
  const bind = (version, body) => post(`course-manager/theses/${requestId}/versions/${version}/binding-decision`, manager, body)
  const reviewers = ['advisor /advisor/theses', 'coAdvisor /advisor/theses']
  const endorsed = ['manager /course-manager/theses', ...both(EXAM)]
  await step('thesis', upload(0), 201, reviewers)
  await step('thesis returned', review(1, { outcome: 'changes_required', note: 'ลับ' }), 204, both(EXAM))
  await step('second thesis', upload(1), 201, reviewers)
  await step('thesis endorsed', review(2, { outcome: 'passed' }), 204, endorsed)
  await step('binding returned', bind(2, { outcome: 'changes_required', note: 'ลับ' }), 204, both(EXAM))
  await step('third thesis', upload(2), 201, reviewers)
  await step('third endorsed', review(3, { outcome: 'passed' }), 204, endorsed)
  await step('binding approved', bind(3, { outcome: 'approved' }), 204, both(EXAM))

  const deliver = (previous) => send(`student/theses/${requestId}/receipts`, student, { thesisVersion: '3', previous: String(previous), pdf })
  const receive = (sequence, json) => post(`course-manager/theses/${requestId}/receipts/${sequence}/review`, manager, json)
  await step('delivery', deliver(0), 201, ['manager /course-manager/theses'])
  await step('delivery returned', receive(1, { outcome: 'returned', reason: 'ลับ' }), 204, both(EXAM))
  await step('second delivery', deliver(1), 201, ['manager /course-manager/theses'])
  await step('delivery accepted', receive(2, { outcome: 'accepted' }), 204, both(EXAM))
})

test('CFR-09.21 a late report exception reaches the students when it is granted and when it is cancelled', async () => {
  const path = `advisor/reports/${projectId}/report-rounds/3/exceptions`
  await step('granted', post(path, advisor, { baseVersion: 0, reason: 'ลับ', scope: 'ลับ', expiresAt: new Date(Date.now() + 86400000).toISOString() }), 201,
    both('/student/reports'))
  const [{ exception_id: exception }] = await sql('SELECT exception_id FROM p32.report_late_exceptions WHERE project_id = $1', [projectId])
  await step('cancelled', post(`${path}/${exception}/cancel`, advisor, { reason: 'ลับ' }), 200, both('/student/reports'))
})

test('CFR-09.01 nobody is told without opting in, and CFR-09.08 a broken queue does not stop the work', async () => {
  await sql('DELETE FROM p32.notification_settings')
  const requestId = await eligibleRequest()
  await step('nobody opted in', schedule(requestId), 204, [])
  await sql('ALTER TABLE p32.email_deliveries RENAME TO email_deliveries_away')
  try { await okay(recordResult(requestId, 'passed')) } finally { await sql('ALTER TABLE p32.email_deliveries_away RENAME TO email_deliveries') }
  assert.equal((await sql('SELECT * FROM p32.exam_results WHERE request_id = $1', [requestId])).length, 1)
})

test('the migration refuses to drop newer email records and returns to report-only emails', async () => {
  await okay(requestExam())
  await app.asOwner(() => assert.rejects(applyMigration(database, MIGRATION, 'down'), /email/i))
  const empty = await createFixtureDatabase()
  try {
    const signature = async () => (await empty.query(`SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args, pg_get_function_result(p.oid) AS result, md5(p.prosrc) AS body
      FROM pg_proc AS p WHERE p.pronamespace = 'p32'::regnamespace AND p.proname ~ 'email' ORDER BY 1, 2`)).rows
    const before = await createFixtureDatabase({ before: (file) => file === MIGRATION })
    const latest = await signature()
    await applyMigration(empty, LINE_MIGRATION, 'down')
    await applyMigration(empty, MIGRATION, 'down')
    try {
      const original = (await before.query(`SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args, pg_get_function_result(p.oid) AS result, md5(p.prosrc) AS body
        FROM pg_proc AS p WHERE p.pronamespace = 'p32'::regnamespace AND p.proname ~ 'email' ORDER BY 1, 2`)).rows
      assert.deepEqual(await signature(), original)
    } finally { await before.close() }
    await applyMigration(empty, MIGRATION, 'up')
    await applyMigration(empty, LINE_MIGRATION, 'up')
    assert.deepEqual(await signature(), latest)
    await empty.exec('SET ROLE p32_app')
    for (const call of ["p32.work_recipients(NULL, 'student', '')", "p32.queue_email(NULL, '', ARRAY['student'])"]) {
      await assert.rejects(empty.query('SELECT ' + call), { code: '42501' })
    }
  } finally { await empty.close() }
})
