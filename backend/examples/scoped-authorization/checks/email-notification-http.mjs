import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { after, before, beforeEach, test } from 'node:test'
import { createEmailWorker } from '../../../src/modules/notifications/delivery-worker.js'
import { createMailSender } from '../../../src/modules/notifications/mail-sender.js'
import { createNotificationRepository } from '../../../src/modules/notifications/notification.repository.js'
import { createAdvisorReportRepository } from '../../../src/modules/reports/advisor-report.repository.js'
import { createCourseManagerReportRepository } from '../../../src/modules/reports/course-manager-report.repository.js'
import { createReportSubmissionRepository } from '../../../src/modules/reports/report-submission.repository.js'
import { addUser, applyMigration, createFixtureDatabase, id } from './support/fixture-database.mjs'
import { startHttpApp, webOrigin } from './support/http-app.mjs'

// CFR-09.01 และ 09.03–09.09 ตรวจผ่าน API จริง ฐานที่ลง migration ครบ และเซิร์ฟเวอร์อีเมลจำลองในเครื่อง ไม่ส่งออกนอกเครื่อง
const MIGRATION = '1794470400000_add-email-notifications.js'
const WORK_EMAIL_MIGRATION = '1794481200000_extend-email-notifications.js'
const NOTICE_MIGRATION = '1794484800000_describe-email-content-in-notice.js'
const LINE_MIGRATION = '1794488400000_add-line-notifications.js'
const [advisor, outsider, student, partner, manager, otherManager] = [1, 2, 3, 4, 5, 6].map(id)
const everyone = [advisor, outsider, student, partner, manager, otherManager]
const [course, otherCourse] = [id(50), id(51)]
const pdf = Buffer.from('%PDF-1.4\nfixture\n%%EOF')
const quiet = { error() {} }
let database, app, repository, project = 100, projectId, outbox, failWith

const mail = (user) => user + '@example.test'
const sendMail = async (message) => {
  if (failWith) throw failWith
  outbox.push(message)
}
const worker = () => createEmailWorker({ repository, sendMail, webOrigin, logger: quiet })
const recipients = () => outbox.map(({ to }) => to).sort()
const sql = (text, values) => app.asOwner(async (db) => (await db.query(text, values)).rows)
const settings = (actor, options) => app.request('/api/v1/notification-settings', { actor, ...options })
const setEmail = (actor, enabled, options) => app.request('/api/v1/notification-settings/email', { actor, method: 'PUT', json: { enabled }, ...options })
const deliveries = () => sql('SELECT recipient_role, event_key, status FROM p32.email_deliveries WHERE project_id = $1 ORDER BY delivery_id', [projectId])
const makeDue = () => sql("UPDATE p32.email_deliveries SET next_attempt_at = now() - INTERVAL '1 second' WHERE status = 'pending'")
const ok = async (response, status) => assert.equal(response.status, status, await response.clone().text())

const versions = () => `/${projectId}/report-rounds/1/versions`
const submit = (actor = student, revise = false) => app.request('/api/v1/projects' + versions() + (revise ? '/1/revisions' : ''),
  { actor, method: 'POST', body: pdf, headers: { 'Content-Type': 'application/pdf' } })
const sendBack = () => app.request('/api/v1/advisor/reports' + versions() + '/1/request-changes', { actor: advisor, method: 'POST', json: { feedback: 'ลับ ความเห็น' } })
const approve = () => app.request('/api/v1/advisor/reports' + versions() + '/1/signed-approval',
  { actor: advisor, method: 'POST', body: Buffer.concat([pdf, Buffer.from('\nsigned')]), headers: { 'Content-Type': 'application/pdf', 'X-P32-Signed-Pdf-Confirmed': 'true' } })

