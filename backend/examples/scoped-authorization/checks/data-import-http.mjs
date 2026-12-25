import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'
import { createDataImportRepository } from '../../../src/modules/imports/data-import.repository.js'
import { createReportSubmissionRepository } from '../../../src/modules/reports/report-submission.repository.js'
import { createSpecialCaseRepository } from '../../../src/modules/special-cases/special-case.repository.js'
import { addUser, applyMigration, createFixtureDatabase, id } from './support/fixture-database.mjs'
import { startHttpApp } from './support/http-app.mjs'

// FR-01.01–01.07, BRL-01: รับแพ็ก IF01/IF02 ตามซองกลางรุ่น 1.0 เข้าเป็นรายวิชาและโครงงานจริง ผ่าน API จริง
const MIGRATION = '1794477600000_add-data-imports.js'
const [admin, manager, otherManager, studentA, studentB, advisorA, advisorB, both] = [1, 2, 3, 4, 5, 6, 7, 8].map(id)
const [course, otherCourse, nextTerm] = [50, 51, 52].map(id)
const PROJECTS = '/api/v1/course-manager/imports'
const REFERENCE = '/api/v1/admin/reference-imports'
let database, app, sequence = 0, tag

const sql = (text, values) => app.asOwner(async (db) => (await db.query(text, values)).rows)
const count = async (table) => (await sql(`SELECT count(*)::int AS n FROM p32.${table}`))[0].n
const envelope = (interfaceId, records, extra = {}) => ({
  schema_version: '1.0', interface_id: interfaceId, source_system: interfaceId === 'IF01' ? 'P1P2' : 'P31', target_system: 'P32',
  batch_id: `B-${tag}-${++sequence}`, exported_at: '2026-12-25T03:00:00Z', period: { academic_year_id: 'AY2569', term_id: '2' },
  records, attachments: [], ...extra,
})
// ชื่อช่องตามไฟล์ตัวอย่าง IF02 ของเอกสารกลาง
const project = (data = {}, version = 1, record = `R-${tag}`) => ({
  source_record_id: record, source_record_version: version,
  data: { approved_project_id: `PRJ-${tag}`, approval_status: 'approved', proposal_version: 2, member_refs: [`S1-${tag}`], advisor_ref: `T1-${tag}`, ...data },
})
const offering = (data = {}, version = 1, record = `O-${tag}`) => ({
  source_record_id: record, source_record_version: version,
  data: { programme_id: 'DEMO-SE', reference_version: '1', academic_year_id: 'AY2569', course_offering_id: `OFF-${tag}`, course_code: `C${tag}`, ...data },
})
const post = (path, json, actor = manager) => app.request(path, { actor, method: 'POST', json })
async function preview(batch, options = {}, { actor = manager, base = PROJECTS } = {}) {
  const response = await post(base + '/preview', { batch, ...options }, actor)
  assert.equal(response.status, 200, await response.clone().text())
  return response.json()
}
async function confirm(batch, options = {}, context = {}) {
  const { fingerprint } = await preview(batch, options, context)
  return post((context.base ?? PROJECTS) + '/confirm', { batch, ...options, fingerprint }, context.actor ?? manager)
}
const accept = async (batch, options = { courseOfferingId: course }, context) => {
  const response = await confirm(batch, options, context)
  assert.equal(response.status, 201, await response.clone().text())
  return response.json()
}
const issues = async (batch, options = { courseOfferingId: course }, context) => (await preview(batch, options, context)).rows.map((row) => row.issues)
const asAdmin = { actor: admin, base: REFERENCE }
const expectError = async (response, status, code) => {
  response = await response
  const body = await response.json()
  assert.deepEqual([response.status, body.code], [status, code])
  return body
}
const imported = async (ref = `PRJ-${tag}`) => (await sql(`SELECT project.project_id, project.group_label, project.course_offering_id
  FROM p32.project_sources AS source JOIN p32.projects AS project USING (project_id) WHERE source.project_ref = $1`, [ref]))[0]
const places = async (projectId) => (await sql('SELECT user_id, relationship FROM p32.project_participants WHERE project_id = $1 ORDER BY relationship, user_id', [projectId]))
  .map((row) => [row.relationship, row.user_id])
