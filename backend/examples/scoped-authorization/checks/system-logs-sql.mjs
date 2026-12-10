import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { addUser, applyMigration, createFixtureDatabase, id } from './support/fixture-database.mjs'

// Log ของผู้ดูแลระบบ: เขียนผ่านฟังก์ชันเท่านั้น อ่านได้เฉพาะ system_admin ที่ยังใช้งานได้
const [admin, student, manager, disabledAdmin] = [1, 2, 3, 4].map(id)
const [requestOne, requestTwo, requestThree] = [901, 902, 903].map(id)
let database

async function as(role, operation) {
  await database.exec('SET ROLE ' + role)
  try { return await operation() } finally { await database.exec('RESET ROLE') }
}
const app = (sql, values) => as('p32_app', async () => (await database.query(sql, values)).rows)
const list = async (kind, { actor = admin, from = null, to = null, account = null, requestId = null, before = null } = {}) =>
  (await app('SELECT p32.list_system_logs($1, $2, $3, $4, $5, $6, $7) AS value', [actor, kind, from, to, account, requestId, before]))[0].value
const login = (username, outcome, requestId = requestOne) =>
  app('SELECT p32.record_login_event($1, $2, $3)', [username, outcome, requestId])
const failure = (requestId, userId = null, path = '/api/v1/projects/:id/reports') =>
  app('SELECT p32.record_system_error($1, $2, $3, $4, $5, $6, $7)', [requestId, 'POST', path, 500, '23505', 'modules/x.js:1', userId])

before(async () => {
  database = await createFixtureDatabase()
  await applyMigration(database, '1793757955992_create-user-role-audit.js')
  await addUser(database, admin, { username: 'admin_demo', displayName: 'ผู้ดูแลระบบ', roles: ['system_admin'] })
  await addUser(database, student, { username: 'student_demo', displayName: 'นักศึกษา', roles: ['student'] })
  await addUser(database, manager, { username: 'manager_demo', roles: ['course_manager'] })
  await addUser(database, disabledAdmin, { username: 'old_admin', roles: ['system_admin'] })
  await database.query('UPDATE p32.users SET is_active = FALSE WHERE user_id = $1', [disabledAdmin])
})
after(async () => { await database?.close() })

test('login events keep the matched account only, never the typed name', async () => {
  await login('student_demo', 'success')
  await login('my-secret-typed-in-the-wrong-box', 'invalid_credentials', requestTwo)

  const { items } = await list('logins')
  assert.deepEqual(items.map((row) => [row.outcome, row.username]), [['invalid_credentials', null], ['success', 'student_demo']])
  assert.equal(items[1].requestId, requestOne)
  const stored = await database.query('SELECT * FROM p32.login_events')
  assert.equal(JSON.stringify(stored.rows).includes('my-secret-typed'), false)
  await assert.rejects(login('student_demo', 'anything_else'))
})

test('system errors are listed newest first and can be found by request id or account', async () => {
  await failure(requestOne, student)
  await failure(requestThree, null, '/api/v1/report-menu')

  assert.deepEqual((await list('errors')).items.map((row) => row.requestId), [requestThree, requestOne])
  const [found] = (await list('errors', { requestId: requestOne })).items
  assert.deepEqual(
    [found.method, found.path, found.status, found.errorCode, found.source, found.username],
    ['POST', '/api/v1/projects/:id/reports', 500, '23505', 'modules/x.js:1', 'student_demo'],
  )
  assert.deepEqual((await list('errors', { account: 'STUDENT' })).items.map((row) => row.requestId), [requestOne])
})

test('role changes show who changed which account and why', async () => {
  await database.query(
    `INSERT INTO p32.user_role_audit (target_user_id, role_code, action, actor_user_id, reason, request_id)
     VALUES ($1, 'advisor', 'assign', $2, 'มอบหมายภาคเรียนใหม่', $3)`, [student, admin, requestTwo])

  const [row] = (await list('roles')).items
  assert.deepEqual(
    [row.action, row.roleCode, row.username, row.actorUsername, row.reason],
    ['assign', 'advisor', 'student_demo', 'admin_demo', 'มอบหมายภาคเรียนใหม่'],
  )
  assert.equal((await list('roles', { account: 'admin_demo' })).items.length, 1, 'actor name also matches')
})

test('date filter uses the Thai calendar day', async () => {
  await database.query(`UPDATE p32.system_errors SET occurred_at = '2026-11-04T17:30:00Z' WHERE request_id = $1`, [requestOne])
  assert.deepEqual((await list('errors', { from: '2026-11-05', to: '2026-11-05' })).items.map((row) => row.requestId), [requestOne])
  assert.deepEqual((await list('errors', { to: '2026-11-04' })).items, [])
})

test('pages hold 50 rows and the cursor continues without gaps or repeats', async () => {
  await database.exec('DELETE FROM p32.login_events')
  await database.query(`INSERT INTO p32.login_events (occurred_at, user_id, outcome, request_id)
    SELECT '2026-12-01T00:00:00Z'::timestamptz + (n / 3) * interval '1 second', $1, 'success', $2 FROM generate_series(1, 60) AS n`,
  [student, requestOne])

  const first = await list('logins')
  assert.equal(first.items.length, 50)
  const second = await list('logins', { before: first.nextCursor })
  assert.equal(second.items.length, 10)
  assert.equal(second.nextCursor, null)
  assert.equal(new Set([...first.items, ...second.items].map((row) => row.key)).size, 60)
})

test('only an active system admin reads logs, and the app role cannot rewrite them', async () => {
  for (const actor of [student, manager, disabledAdmin]) assert.equal(await list('errors', { actor }), null)
  for (const sql of [
    'SELECT * FROM p32.login_events', 'DELETE FROM p32.login_events', "UPDATE p32.system_errors SET path = '/'",
    'DELETE FROM p32.system_errors',
    "INSERT INTO p32.login_events (outcome, request_id) VALUES ('success', gen_random_uuid())",
  ]) await assert.rejects(app(sql), /permission denied/, sql)
})

test('rollback refuses to drop recorded logs', async () => {
  await assert.rejects(applyMigration(database, '1794448800000_add-system-logs.js', 'down'), /Refusing/)
})