before(async () => {
  database = await createFixtureDatabase()
  for (const [user, role] of [[advisor, 'advisor'], [outsider, 'advisor'], [student, 'student'], [partner, 'student'], [manager, 'course_manager'], [otherManager, 'course_manager']]) {
    await addUser(database, user, { roles: [role] })
  }
  await database.query("INSERT INTO p32.course_offerings VALUES ($1, 'ENGSE212', 2569, '2'), ($2, 'ENGSE213', 2569, '2')", [course, otherCourse])
  await database.query('INSERT INTO p32.course_manager_assignments VALUES ($1, $2), ($3, $4)', [course, manager, otherCourse, otherManager])
  await database.query(`INSERT INTO p32.report_windows (course_offering_id, round_number, opens_at, closes_at, changed_by)
    VALUES ($1, 1, now() - INTERVAL '1 day', now() + INTERVAL '1 day', $2)`, [course, manager])
  repository = createNotificationRepository(database)
  app = await startHttpApp(database, (db) => ({
    notificationRepository: repository, emailMode: 'test',
    advisorReportRepository: createAdvisorReportRepository(db), courseManagerReportRepository: createCourseManagerReportRepository(db),
    reportSubmissionRepository: createReportSubmissionRepository(db),
  }))
  for (const user of everyone) await app.signIn(user)
})
beforeEach(async () => {
  outbox = []
  failWith = null
  project += 1
  projectId = id(project)
  await sql('DELETE FROM p32.email_deliveries')
  await sql("INSERT INTO p32.projects VALUES ($1, $2, 'กลุ่มลับ ' || $3)", [projectId, course, String(project)])
  await sql("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'student'), ($1, $4, 'advisor')", [projectId, student, partner, advisor])
  await sql(`INSERT INTO p32.notification_settings (user_id, email_enabled) SELECT user_id, TRUE FROM p32.users
    ON CONFLICT (user_id) DO UPDATE SET email_enabled = TRUE`)
})
after(async () => { await app?.close(); await database?.close() })

test('CFR-09.01 email is off until the owner turns it on, and only for their own account', async () => {
  await sql('DELETE FROM p32.notification_settings')
  assert.deepEqual(await (await settings(student)).json(), { email: { address: mail(student), enabled: false, mode: 'test' }, line: { linked: false, enabled: false, mode: 'off', account: null } })
  await ok(await submit(), 201)
  await worker().runOnce()
  assert.deepEqual(outbox, [], 'nobody opted in')

  const saved = await setEmail(advisor, true)
  assert.deepEqual(await saved.json(), { email: { address: mail(advisor), enabled: true, mode: 'test' }, line: { linked: false, enabled: false, mode: 'off', account: null } })
  assert.match(saved.headers.get('cache-control'), /no-store/)
  assert.equal((await (await settings(student)).json()).email.enabled, false)

  assert.equal((await settings(undefined)).status, 401)
  assert.equal((await setEmail(undefined, true)).status, 401)
  assert.equal((await setEmail(student, true, { headers: { 'X-CSRF-Token': '' } })).status, 403)
  assert.equal((await setEmail(student, true, { headers: { Origin: 'https://other.example' } })).status, 403)
  for (const json of [{}, { enabled: 'yes' }, { enabled: true, userId: advisor }]) assert.equal((await setEmail(student, true, { json })).status, 400)
  for (const table of ['notification_settings', 'email_deliveries', 'email_delivery_attempts']) {
    await assert.rejects(database.query('SELECT * FROM p32.' + table), { code: '42501' })
  }
})

test('CFR-09.03 a submitted report or revision tells only the project advisor', async () => {
  await ok(await submit(), 201)
  await worker().runOnce()
  assert.deepEqual(recipients(), [mail(advisor)])
  await ok(await sendBack(), 204)
  await worker().runOnce()
  outbox = []
  await ok(await submit(partner, true), 201)
  await worker().runOnce()
  assert.deepEqual(recipients(), [mail(advisor)])
})

test('CFR-09.04 a returned report tells the project students', async () => {
  await ok(await submit(), 201)
  await ok(await sendBack(), 204)
  await worker().runOnce()
  assert.deepEqual(recipients(), [mail(advisor), mail(student), mail(partner)].sort())
})

test('CFR-09.05 and 09.06 approval tells the students and the manager of that course, and the manager review tells the students', async () => {
  await ok(await submit(), 201)
  await worker().runOnce()
  outbox = []
  await ok(await approve(), 204)
  await worker().runOnce()
  assert.deepEqual(recipients(), [mail(student), mail(partner), mail(manager)].sort())
  outbox = []
  await ok(await app.request('/api/v1/course-manager/reports' + versions() + '/1/review',
    { actor: manager, method: 'POST', json: { feedback: 'ลับ ผลตรวจ' } }), 204)
  await worker().runOnce()
  assert.deepEqual(recipients(), [mail(student), mail(partner)].sort())
})