const people = async (actor = manager, base = PROJECTS, query = '') => (await app.request(base + '/people' + query, { actor })).json()
const personId = async (ref) => (await sql('SELECT person_ref_id FROM p32.person_refs WHERE ref = $1', [ref]))[0]?.person_ref_id
const link = async (ref, username, { actor = manager, base = PROJECTS, reason } = {}) =>
  app.request(`${base}/people/${await personId(ref)}`, { actor, method: 'PUT', json: { username, ...(reason === undefined ? {} : { reason }) } })
const status = async (response, expected, label) => assert.equal((await response).status, expected, label)
const myProjects = async (actor) => (await (await app.request('/api/v1/projects', { actor })).json()).projects.map((item) => item.projectId)

before(async () => {
  database = await createFixtureDatabase()
  for (const [user, ...roles] of [[admin, 'system_admin'], [manager, 'course_manager'], [otherManager, 'course_manager'], [studentA, 'student'],
    [studentB, 'student'], [advisorA, 'advisor'], [advisorB, 'advisor'], [both, 'course_manager', 'advisor', 'system_admin']]) await addUser(database, user, { roles })
  await database.query(`INSERT INTO p32.course_offerings VALUES ($1, 'ENGSE212', 2569, '2'), ($2, 'ENGSE999', 2569, '2'), ($3, 'ENGSE212', 2570, '1')`, [course, otherCourse, nextTerm])
  await database.query('INSERT INTO p32.course_manager_assignments VALUES ($1, $4), ($3, $4), ($2, $5), ($1, $6)', [course, otherCourse, nextTerm, manager, otherManager, both])
  app = await startHttpApp(database, (db) => ({
    dataImportRepository: createDataImportRepository(db),
    reportSubmissionRepository: createReportSubmissionRepository(db),
    specialCaseRepository: createSpecialCaseRepository(db),
  }))
  for (const user of [admin, manager, otherManager, studentA, studentB, advisorA, advisorB, both]) await app.signIn(user)
})
beforeEach(async () => {
  tag = `T${++sequence}`
  // บัญชีหนึ่งผูกได้รหัสเดียว แต่ละเทสต์จึงเริ่มจากบัญชีว่าง
  await sql('DELETE FROM p32.person_ref_events')
  await sql('UPDATE p32.person_refs SET user_id = NULL')
  await sql('DELETE FROM p32.project_participants')
})
after(async () => { await app?.close(); await database?.close() })

test('FR-01.01 preview shows what will happen and writes nothing; confirming creates the project once', async () => {
  const batch = envelope('IF02', [project({ title: 'ระบบสมมติ', approval_date: '2026-11-20', approved_document_ref: 'DOC-1' })])
  const before = await count('projects')
  const seen = await preview(batch, { courseOfferingId: course })
  assert.equal(seen.canConfirm, true)
  assert.deepEqual(seen.rows.map((row) => [row.status, row.target, row.title, row.course.courseCode, row.issues]), [['new', `PRJ-${tag}`, 'ระบบสมมติ', 'ENGSE212', []]])
  assert.equal(await count('projects'), before)

  const first = await accept(batch)
  assert.match(first.receiptId, /^[0-9a-f-]{36}$/)
  assert.equal(first.replayed, false)
  const saved = await imported()
  assert.deepEqual([saved.group_label, saved.course_offering_id], [`PRJ-${tag} · ระบบสมมติ`, course])
  assert.equal(await count('projects'), before + 1)

  // ส่งแพ็กเดิมซ้ำได้ใบรับเดิม ข้อมูลไม่เพิ่ม
  const again = await confirm(batch, { courseOfferingId: course })
  assert.equal(again.status, 200)
  assert.deepEqual(await again.json(), { receiptId: first.receiptId, replayed: true })
  assert.equal((await preview(batch, { courseOfferingId: course })).receiptId, first.receiptId)
  assert.equal(await count('projects'), before + 1)
})

test('the shared IF02 sample without title or course is accepted once the manager picks the course', async () => {
  const batch = envelope('IF02', [project()])
  const waiting = await preview(batch)
  assert.deepEqual([waiting.canConfirm, waiting.rows[0].status, waiting.rows[0].issues], [false, 'pending', ['COURSE_REQUIRED']])
  await expectError(post(PROJECTS + '/confirm', { batch, fingerprint: waiting.fingerprint }), 409, 'IMPORT_NOT_READY')
  await accept(batch)
  assert.equal((await imported()).group_label, `PRJ-${tag}`)
})

