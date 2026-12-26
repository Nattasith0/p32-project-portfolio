import assert from 'node:assert/strict'
import { createHmac, randomBytes } from 'node:crypto'
import { after, before, beforeEach, test } from 'node:test'
import { createEmailWorker, createLineWorker } from '../../../src/modules/notifications/delivery-worker.js'
import { createLineClient } from '../../../src/modules/notifications/line-client.js'
import { createNotificationRepository } from '../../../src/modules/notifications/notification.repository.js'
import { createAdvisorReportRepository } from '../../../src/modules/reports/advisor-report.repository.js'
import { createReportSubmissionRepository } from '../../../src/modules/reports/report-submission.repository.js'
import { createLineSimulator, PEOPLE } from '../../line-simulator/simulator.mjs'
import { addUser, applyMigration, createFixtureDatabase, id } from './support/fixture-database.mjs'
import { startHttpApp, webOrigin } from './support/http-app.mjs'

// CFR-09.02 และช่องทาง LINE ตรวจผ่าน API จริง ฐานที่ลง migration ครบ และตัวจำลอง LINE ในเครื่อง ไม่ติดต่อ LINE จริง
const MIGRATION = '1794488400000_add-line-notifications.js'
const [advisor, student, partner, outsider] = [1, 2, 3, 4].map(id)
const [lineA, lineB, lineC] = PEOPLE.map((person) => person.id)
const course = id(50)
const pdf = Buffer.from('%PDF-1.4\nfixture\n%%EOF')
const channelSecret = randomBytes(16).toString('hex')
const accessToken = 'fixture-token'
let database, app, repository, simulator, lineClient, outbox, project = 100, projectId

const sql = (text, values) => app.asOwner(async (db) => (await db.query(text, values)).rows)
const settings = async (actor) => (await (await app.request('/api/v1/notification-settings', { actor })).json()).line
const setLine = (actor, enabled, options) => app.request('/api/v1/notification-settings/line', { actor, method: 'PUT', json: { enabled }, ...options })
const askCode = (actor, options) => app.request('/api/v1/notification-settings/line/link-code', { actor, method: 'POST', ...options })
const unlink = (actor, options) => app.request('/api/v1/notification-settings/line/link', { actor, method: 'DELETE', ...options })
const newCode = async (actor) => (await (await askCode(actor)).json()).code
const inbox = (person) => simulator.messages(person)
const work = () => createLineWorker({ repository, lineClient, webOrigin, logger: { error() {} } }).runOnce()
const makeDue = () => sql("UPDATE p32.email_deliveries SET next_attempt_at = now() - INTERVAL '1 second' WHERE status = 'pending'")
const deliveries = () => sql('SELECT user_id, channel, status FROM p32.email_deliveries WHERE project_id = $1 ORDER BY delivery_id', [projectId])
const ok = async (response, status) => assert.equal(response.status, status, await response.clone().text())
const submit = async () => ok(await app.request(`/api/v1/projects/${projectId}/report-rounds/1/versions`,
  { actor: student, method: 'POST', body: pdf, headers: { 'Content-Type': 'application/pdf' } }), 201)
const sendBack = async () => ok(await app.request(`/api/v1/advisor/reports/${projectId}/report-rounds/1/versions/1/request-changes`,
  { actor: advisor, method: 'POST', json: { feedback: 'ลับ ความเห็น' } }), 204)

