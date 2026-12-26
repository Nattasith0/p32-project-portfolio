import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'
import { createSpecialCaseRepository } from '../../../src/modules/special-cases/special-case.repository.js'
import { addUser, applyMigration, createFixtureDatabase, id } from './support/fixture-database.mjs'
import { startHttpApp } from './support/http-app.mjs'

// FR-14.05–14.06 ตรวจผ่าน API จริงบนฐานที่ลง migration ครบ
const MIGRATION = '1794474000000_end-special-case-delegations.js'
const [advisor, outsider, student, manager, examiner, nextExaminer, both] = [1, 2, 3, 4, 5, 6, 7].map(id)
const course = id(50)
const pdf = Buffer.from('%PDF-1.4\nfixture\n%%EOF')
const file = () => new Blob([pdf], { type: 'application/pdf' })
let database, app, sequence = 100, project, request

const sql = (text, values) => app.asOwner(async (db) => (await db.query(text, values)).rows)
const base = '/api/v1/special-cases'
const path = () => `${base}/projects/${project}`
const assign = (username) => app.request(path() + '/recorder', { actor: manager, method: 'PUT', json: { username } })
const status = async (response, expected, label) => assert.equal((await response).status, expected, label)
const recorder = async () => (await (await app.request(path(), { actor: manager })).json()).recorder
const history = async () => (await sql('SELECT user_id, assigned_by FROM p32.special_case_delegations WHERE project_id = $1 ORDER BY event_id', [project]))
  .map((row) => [row.user_id, row.assigned_by])
const removeAdvisor = (user = advisor) => sql("DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2 AND relationship = 'advisor'", [project, user])
const addAdvisor = (user = advisor) => sql("INSERT INTO p32.project_participants VALUES ($1, $2, 'advisor')", [project, user])
const createCase = (actor, caseId) => app.request(path(), { actor, method: 'POST', form: { caseId, kind: 'other', reason: 'เหตุผลสมมติ', pdf: file() } })
const decide = (actor, caseId) => app.request(`${base}/${caseId}/decision`, { actor, method: 'POST', form: { outcome: 'declined', authority: 'ผู้มีอำนาจสมมติ', note: 'ตามเอกสาร', pdf: file() } })
const schedule = async (expected, chair, advising = advisor) => {
  const committee = [['chair', 'ประธานสมมติ', chair], ['member', 'กรรมการสมมติ 1'], ['member', 'กรรมการสมมติ 2'], ['advisor', 'ที่ปรึกษาสมมติ', advising]]
    .map(([role, name, username]) => ({ role, name, username, affiliation: 'internal_program' }))
  const { rows: [{ outcome }] } = await database.query(
    "SELECT p32.save_exam_schedule($1, $2, $3, DATE '2027-01-20', TIME '09:00', 'ห้องสมมติ', $4::jsonb, $5) AS outcome",
    [manager, request, expected, JSON.stringify(committee), pdf])
  assert.equal(outcome, 'saved')
}
const assertNoAccess = async (user, caseId) => {
  await status(app.request(path(), { actor: user }), 404, 'project page')
  await status(app.request(`${base}/${caseId}/pdf/case`, { actor: user }), 404, 'evidence by direct URL')
  await status(createCase(user, id(sequence * 10 + 9)), 404, 'new case')
  await status(decide(user, caseId), 404, 'decision')
  assert.deepEqual((await (await app.request(base + '/projects', { actor: user })).json()).projects.map((item) => item.projectId).filter((value) => value === project), [])
}