test('CFR-09.07 the message names the kind of work without people, results or comments, and links to the right page', async () => {
  await ok(await submit(), 201)
  await ok(await approve(), 204)
  await worker().runOnce()
  assert.equal(outbox.length, 4)
  const pages = { [mail(advisor)]: '/advisor/reports', [mail(manager)]: '/course-manager/reports', [mail(student)]: '/student/reports', [mail(partner)]: '/student/reports' }
  for (const message of outbox) {
    assert.deepEqual(Object.keys(message).sort(), ['subject', 'text', 'to'])
    assert.ok(message.text.includes(webOrigin + pages[message.to] + '\n'))
    assert.doesNotMatch(message.subject + message.text, /(?<!ก)ลับ|รับรอง|แก้ไข|00000000/)
  }
})

test('CFR-09.08 AC-CFR-07 a broken mail service or queue does not stop the report from being saved', async () => {
  failWith = Object.assign(new Error('connect refused for ' + mail(advisor)), { code: 'ECONNECTION' })
  await ok(await submit(), 201)
  const logged = []
  await createEmailWorker({ repository, sendMail, webOrigin, logger: { error: (...entry) => logged.push(entry) } }).runOnce()
  assert.equal(JSON.stringify(logged).includes('@'), false, 'no address in the log')
  assert.deepEqual(await sql('SELECT outcome, error_code FROM p32.email_delivery_attempts'), [{ outcome: 'failed', error_code: 'ECONNECTION' }])

  await sql('ALTER TABLE p32.email_deliveries RENAME TO email_deliveries_away')
  try {
    await ok(await sendBack(), 204)
  } finally { await sql('ALTER TABLE p32.email_deliveries_away RENAME TO email_deliveries') }
  assert.equal((await sql('SELECT * FROM p32.report_reviews WHERE project_id = $1', [projectId])).length, 1)
})

test('CFR-09.09 every attempt is recorded and a failed email is retried at most three times', async () => {
  failWith = Object.assign(new Error('mailbox busy'), { code: 'EENVELOPE', responseCode: 450 })
  await ok(await submit(), 201)
  await worker().runOnce()
  await worker().runOnce()
  assert.equal((await sql('SELECT * FROM p32.email_delivery_attempts')).length, 1, 'waits before trying again')
  for (let round = 0; round < 5; round += 1) { await makeDue(); await worker().runOnce() }
  const attempts = await sql('SELECT attempt_number, outcome, error_code FROM p32.email_delivery_attempts ORDER BY attempt_number')
  assert.deepEqual(attempts, [1, 2, 3, 4].map((attempt_number) => ({ attempt_number, outcome: 'failed', error_code: 'EENVELOPE_450' })))
  assert.equal((await deliveries())[0].status, 'failed')
})

test('CFR-09.09 a retry that works is sent once and never again', async () => {
  failWith = new Error('odd failure')
  await ok(await submit(), 201)
  await worker().runOnce()
  failWith = null
  for (let round = 0; round < 3; round += 1) { await makeDue(); await worker().runOnce() }
  assert.equal(outbox.length, 1)
  assert.deepEqual((await sql('SELECT outcome FROM p32.email_delivery_attempts ORDER BY attempt_number')).map((row) => row.outcome), ['failed', 'sent'])
})

test('an email interrupted before its result is known is tried again, within the same limit', async () => {
  await ok(await submit(), 201)
  for (let round = 0; round < 4; round += 1) {
    assert.equal((await repository.claim('email', 5)).length, 1)
    assert.equal((await repository.claim('email', 5)).length, 0, 'reserved while being sent')
    await makeDue()
  }
  await worker().runOnce()
  assert.deepEqual(outbox, [])
  assert.equal((await deliveries())[0].status, 'failed')
})