// คำตอบในแชตส่งหลัง webhook ตอบแล้ว จึงรอจนข้อความเข้า
async function say(person, text) {
  const before = inbox(person).length
  assert.equal(await simulator.say(person, text), 200)
  for (let tries = 0; inbox(person).length === before; tries += 1) {
    assert.ok(tries < 200, 'no reply in the chat')
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  return inbox(person).at(-1)
}
async function link(actor, person) {
  assert.match(await say(person, await newCode(actor)), /^เชื่อมต่อแล้ว/)
}
const webhook = (body, signature) => fetch(app.baseUrl + '/api/v1/line/webhook', {
  method: 'POST', body, headers: { 'Content-Type': 'application/json', ...(signature === undefined ? {} : { 'x-line-signature': signature }) },
})
const sign = (body, secret = channelSecret) => createHmac('sha256', secret).update(body).digest('base64')

before(async () => {
  database = await createFixtureDatabase()
  for (const [user, role] of [[advisor, 'advisor'], [student, 'student'], [partner, 'student'], [outsider, 'advisor']]) await addUser(database, user, { roles: [role] })
  await database.query("INSERT INTO p32.course_offerings VALUES ($1, 'ENGSE212', 2569, '2')", [course])
  await database.query(`INSERT INTO p32.report_windows (course_offering_id, round_number, opens_at, closes_at, changed_by)
    VALUES ($1, 1, now() - INTERVAL '1 day', now() + INTERVAL '1 day', $2)`, [course, advisor])
  repository = createNotificationRepository(database)
  app = await startHttpApp(database, (db) => ({
    notificationRepository: repository,
    line: {
      mode: 'simulator', account: { id: 'ตัวจำลอง LINE', url: 'http://127.0.0.1:1/' }, channelSecret,
      // ตัวจำลองต้องรู้ที่อยู่ Backend ก่อนเริ่ม lineClient จึงสร้างทีหลัง
      client: { reply: (message) => lineClient.reply(message) },
    },
    advisorReportRepository: createAdvisorReportRepository(db), reportSubmissionRepository: createReportSubmissionRepository(db),
  }))
  simulator = createLineSimulator({ channelSecret, accessToken, webhookUrl: app.baseUrl + '/api/v1/line/webhook' })
  lineClient = createLineClient({ apiOrigin: await simulator.listen(), accessToken })
  for (const user of [advisor, student, partner, outsider]) await app.signIn(user)
})
beforeEach(async () => {
  outbox = []
  simulator.control.pushStatus = null
  project += 1
  projectId = id(project)
  for (const table of ['email_deliveries', 'line_link_codes', 'line_links', 'notification_settings']) await sql('DELETE FROM p32.' + table)
  await sql("INSERT INTO p32.projects VALUES ($1, $2, 'กลุ่มลับ ' || $3)", [projectId, course, String(project)])
  await sql("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'student'), ($1, $4, 'advisor')", [projectId, student, partner, advisor])
})
after(async () => { simulator?.close(); await app?.close(); await database?.close() })

test('CFR-09.02 sending the one-time code in the chat links that LINE account and starts the messages', async () => {
  assert.deepEqual(await settings(advisor), { linked: false, enabled: false, mode: 'simulator', account: { id: 'ตัวจำลอง LINE', url: 'http://127.0.0.1:1/' } })
  await submit()
  assert.deepEqual(await deliveries(), [], 'nobody opted in')

  const response = await askCode(advisor)
  await ok(response, 201)
  assert.match(response.headers.get('cache-control'), /no-store/)
  const { code, expiresAt } = await response.json()
  assert.match(code, /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/)
  const minutes = (new Date(expiresAt) - Date.now()) / 60000
  assert.ok(minutes > 9 && minutes <= 10.1)
  assert.equal((await settings(advisor)).linked, false, 'asking for a code is not enough')

  assert.match(await say(lineA, ` ${code.toLowerCase().replace('-', ' ')} `), /^เชื่อมต่อแล้ว/)
  const { linked, enabled } = await settings(advisor)
  assert.deepEqual({ linked, enabled }, { linked: true, enabled: true })
  assert.equal((await settings(student)).linked, false)

  await sendBack()
  await work()
  assert.equal(inbox(lineA).filter((text) => text.startsWith('[P32]')).length, 0, 'news for the students does not reach the advisor')
})

test('a code works once, expires, and a new one replaces the old one', async () => {
  const first = await newCode(advisor)
  const second = await newCode(advisor)
  assert.match(await say(lineA, first), /^รหัสไม่ถูกต้องหรือหมดอายุ/)
  assert.match(await say(lineA, second), /^เชื่อมต่อแล้ว/)
  assert.match(await say(lineB, second), /^รหัสไม่ถูกต้องหรือหมดอายุ/)
  const late = await newCode(student)
  await sql("UPDATE p32.line_link_codes SET expires_at = now() - INTERVAL '1 second'")
  assert.match(await say(lineB, late), /^รหัสไม่ถูกต้องหรือหมดอายุ/)
  assert.equal((await settings(student)).linked, false)
  // รหัสตัวจริงไม่อยู่ในฐานข้อมูล
  await newCode(student)
  const [{ size }] = await sql('SELECT octet_length(code_hash) AS size FROM p32.line_link_codes')
  assert.equal(size, 32)
})

test('one LINE account belongs to one P32 account, and other chat only gets directions', async () => {
  await link(advisor, lineA)
  const code = await newCode(student)
  assert.match(await say(lineA, code), /^บัญชี LINE นี้เชื่อมต่อกับบัญชีอื่น/)
  assert.equal((await settings(student)).linked, false)
  assert.match(await say(lineB, code), /^เชื่อมต่อแล้ว/, 'the refused code was not used up')
  assert.match(await say(lineC, 'สวัสดี'), /^กรุณาขอรหัสเชื่อมต่อ/)
  // เจ้าของเปลี่ยนไปใช้ LINE อีกบัญชีได้ และบัญชีเดิมหลุดทันที
  await link(advisor, lineC)
  assert.deepEqual((await sql('SELECT line_user_id FROM p32.line_links WHERE user_id = $1', [advisor])).map((row) => row.line_user_id), [lineC])
})

test('CFR-09.03 and 09.04 LINE carries the same events as email, each channel on its own', async () => {
  await link(advisor, lineA)
  await link(student, lineB)
  await ok(await app.request('/api/v1/notification-settings/email', { actor: advisor, method: 'PUT', json: { enabled: true } }), 200)
  await submit()
  assert.deepEqual(await deliveries(), [{ user_id: advisor, channel: 'email', status: 'pending' }, { user_id: advisor, channel: 'line', status: 'pending' }])
  await work()
  assert.deepEqual((await deliveries()).map((row) => row.status), ['pending', 'sent'], 'the LINE worker leaves email alone')
  assert.equal(inbox(lineA).at(-1), `[P32] มีรายงานความก้าวหน้ารอการตรวจ\nกรุณาเข้าสู่ระบบเพื่อตรวจและบันทึกผล\n${webOrigin}/advisor/reports`)
  await createEmailWorker({ repository, sendMail: async (message) => { outbox.push(message) }, webOrigin }).runOnce()
  assert.equal(outbox.length, 1)

  await sendBack()
  await work()
  assert.match(inbox(lineB).at(-1), /^\[P32\] รายงานความก้าวหน้ามีผลการพิจารณา\n/)
  assert.doesNotMatch(inbox(lineB).at(-1), /ลับ|ส่งกลับ|แก้ไข|00000000/)
})

test('CFR-09.01 the owner can pause LINE, disconnect it, and needs a link before turning it on', async () => {
  const refused = await setLine(advisor, true)
  await ok(refused, 409)
  assert.equal((await refused.json()).code, 'LINE_NOT_LINKED')
  await link(advisor, lineA)
  await submit()
  const paused = await (await setLine(advisor, false)).json()
  assert.deepEqual([paused.line.linked, paused.line.enabled], [true, false])
  await ok(await setLine(advisor, true), 200)
  const count = inbox(lineA).length
  await work()
  assert.equal(inbox(lineA).length, count, 'turning it back on does not bring the old message back')

  const gone = await (await unlink(advisor)).json()
  assert.deepEqual([gone.line.linked, gone.line.enabled], [false, false])
  assert.deepEqual(await sql('SELECT * FROM p32.line_links'), [], 'the LINE user id is deleted')
  await ok(await unlink(advisor), 200)
})

test('blocking the account in LINE deletes the link, but an old repeated event does not', async () => {
  await link(advisor, lineA)
  await submit()
  await simulator.sendEvent(lineA, { type: 'unfollow', timestamp: Date.now() - 3600000 })
  assert.equal((await settings(advisor)).linked, true)
  assert.equal(await simulator.setBlocked(lineA, true), 200)
  assert.equal((await settings(advisor)).linked, false)
  assert.equal((await deliveries())[0].status, 'skipped')
  await simulator.setBlocked(lineA, false)
  assert.equal((await settings(advisor)).linked, false)
})

test('only signed requests from LINE are read', async () => {
  const event = { mode: 'active', type: 'message', replyToken: 'x', timestamp: 1, source: { type: 'user', userId: lineA }, message: { type: 'text', text: await newCode(advisor) } }
  const body = JSON.stringify({ events: [event] })
  for (const signature of [undefined, '', 'nonsense', sign(body, 'other'), sign(body + ' '), createHmac('sha1', channelSecret).update(body).digest('base64')]) {
    assert.equal((await webhook(body, signature)).status, 401, String(signature))
  }
  assert.equal((await settings(advisor)).linked, false)
  for (const text of ['', 'not json', '{}', 'null', '{"events":1}']) assert.equal((await webhook(text, sign(text))).status, 400, text)
  assert.equal((await webhook('{"events":[]}', sign('{"events":[]}'))).status, 200, 'the check LINE makes when the address is saved')
  // กลุ่ม แชตที่ระบบอื่นดูแล และรหัสผู้ใช้ผิดรูปแบบ ไม่ผูกบัญชี
  for (const change of [{ source: { type: 'group', groupId: 'C1', userId: lineA } }, { mode: 'standby' }, { source: { type: 'user', userId: 'U1' } }, { type: 'sticker' }]) {
    const other = JSON.stringify({ events: [null, { ...event, ...change }] })
    assert.equal((await webhook(other, sign(other))).status, 200)
  }
  assert.equal((await settings(advisor)).linked, false)
})

test('the settings need a session, the right origin and a CSRF token, and only touch the own account', async () => {
  for (const call of [askCode, unlink]) {
    assert.equal((await call(undefined)).status, 401)
    assert.equal((await call(student, { headers: { 'X-CSRF-Token': '' } })).status, 403)
    assert.equal((await call(student, { headers: { Origin: 'https://other.example' } })).status, 403)
  }
  assert.equal((await setLine(student, false, { headers: { 'X-CSRF-Token': '' } })).status, 403)
  for (const json of [{}, { enabled: 'yes' }, { enabled: false, userId: advisor }]) assert.equal((await setLine(student, false, { json })).status, 400)
  await link(advisor, lineA)
  await ok(await unlink(student), 200)
  assert.equal((await settings(advisor)).linked, true)
  for (const table of ['line_links', 'line_link_codes']) await assert.rejects(database.query('SELECT * FROM p32.' + table), { code: '42501' })
  for (const call of ['p32.unlink_line(NULL)', "p32.delivery_address(NULL, 'line')", "p32.work_recipients(NULL, 'student', '')"]) {
    await assert.rejects(database.query('SELECT ' + call), { code: '42501' })
  }
})

test('CFR-09.08 and 09.09 a LINE failure keeps the report, is recorded, and is retried at most three times', async () => {
  await link(advisor, lineA)
  simulator.control.pushStatus = 500
  await submit()
  for (let round = 0; round < 6; round += 1) { await work(); await makeDue() }
  const attempts = await sql('SELECT attempt_number, error_code FROM p32.email_delivery_attempts ORDER BY attempt_number')
  assert.deepEqual(attempts, [1, 2, 3, 4].map((attempt_number) => ({ attempt_number, error_code: 'LINE_500' })))
  assert.equal((await deliveries())[0].status, 'failed')
  assert.equal((await sql('SELECT * FROM p32.report_versions WHERE project_id = $1', [projectId])).length, 1)
})

test('a request that LINE will never accept is not repeated', async () => {
  await link(advisor, lineA)
  simulator.control.pushStatus = 400
  await submit()
  for (let round = 0; round < 3; round += 1) { await work(); await makeDue() }
  assert.equal((await sql('SELECT * FROM p32.email_delivery_attempts')).length, 1)
  assert.equal((await deliveries())[0].status, 'failed')
})

test('a message sent just before the system stopped is not shown twice', async () => {
  await link(advisor, lineA)
  await submit()
  const [item] = await repository.claim('line', 5)
  await lineClient.push({ to: item.to, retryKey: item.retryKey, text: 'ข้อความเดียว' })
  const count = inbox(lineA).length
  await makeDue()
  await work()
  assert.equal(inbox(lineA).length, count)
  assert.equal((await deliveries())[0].status, 'sent')
})

test('without a LINE setting nothing can be linked and the webhook does not exist', async () => {
  const other = await createFixtureDatabase()
  await addUser(other, advisor, { roles: ['advisor'] })
  const plain = await startHttpApp(other, (db) => ({ notificationRepository: createNotificationRepository(db) }))
  try {
    await plain.signIn(advisor)
    const refused = await plain.request('/api/v1/notification-settings/line/link-code', { actor: advisor, method: 'POST' })
    assert.deepEqual([refused.status, (await refused.json()).code], [409, 'LINE_NOT_AVAILABLE'])
    assert.equal((await (await plain.request('/api/v1/notification-settings', { actor: advisor })).json()).line.mode, 'off')
    assert.equal((await plain.request('/api/v1/line/webhook', { method: 'POST', json: { events: [] } })).status, 404)
  } finally { await plain.close(); await other.close() }
})

test('the migration keeps LINE records and restores the email-only functions when unused', async () => {
  await link(advisor, lineA)
  await app.asOwner(() => assert.rejects(applyMigration(database, MIGRATION, 'down'), /LINE links/))
  const shape = async (db) => ({
    functions: (await db.query(`SELECT p.oid::regprocedure::text AS name, pg_get_function_result(p.oid) AS result, p.prosecdef, md5(p.prosrc) AS body,
      has_function_privilege('p32_app', p.oid, 'EXECUTE') AS app FROM pg_proc AS p WHERE p.pronamespace = 'p32'::regnamespace ORDER BY 1`)).rows,
    columns: (await db.query(`SELECT table_name, column_name, data_type, is_nullable, column_default FROM information_schema.columns
      WHERE table_schema = 'p32' ORDER BY 1, 2`)).rows,
    constraints: (await db.query("SELECT conrelid::regclass::text AS name, conname, pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE connamespace = 'p32'::regnamespace ORDER BY 1, 2")).rows,
    notice: (await db.query("SELECT p32.current_privacy_notice() - 'publishedAt' AS notice")).rows,
  })
  const former = await createFixtureDatabase({ before: (file) => file === MIGRATION })
  // หยุดก่อน migration ถัดไป เพื่อเทียบเฉพาะสิ่งที่ migration นี้เปลี่ยน
  const empty = await createFixtureDatabase({ before: (file) => file > MIGRATION })
  try {
    const latest = await shape(empty)
    const text = JSON.stringify(latest.notice)
    for (const phrase of ['ฉบับร่าง 0.5', 'ทางอีเมลและ LINE ไม่บังคับ', 'รหัสผู้ใช้ LINE ระหว่างที่คุณเชื่อมต่อ', 'ส่งผ่านบริการของ LINE']) assert.ok(text.includes(phrase), phrase)
    await applyMigration(empty, MIGRATION, 'down')
    assert.deepEqual(await shape(empty), await shape(former))
    await applyMigration(empty, MIGRATION, 'up')
    assert.deepEqual((await shape(empty)).functions, latest.functions)
  } finally { await empty.close(); await former.close() }
})