test('FR-01.02 one bad record blocks the whole pack and every problem is named', async () => {
  const bad = [
    [{ approval_status: 'pending' }, 'PROJECT_NOT_APPROVED'], [{ approved_project_id: 'มีช่องว่าง x' }, 'INVALID_PROJECT_ID'],
    [{ member_refs: [] }, 'INVALID_MEMBERS'], [{ member_refs: ['A', 'A'] }, 'INVALID_MEMBERS'], [{ member_refs: 'A' }, 'INVALID_MEMBERS'],
    [{ advisor_ref: null }, 'INVALID_ADVISOR'], [{ proposal_version: 0 }, 'INVALID_PROPOSAL_VERSION'], [{ approval_date: '2026-02-30' }, 'INVALID_APPROVAL_DATE'],
    [{ title: 'ก\0ข' }, 'INVALID_TITLE'], [{ title: 'ก'.repeat(301) }, 'INVALID_TITLE'], [{ course_offering_id: '' }, 'INVALID_COURSE_REF'],
    [{ approved_document_ref: 5 }, 'INVALID_DOCUMENT_REF'],
  ].map(([data, code], index) => [project({ approved_project_id: `P${index}-${tag}`, ...data }, 1, `R${index}-${tag}`), code])
  const batch = envelope('IF02', [project(), ...bad.map(([record]) => record), { source_record_id: 'x y', source_record_version: 1.5, data: [] }])
  const before = await count('import_records')
  const seen = await preview(batch, { courseOfferingId: course })
  assert.equal(seen.canConfirm, false)
  assert.deepEqual(seen.rows.map((row) => row.issues), [[], ...bad.map(([, code]) => [code]), ['INVALID_RECORD']])
  await expectError(post(PROJECTS + '/confirm', { batch, courseOfferingId: course, fingerprint: seen.fingerprint }), 409, 'IMPORT_NOT_READY')
  assert.equal(await imported(), undefined)
  assert.equal(await count('import_records'), before)

  const twice = envelope('IF02', [project(), project({}, 2), project({}, 1, `other-${tag}`)])
  assert.deepEqual(await issues(twice), [['DUPLICATE_RECORD', 'DUPLICATE_TARGET'], ['DUPLICATE_RECORD', 'DUPLICATE_TARGET'], ['DUPLICATE_TARGET']])
})

test('CFR-01.05 the envelope is checked before any record', async () => {
  const good = envelope('IF02', [project()])
  for (const [extra, field] of [
    [{ schema_version: 'mock-v1' }, 'schema_version'], [{ source_system: 'P1P2' }, 'source_system'], [{ target_system: 'P4' }, 'target_system'],
    [{ batch_id: '' }, 'batch_id'], [{ exported_at: 'เมื่อวาน' }, 'exported_at'], [{ period: { academic_year_id: '25', term_id: '2' } }, 'period'],
    [{ records: [] }, 'records'], [{ attachments: null }, 'attachments'], [{ interface_id: 'IF01', source_system: 'P1P2' }, 'interface_id'],
  ]) {
    const body = await expectError(post(PROJECTS + '/preview', { batch: { ...good, ...extra } }), 422, 'INVALID_IMPORT_PACK')
    assert.ok(body.message.includes(field), `${field}: ${body.message}`)
  }
  await expectError(post(PROJECTS + '/preview', { batch: { ...good, records: Array(5001).fill(project()) } }), 422, 'INVALID_IMPORT_PACK')
  await expectError(post(PROJECTS + '/preview', { batch: good, courseOfferingId: 'x' }), 400, 'INVALID_IMPORT_REQUEST')
  assert.equal((await preview({ ...good, attachments: [{ name: 'a.pdf' }] })).ignoredAttachments, 1)
})