test('waiting emails are dropped when the person opts out, loses access, or they are a day old', async () => {
  await ok(await submit(), 201)
  await ok(await setEmail(advisor, false), 200)
  await ok(await setEmail(advisor, true), 200)
  await worker().runOnce()
  assert.equal((await deliveries())[0].status, 'skipped', 'opting in again does not bring it back')

  await ok(await sendBack(), 204)
  await sql("DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2", [projectId, partner])
  await sql("UPDATE p32.email_deliveries SET created_at = now() - INTERVAL '25 hours' WHERE user_id = $1", [student])
  await worker().runOnce()
  assert.deepEqual(outbox, [])
  assert.deepEqual((await deliveries()).slice(1).map(({ status }) => status).sort(), ['expired', 'skipped'])
})

test('the real sender signs in, names the system and sends everything to the test inbox', async () => {
  const seen = []
  const server = createServer((socket) => {
    let data = false
    let body = ''
    socket.write('220 fixture ESMTP\r\n')
    socket.setEncoding('utf8')
    let buffer = ''
    socket.on('data', (chunk) => {
      buffer += chunk
      for (let end; (end = buffer.indexOf('\r\n')) >= 0;) {
        const line = buffer.slice(0, end)
        buffer = buffer.slice(end + 2)
        if (data) {
          if (line === '.') { data = false; seen.push(body); socket.write('250 queued\r\n') } else body += line + '\n'
        } else if (/^EHLO/i.test(line)) socket.write('250-fixture\r\n250 AUTH PLAIN\r\n')
        else if (/^AUTH/i.test(line)) { seen.push(Buffer.from(line.split(' ')[2], 'base64').toString()); socket.write('235 ok\r\n') }
        else if (/^RCPT/i.test(line)) { seen.push(line); socket.write('250 ok\r\n') }
        else if (/^DATA/i.test(line)) { data = true; socket.write('354 go\r\n') }
        else if (/^QUIT/i.test(line)) socket.end('221 bye\r\n')
        else socket.write('250 ok\r\n')
      }
    })
    socket.on('error', () => {})
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const send = createMailSender({ host: '127.0.0.1', user: 'sender@example.test', password: 'fixture', testRecipient: 'inbox@example.test' },
      { port: server.address().port, secure: false, ignoreTLS: true })
    await ok(await submit(), 201)
    await createEmailWorker({ repository, sendMail: send, webOrigin }).runOnce()
  } finally { server.close() }
  assert.equal(seen[0], '\0sender@example.test\0fixture')
  assert.match(seen[1], /^RCPT TO:<inbox@example\.test>/)
  assert.equal(seen.length, 3)
  assert.equal(seen[2].includes(mail(advisor)), false)
  assert.match(seen[2], /^From: =\?UTF-8\?/m)
  assert.equal((await deliveries())[0].status, 'sent')
})

test('the migration keeps notification records and reverts cleanly when unused', async () => {
  await app.asOwner(() => assert.rejects(applyMigration(database, MIGRATION, 'down'), /notification/i))
  const empty = await createFixtureDatabase()
  try {
    const version = async () => (await empty.query("SELECT p32.current_privacy_notice() ->> 'version' AS version")).rows[0].version
    assert.equal(await version(), '0.5')
    await applyMigration(empty, LINE_MIGRATION, 'down')
    assert.equal(await version(), '0.4')
    assert.match(JSON.stringify((await empty.query('SELECT p32.current_privacy_notice() AS notice')).rows), /Gmail/)
    // ประกาศต้องบอกตรงกับสิ่งที่อีเมลบอกจริง และส่วนอื่นคงเดิม
    const notice = async () => (await empty.query('SELECT p32.current_privacy_notice() -> \'content\' AS content')).rows[0].content
    const latest = await notice()
    assert.match(JSON.stringify(latest), /ข้อความบอกประเภทงานและสิ่งที่ต้องทำ/)
    assert.doesNotMatch(JSON.stringify(latest), /บอกเพียงว่ามีรายการใหม่/)
    await applyMigration(empty, NOTICE_MIGRATION, 'down')
    assert.equal(await version(), '0.3')
    const former = await notice()
    assert.deepEqual(latest.sections.map((part, index) => JSON.stringify(part) === JSON.stringify(former.sections[index])),
      former.sections.map((part) => !/Gmail/.test(part.body)))
    await applyMigration(empty, WORK_EMAIL_MIGRATION, 'down')
    await applyMigration(empty, MIGRATION, 'down')
    assert.equal(await version(), '0.2')
    await applyMigration(empty, MIGRATION, 'up')
  } finally { await empty.close() }
})