before(async () => {
  database = await createFixtureDatabase()
  for (const [user, ...roles] of [[advisor, 'advisor'], [outsider, 'advisor', 'examiner'], [student, 'student'], [manager, 'course_manager'],
    [examiner, 'examiner'], [nextExaminer, 'examiner'], [both, 'advisor', 'examiner']]) await addUser(database, user, { roles })
  await database.query("INSERT INTO p32.course_offerings VALUES ($1, 'ENGSE212', 2569, '2')", [course])
  await database.query('INSERT INTO p32.course_manager_assignments VALUES ($1, $2)', [course, manager])
  app = await startHttpApp(database, (db) => ({
    specialCaseRepository: createSpecialCaseRepository(db),
  }))
  for (const user of [advisor, outsider, student, manager, examiner, nextExaminer, both]) await app.signIn(user)
})
beforeEach(async () => {
  project = id(++sequence)
  await sql("INSERT INTO p32.projects VALUES ($1, $2, $3)", [project, course, 'G' + sequence])
  await sql("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'advisor')", [project, student, advisor]);
  [{ request_id: request }] = await sql(`INSERT INTO p32.exam_requests (project_id, title, submitted_by, form_pdf, manuscript_pdf, supporting_pdf)
    VALUES ($1, 'สมมติ', $2, $3, $3, $3) RETURNING request_id`, [project, student, pdf])
  await sql("INSERT INTO p32.exam_document_reviews (request_id, outcome, note, recorded_by) VALUES ($1, 'documents_complete', 'ครบ', $2)", [request, manager])
  await sql(`INSERT INTO p32.exam_eligibility_decisions (request_id, outcome, authority, note, recorded_by, evidence_pdf)
    VALUES ($1, 'eligible', 'สมมติ', 'มีสิทธิ์', $2, $3)`, [request, manager, pdf])
})
after(async () => { await app?.close(); await database?.close() })

test('FR-14.05 only an advisor or current examiner of the same project can be the recorder', async () => {
  await status(assign(outsider), 400, 'has both roles but is not in the project')
  await status(assign(examiner), 400, 'examiner before the committee is set')
  assert.deepEqual(await history(), [])
  await schedule(0, examiner)
  await status(assign(examiner), 204)
  await status(assign(nextExaminer), 400)
  assert.equal(await recorder(), examiner)
  await status(assign(advisor), 204)
  await schedule(1, nextExaminer)
  await status(assign(examiner), 400, 'only in an older committee')
  assert.equal(await recorder(), advisor)
})

test('FR-14.06 removing the advisor ends the delegation, keeps the records, and it does not return', async () => {
  const caseId = id(sequence * 10)
  await status(assign(advisor), 204)
  await status(createCase(advisor, caseId), 201)
  await removeAdvisor()
  await assertNoAccess(advisor, caseId)
  assert.equal(await recorder(), null)
  assert.deepEqual(await history(), [[advisor, manager], [null, null]], 'the end is recorded without a person')
  const { cases } = await (await app.request(path(), { actor: manager })).json()
  assert.deepEqual(cases.map((item) => [item.caseId, item.recordedBy]), [[caseId, advisor]])

  await addAdvisor()
  await assertNoAccess(advisor, caseId)
  await status(assign(advisor), 204, 'the course manager can assign again')
  await status(decide(advisor, caseId), 204)
})

test('FR-14.06 a new exam committee ends the delegation of the examiner who left', async () => {
  const caseId = id(sequence * 10)
  await schedule(0, examiner)
  await status(assign(examiner), 204)
  await status(createCase(examiner, caseId), 201)
  await schedule(1, examiner)
  assert.equal(await recorder(), examiner, 'a new revision with the same person changes nothing')
  await schedule(2, nextExaminer)
  await assertNoAccess(examiner, caseId)
  await schedule(3, examiner)
  await assertNoAccess(examiner, caseId)
  assert.deepEqual(await history(), [[examiner, manager], [null, null]])
})

test('FR-14.06 the delegation stays while the person still has another place in the project', async () => {
  await schedule(0, both)
  await status(assign(both), 204)
  await addAdvisor(both)
  await schedule(1, examiner)
  assert.equal(await recorder(), both, 'left the committee but is an advisor')
  await removeAdvisor(both)
  assert.equal(await recorder(), null)
  assert.deepEqual(await history(), [[both, manager], [null, null]])
})