test('FR-01.03 and FR-01.07 the same version is kept once and different content is a conflict', async () => {
  const batch = envelope('IF02', [project({ title: 'เดิม' })])
  await accept(batch)
  const other = envelope('IF02', [project({ title: 'เดิม' })])
  const same = await preview(other, { courseOfferingId: course })
  assert.deepEqual([same.canConfirm, same.rows[0].status], [false, 'same'])
  assert.deepEqual(await issues(envelope('IF02', [project({ title: 'ต่าง' })])), [['RECORD_VERSION_CONFLICT']])
  await expectError(post(PROJECTS + '/preview', { batch: { ...batch, records: [project({ title: 'ต่าง' })] }, courseOfferingId: course }), 409, 'BATCH_CONFLICT')
  assert.equal((await imported()).group_label, `PRJ-${tag} · เดิม`)
  // รายการเดิมปนกับรายการใหม่ได้ รายการเดิมไม่ถูกบันทึกซ้ำ
  const before = await count('import_records')
  await accept(envelope('IF02', [project({ title: 'เดิม' }), project({ approved_project_id: `PRJ2-${tag}` }, 1, `R2-${tag}`)]))
  assert.equal(await count('import_records'), before + 1)
})

test('FR-01.04 a new version updates the same project, shows the changes and keeps every version', async () => {
  await accept(envelope('IF02', [project({ title: 'ชื่อเดิม', member_refs: [`S1-${tag}`, `S2-${tag}`], approval_date: '2026-11-01' })]))
  const { project_id: projectId } = await imported()
  await status(link(`S1-${tag}`, studentA), 204)
  await status(link(`S2-${tag}`, studentB), 204)
  await status(link(`T1-${tag}`, advisorA), 204)
  assert.deepEqual(await places(projectId), [['advisor', advisorA], ['student', studentA], ['student', studentB]])
  await status(app.request(`/api/v1/special-cases/projects/${projectId}/recorder`, { actor: manager, method: 'PUT', json: { username: advisorA } }), 204)

  const next = envelope('IF02', [project({ title: 'ชื่อใหม่', proposal_version: 3, member_refs: [`S1-${tag}`, `S3-${tag}`], advisor_ref: `T2-${tag}` }, 2)])
  // รุ่นใหม่อยู่ในรายวิชาเดิมเอง ไม่ต้องเลือกซ้ำ
  const seen = await preview(next)
  assert.deepEqual([seen.rows[0].status, seen.rows[0].changes], ['update', {
    title: { from: 'ชื่อเดิม', to: 'ชื่อใหม่' }, advisor: { from: `T1-${tag}`, to: `T2-${tag}` }, added: [`S3-${tag}`], removed: [`S2-${tag}`],
  }])
  await accept(next, {})
  const saved = await imported()
  assert.deepEqual([saved.project_id, saved.group_label], [projectId, `PRJ-${tag} · ชื่อใหม่`])
  assert.deepEqual(await places(projectId), [['student', studentA]], 'people who left lose access at once')
  assert.deepEqual(await myProjects(studentB), [])
  assert.deepEqual(await myProjects(studentA), [projectId])
  // FR-14.06: ที่ปรึกษาออกแล้วการมอบหมายสิ้นสุด
  const cases = await (await app.request(`/api/v1/special-cases/projects/${projectId}`, { actor: manager })).json()
  assert.equal(cases.recorder, null)
  const versions = await sql("SELECT source_record_version AS v, data->>'title' AS title FROM p32.import_records WHERE source_record_id = $1 ORDER BY 1", [`R-${tag}`])
  assert.deepEqual(versions, [{ v: 1, title: 'ชื่อเดิม' }, { v: 2, title: 'ชื่อใหม่' }])
  // ช่องที่รุ่นใหม่ไม่ส่งมา คงค่าที่เคยรับ
  assert.equal((await sql('SELECT approval_date::text AS d FROM p32.project_sources WHERE project_id = $1', [projectId]))[0].d, '2026-11-01')

  assert.deepEqual(await issues(envelope('IF02', [project({ title: 'ชื่อเดิม', member_refs: [`S1-${tag}`, `S2-${tag}`], approval_date: '2026-11-01' })]), {}), [[]], 'the old version is still known')
  await accept(envelope('IF02', [project({ title: 'รุ่น 5' }, 5)]), {})
  assert.deepEqual(await issues(envelope('IF02', [project({ title: 'รุ่น 4' }, 4)]), {}), [['RECORD_VERSION_OUTDATED']])
})

test('BRL-01 identities cannot be swapped and a project cannot move to another course', async () => {
  await accept(envelope('IF02', [project()]))
  assert.deepEqual(await issues(envelope('IF02', [project({}, 1, `new-${tag}`)])), [['PROJECT_ID_CONFLICT']])
  assert.deepEqual(await issues(envelope('IF02', [project({ approved_project_id: `X-${tag}` }, 2)])), [['PROJECT_ID_CONFLICT']])
  await accept(envelope('IF01', [offering()]), { managers: { [`OFF-${tag}`]: manager } }, asAdmin)
  assert.deepEqual(await issues(envelope('IF02', [project({ course_offering_id: `OFF-${tag}` }, 2)])), [['PROJECT_COURSE_CHANGED']])
  await sql('INSERT INTO p32.projects (course_offering_id, group_label) VALUES ($1, $2)', [course, `M-${tag} · มีอยู่แล้ว`])
  assert.deepEqual(await issues(envelope('IF02', [project({ approved_project_id: `M-${tag}`, title: 'มีอยู่แล้ว' }, 1, `M-${tag}`)])), [['PROJECT_NAME_TAKEN']])
  const later = { period: { academic_year_id: 'AY2570', term_id: '1' } }
  assert.deepEqual(await issues(envelope('IF02', [project({}, 2)], later), {}), [['COURSE_PERIOD_MISMATCH']])
  assert.deepEqual(await issues(envelope('IF02', [project({ approved_project_id: `Y-${tag}` }, 1, `Y-${tag}`)])), [[]])
  assert.deepEqual(await issues(envelope('IF02', [project({ approved_project_id: `Y-${tag}` }, 1, `Y-${tag}`)], later)), [['COURSE_PERIOD_MISMATCH']])
})

test('only the manager of the course can import or see its projects', async () => {
  const batch = envelope('IF02', [project({ title: 'ลับ' })])
  assert.deepEqual(await issues(batch, { courseOfferingId: course }, { actor: otherManager }), [['NOT_COURSE_MANAGER']])
  assert.deepEqual(await issues(batch, { courseOfferingId: id(999) }), [['NOT_COURSE_MANAGER']])
  await accept(batch)
  const update = await preview(envelope('IF02', [project({ title: 'แก้' }, 2)]), {}, { actor: otherManager })
  assert.deepEqual([update.rows[0].issues, update.rows[0].changes, update.rows[0].course], [['NOT_COURSE_MANAGER'], null, null])
  assert.ok(!JSON.stringify(update).includes('ลับ'))
  assert.ok(!JSON.stringify(await people(otherManager)).includes(tag))
  await status(link(`S1-${tag}`, studentA, { actor: otherManager }), 404)

  for (const actor of [studentA, advisorA, admin]) {
    await expectError(post(PROJECTS + '/preview', { batch }, actor), 403, 'FORBIDDEN')
    await status(app.request(PROJECTS + '/people', { actor }), 403)
  }
  for (const actor of [studentA, manager]) await status(app.request(REFERENCE + '/people', { actor }), 403)
  await status(app.request(PROJECTS, {}), 401)
  await status(app.request(PROJECTS + '/preview', { actor: manager, method: 'POST', json: { batch }, headers: { 'X-CSRF-Token': 'x' } }), 403)
  await status(app.request(PROJECTS + '/preview', { actor: manager, method: 'POST', json: { batch }, headers: { Origin: 'http://evil.test' } }), 403)
  assert.deepEqual((await (await app.request(PROJECTS, { actor: otherManager })).json()).offerings.map((item) => item.courseOfferingId), [otherCourse])

  // ถอนการดูแลระหว่างตรวจกับยืนยัน: ยืนยันไม่ได้
  const next = envelope('IF02', [project({ title: 'หลังถอน' }, 2)])
  const { fingerprint } = await preview(next)
  await sql('DELETE FROM p32.course_manager_assignments WHERE user_id = $1 AND course_offering_id = $2', [manager, course])
  try {
    await expectError(post(PROJECTS + '/confirm', { batch: next, fingerprint }), 409, 'PREVIEW_CHANGED')
  } finally { await sql('INSERT INTO p32.course_manager_assignments VALUES ($1, $2)', [course, manager]) }
  assert.equal((await imported()).group_label, `PRJ-${tag} · ลับ`)
})