test('FR-14.06 losing the role ends it, other projects and other people are untouched', async () => {
  await status(assign(advisor), 204)
  await removeAdvisor(outsider)
  await sql("DELETE FROM p32.user_roles WHERE user_id = $1 AND role_code = 'examiner'", [nextExaminer])
  assert.equal(await recorder(), advisor)
  const first = project
  project = id(++sequence)
  await sql("INSERT INTO p32.projects VALUES ($1, $2, $3)", [project, course, 'G' + sequence])
  await addAdvisor()
  await status(assign(advisor), 204)
  await removeAdvisor()
  assert.equal(await recorder(), null)
  project = first
  assert.equal(await recorder(), advisor, 'the other project keeps its recorder')

  await sql("DELETE FROM p32.user_roles WHERE user_id = $1 AND role_code = 'advisor'", [advisor])
  await sql("INSERT INTO p32.user_roles (user_id, role_code, assigned_by) VALUES ($1, 'advisor', $1)", [advisor])
  assert.equal(await recorder(), null)
  assert.deepEqual(await history(), [[advisor, manager], [null, null]])
})

test('FR-14.06 replacing the member list with the same advisor in one transaction keeps the delegation', async () => {
  await status(assign(advisor), 204)
  await app.asOwner((db) => db.transaction(async (tx) => {
    await tx.query("DELETE FROM p32.project_participants WHERE project_id = $1 AND relationship = 'advisor'", [project])
    await tx.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'advisor')", [project, advisor])
  }))
  assert.equal(await recorder(), advisor)
  assert.deepEqual(await history(), [[advisor, manager]])
})

test('FR-14.06 the app role cannot run the internal functions, and the migration refuses to drop ended delegations', async () => {
  await assert.rejects(database.query('SELECT p32.end_special_case_delegations($1, NULL)', [project]), { code: '42501' })
  await assert.rejects(database.query('SELECT p32.is_special_case_candidate($1, $2)', [advisor, project]), { code: '42501' })
  await app.asOwner((db) => assert.rejects(applyMigration(db, MIGRATION, 'down'), /Preserve them/))
})

test('FR-14.06 upgrading ends only delegations whose holder already left, and rolls back when nothing ended', async () => {
  const old = await createFixtureDatabase({ before: (name) => name >= MIGRATION })
  try {
    for (const [user, role] of [[advisor, 'advisor'], [outsider, 'advisor'], [manager, 'course_manager']]) await addUser(old, user, { roles: [role] })
    await old.query("INSERT INTO p32.course_offerings VALUES ($1, 'ENGSE212', 2569, '2')", [course])
    await old.query('INSERT INTO p32.course_manager_assignments VALUES ($1, $2)', [course, manager])
    await old.query("INSERT INTO p32.projects VALUES ($1, $3, 'A'), ($2, $3, 'B')", [id(1), id(2), course])
    await old.query("INSERT INTO p32.project_participants VALUES ($1, $3, 'advisor'), ($2, $3, 'advisor')", [id(1), id(2), advisor])
    const set = async (target, user) => (await old.query('SELECT p32.set_special_case_recorder($1, $2, $3) AS value', [manager, target, user])).rows[0].value
    assert.equal(await set(id(1), advisor), 'saved')
    await applyMigration(old, MIGRATION)
    await applyMigration(old, MIGRATION, 'down')
    assert.equal(await set(id(2), outsider), 'saved', 'the old rule is back after down')
    await applyMigration(old, MIGRATION)
    assert.deepEqual((await old.query('SELECT project_id, user_id, assigned_by FROM p32.special_case_delegations ORDER BY event_id')).rows, [
      { project_id: id(1), user_id: advisor, assigned_by: manager }, { project_id: id(2), user_id: outsider, assigned_by: manager },
      { project_id: id(2), user_id: null, assigned_by: null },
    ])
  } finally { await old.close() }
})