test('D1 a person without an account keeps waiting and gets access when linked', async () => {
  await accept(envelope('IF02', [project({ member_refs: [`S1-${tag}`, `S2-${tag}`] })]))
  const { project_id: projectId } = await imported()
  assert.deepEqual(await places(projectId), [])
  const waiting = (await people()).people.filter((item) => item.ref.endsWith(tag))
  assert.deepEqual(waiting.map((item) => [item.kind, item.ref, item.account, item.canLink]),
    [['staff', `T1-${tag}`, null, true], ['student', `S1-${tag}`, null, true], ['student', `S2-${tag}`, null, true]])
  assert.deepEqual(waiting[0].projects, [`PRJ-${tag}`])

  await expectError(link(`S1-${tag}`, 'nobody'), 400, 'ACCOUNT_NOT_USABLE')
  await expectError(link(`S1-${tag}`, advisorA), 400, 'ACCOUNT_NOT_USABLE')
  await expectError(link(`T1-${tag}`, studentA), 400, 'ACCOUNT_NOT_USABLE')
  await sql('UPDATE p32.users SET is_active = FALSE WHERE user_id = $1', [studentA])
  await expectError(link(`S1-${tag}`, studentA), 400, 'ACCOUNT_NOT_USABLE')
  await sql('UPDATE p32.users SET is_active = TRUE WHERE user_id = $1', [studentA])
  assert.deepEqual(await myProjects(studentA), [])
  await status(link(`S1-${tag}`, studentA), 204)
  assert.deepEqual(await myProjects(studentA), [projectId])
  await expectError(link(`S2-${tag}`, studentA), 409, 'ACCOUNT_ALREADY_LINKED')

  // โครงงานใหม่ที่ใช้รหัสเดิม ได้สิทธิ์ทันทีโดยไม่ต้องจับคู่ซ้ำ
  await accept(envelope('IF02', [project({ approved_project_id: `Z-${tag}` }, 1, `Z-${tag}`)]))
  assert.deepEqual(await places((await imported(`Z-${tag}`)).project_id), [['student', studentA]])
})

test('D2 the course manager links once, changes need the system admin and a reason', async () => {
  await accept(envelope('IF02', [project()]))
  const { project_id: projectId } = await imported()
  await expectError(link(`S1-${tag}`, null), 400, 'INVALID_IMPORT_REQUEST')
  await status(link(`S1-${tag}`, studentA), 204)
  await expectError(link(`S1-${tag}`, studentB), 409, 'PERSON_ALREADY_LINKED')
  await expectError(link(`S1-${tag}`, null), 409, 'PERSON_ALREADY_LINKED')
  await expectError(link(`T1-${tag}`, both, { actor: both }), 409, 'OWN_ACCOUNT')

  const asSystem = { actor: admin, base: REFERENCE }
  await expectError(link(`S1-${tag}`, studentB, asSystem), 400, 'INVALID_IMPORT_REQUEST')
  await status(link(`S1-${tag}`, studentB, { ...asSystem, reason: 'จับคู่ผิดคน' }), 204)
  assert.deepEqual(await places(projectId), [['student', studentB]])
  assert.deepEqual(await myProjects(studentA), [])
  await status(link(`S1-${tag}`, null, { ...asSystem, reason: 'ยกเลิก' }), 204)
  assert.deepEqual(await places(projectId), [])
  await expectError(link(`S1-${tag}`, studentA), 409, 'PERSON_ALREADY_LINKED')
  const events = await sql(`SELECT event.user_id, event.recorded_by, event.reason FROM p32.person_ref_events AS event
    JOIN p32.person_refs AS person USING (person_ref_id) WHERE person.ref = $1 ORDER BY event.event_id`, [`S1-${tag}`])
  assert.deepEqual(events, [
    { user_id: studentA, recorded_by: manager, reason: null }, { user_id: studentB, recorded_by: admin, reason: 'จับคู่ผิดคน' },
    { user_id: null, recorded_by: admin, reason: 'ยกเลิก' },
  ])
  const listed = (await people(admin, REFERENCE, '?waiting=false')).people.find((item) => item.ref === `S1-${tag}`)
  assert.deepEqual([listed.account, listed.canLink], [null, true])
})

test('D3 IF01 creates or links a course by code, needs a manager for a new one, and records the reference version', async () => {
  const batch = envelope('IF01', [offering()])
  const waiting = await preview(batch, {}, asAdmin)
  assert.deepEqual([waiting.canConfirm, waiting.rows[0].status, waiting.rows[0].issues, waiting.rows[0].newCourse], [false, 'pending', ['MANAGER_REQUIRED'], true])
  assert.deepEqual(await issues(batch, { managers: { [`OFF-${tag}`]: studentA } }, asAdmin), [['MANAGER_INVALID']])
  await accept(batch, { managers: { [`OFF-${tag}`]: otherManager } }, asAdmin)
  const [created] = await sql(`SELECT offering.course_code, offering.academic_year, offering.term_code, assignment.user_id, ref.reference_version
    FROM p32.course_offering_refs AS ref JOIN p32.course_offerings AS offering USING (course_offering_id)
    JOIN p32.course_manager_assignments AS assignment USING (course_offering_id) WHERE ref.ref = $1`, [`OFF-${tag}`])
  assert.deepEqual(created, { course_code: `C${tag}`, academic_year: 2569, term_code: '2', user_id: otherManager, reference_version: '1' })

  // IF02 ที่อ้างรหัสนี้เข้ารายวิชาเอง ส่วนรหัสที่ยังไม่รู้จักต้องรอ IF01
  await accept(envelope('IF02', [project({ course_offering_id: `OFF-${tag}` })]), {}, { actor: otherManager })
  assert.deepEqual(await issues(envelope('IF02', [project({ approved_project_id: `N-${tag}`, course_offering_id: 'NOT-SENT' }, 1, `N-${tag}`)])), [['COURSE_NOT_FOUND']])

  await accept(envelope('IF01', [offering({ reference_version: '2' }, 2)]), {}, asAdmin)
  assert.equal((await sql('SELECT reference_version AS v FROM p32.course_offering_refs WHERE ref = $1', [`OFF-${tag}`]))[0].v, '2')
  assert.deepEqual(await issues(envelope('IF01', [offering({ course_code: 'OTHER' }, 3)]), {}, asAdmin), [['COURSE_REF_CHANGED']])

  // รายวิชาที่มีอยู่แล้วแค่ผูกรหัส ไม่เปลี่ยนผู้ดูแล
  const courses = await count('course_offerings')
  await accept(envelope('IF01', [offering({ course_offering_id: `E-${tag}`, course_code: 'ENGSE212' }, 1, `E-${tag}`)]), {}, asAdmin)
  assert.equal(await count('course_offerings'), courses)
  await expectError(post(REFERENCE + '/preview', { batch: envelope('IF02', [project()]) }, admin), 422, 'INVALID_IMPORT_PACK')
})

test('the shared IF01 sample without a course is stored as reference only', async () => {
  const batch = envelope('IF01', [{ source_record_id: `P-${tag}`, source_record_version: 1, data: { programme_id: 'DEMO-SE', reference_version: '1', academic_year_id: 'AY2569' } }])
  const courses = await count('course_offerings')
  assert.equal((await preview(batch, {}, asAdmin)).rows[0].status, 'reference')
  await accept(batch, {}, asAdmin)
  assert.equal(await count('course_offerings'), courses)
  assert.deepEqual((await sql('SELECT data FROM p32.import_records WHERE source_record_id = $1', [`P-${tag}`]))[0].data.referenceVersion, '1')
})

test('only the agreed fields are stored, not extra personal data in the pack', async () => {
  await accept(envelope('IF02', [project({ member_names: ['ชื่อจริงสมมติ'], phone: '000' })]))
  const [{ data }] = await sql('SELECT data FROM p32.import_records WHERE source_record_id = $1', [`R-${tag}`])
  assert.ok(!JSON.stringify(data).includes('ชื่อจริงสมมติ') && !JSON.stringify(data).includes('phone'))
})

test('a changed result asks for a new check, and a failure in the middle leaves nothing behind', async () => {
  const batch = envelope('IF02', [project(), project({ approved_project_id: `Q-${tag}` }, 1, `Q-${tag}`)])
  await expectError(post(PROJECTS + '/confirm', { batch, courseOfferingId: course, fingerprint: '0'.repeat(64) }), 409, 'PREVIEW_CHANGED')
  await expectError(post(PROJECTS + '/confirm', { batch, courseOfferingId: course }), 400, 'INVALID_IMPORT_REQUEST')
  const { fingerprint } = await preview(batch, { courseOfferingId: course })
  await expectError(post(PROJECTS + '/confirm', { batch, courseOfferingId: nextTerm, fingerprint }), 409, 'PREVIEW_CHANGED')

  const tables = ['projects', 'import_batches', 'import_records', 'project_sources', 'person_refs', 'project_person_refs']
  const before = await Promise.all(tables.map(async (table) => count(table)))
  await sql(`CREATE FUNCTION p32.fail_second() RETURNS TRIGGER LANGUAGE plpgsql AS $f$
    BEGIN IF NEW.project_ref LIKE 'Q-%' THEN RAISE EXCEPTION 'fixture failure'; END IF; RETURN NEW; END $f$`)
  await sql('CREATE TRIGGER fail_second BEFORE INSERT ON p32.project_sources FOR EACH ROW EXECUTE FUNCTION p32.fail_second()')
  try {
    await status(post(PROJECTS + '/confirm', { batch, courseOfferingId: course, fingerprint }), 500)
    for (const [index, table] of tables.entries()) assert.equal(await count(table), before[index], table)
  } finally {
    await sql('DROP TRIGGER fail_second ON p32.project_sources')
    await sql('DROP FUNCTION p32.fail_second()')
  }
  await accept(batch)
})

test('the largest pack fits, people are paged, and the history shows only the actor’s scope', async () => {
  const records = Array.from({ length: 5000 }, (_, n) => project({ approved_project_id: `L${n}-${tag}`, member_refs: [`L${n}a-${tag}`, `L${n}b-${tag}`], title: 'โครงงานสมมติ '.repeat(5) }, 1, `L${n}-${tag}`))
  const batch = envelope('IF02', records)
  const started = Date.now()
  await accept(batch)
  assert.ok(Date.now() - started < 30_000, 'largest pack within half a minute')
  const seen = new Set()
  let cursor = null
  for (let page = 0; page < 3; page++) {
    const result = await people(manager, PROJECTS, '?waiting=true' + (cursor ? '&after=' + cursor : ''))
    assert.equal(result.people.length, 50)
    for (const person of result.people) { assert.ok(!seen.has(person.personRefId)); seen.add(person.personRefId) }
    cursor = result.nextCursor
  }
  const mine = await (await app.request(PROJECTS, { actor: manager })).json()
  assert.deepEqual([mine.batches[0].batchId, mine.batches[0].recordCount], [batch.batch_id, 5000])
  const others = await (await app.request(PROJECTS, { actor: otherManager })).json()
  assert.ok(others.batches.every((item) => item.batchId !== batch.batch_id))
  await status(app.request(PROJECTS + '/people?after=x', { actor: manager }), 400)
  await status(app.request(PROJECTS + '/people?waiting=maybe', { actor: manager }), 400)
})

test('the menu shows each import page only to its role, and the app role cannot touch the tables', async () => {
  const items = async (actor) => (await (await app.request('/api/v1/report-menu', { actor })).json()).items
  assert.ok((await items(manager)).includes('manager-imports') && !(await items(manager)).includes('admin-reference-imports'))
  assert.ok((await items(admin)).includes('admin-reference-imports') && !(await items(admin)).includes('manager-imports'))
  assert.ok(!(await items(studentA)).some((item) => item.endsWith('imports')))
  for (const table of ['import_batches', 'import_records', 'course_offering_refs', 'person_refs', 'person_ref_events', 'project_sources', 'project_person_refs']) {
    await assert.rejects(database.query(`SELECT * FROM p32.${table}`), { code: '42501' }, table)
  }
  await assert.rejects(database.query('SELECT p32.sync_project_participants($1)', [[course]]), { code: '42501' })
})

test('the migration reverts only while no import exists', async () => {
  await assert.rejects(app.asOwner((db) => applyMigration(db, MIGRATION, 'down')), /Imports exist/)
  const clean = await createFixtureDatabase({ before: (file) => file > MIGRATION })
  try {
    await applyMigration(clean, MIGRATION, 'down')
    await applyMigration(clean, MIGRATION)
  } finally { await clean.close() }
})
