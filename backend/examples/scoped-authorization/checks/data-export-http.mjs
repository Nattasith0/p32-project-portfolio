import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, before, beforeEach, test } from 'node:test'
import { createDataExportRepository } from '../../../src/modules/exports/data-export.repository.js'
import { createP1p2Client } from '../../../src/modules/exports/p1p2-client.js'
import { createP1p2Simulator } from '../../p1p2-simulator/simulator.mjs'
import { addUser, applyMigration, createFixtureDatabase, id } from './support/fixture-database.mjs'
import { startHttpApp } from './support/http-app.mjs'

// FR-16.01–16.06, CFR-01.05, BRL-13: เตรียมแพ็ก IF03 จากข้อมูลจริงแล้วส่งให้ P1P2 จำลองผ่าน API จริงของทั้งสองฝั่ง
const MIGRATION = '1794492000000_add-data-exports.js'
const EXPORTS = '/api/v1/course-manager/exports'
const [manager, otherManager, student, partner, advisor, admin] = [1, 2, 3, 4, 5, 6].map(id)
const pdf = Buffer.from('%PDF-1.7\nfixture\n%%EOF\n')
const apiKey = 'simulated-key-' + randomUUID()
let database, app, simulator, origin, course, otherCourse, tag, sequence = 100

const sql = (text, values) => app.asOwner(async (db) => (await db.query(text, values)).rows)
const get = (path = '', actor = manager) => app.request(EXPORTS + path, { actor })
const post = (path, json = {}, actor = manager) => app.request(EXPORTS + path, { actor, method: 'POST', json })
const read = async (pending, status = 200) => {
  const response = await pending
  const body = await response.json()
  assert.equal(response.status, status, JSON.stringify(body))
  return body
}
const refused = async (pending, status, code) => assert.equal((await read(pending, status)).code, code)

async function addProject({ ref = `PRJ-${tag}-${++sequence}`, offering = course } = {}) {
  const projectId = id(++sequence)
  await sql('INSERT INTO p32.projects VALUES ($1, $2, $3)', [projectId, offering, `ชื่อกลุ่มลับ ${sequence}`])
  await sql("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'student'), ($1, $4, 'advisor')", [projectId, student, partner, advisor])
  if (ref) await sql("INSERT INTO p32.project_sources (project_id, source_system, project_ref, source_record_id, proposal_version) VALUES ($1, 'P31', $2, $2, 1)", [projectId, ref])
  return { projectId, ref }
}
async function submitReport(projectId, round, version = 1) {
  await sql('INSERT INTO p32.report_rounds VALUES ($1, $2) ON CONFLICT DO NOTHING', [projectId, round])
  await sql('INSERT INTO p32.report_versions (project_id, round_number, version_number, submitted_by, document_pdf) VALUES ($1, $2, $3, $4, $5)', [projectId, round, version, student, pdf])
}
async function approveReport(projectId, round, version = 1) {
  const evidence = randomUUID()
  await sql(`INSERT INTO p32.report_reviews (project_id, round_number, version_number, review_stage, reviewed_by, decision, feedback, signature_evidence_ref)
    VALUES ($1, $2, $3, 'advisor', $4, 'approved', NULL, $5)`, [projectId, round, version, advisor, evidence])
  await sql(`INSERT INTO p32.report_approval_documents (evidence_id, project_id, round_number, version_number, original_pdf_sha256, signed_pdf)
    VALUES ($1, $2, $3, $4, sha256($5), $6)`, [evidence, projectId, round, version, pdf, Buffer.concat([pdf, Buffer.from('signed')])])
  return evidence
}
async function submitThesis(projectId) {
  const [{ request_id: request }] = await sql(`INSERT INTO p32.exam_requests (project_id, title, submitted_by, form_pdf, manuscript_pdf, supporting_pdf)
    VALUES ($1, 'หัวข้อลับ', $2, $3, $3, $3) RETURNING request_id`, [projectId, student, pdf])
  await sql("INSERT INTO p32.exam_document_reviews (request_id, outcome, note, recorded_by) VALUES ($1, 'documents_complete', 'ครบ', $2)", [request, manager])
  await sql(`INSERT INTO p32.exam_eligibility_decisions (request_id, outcome, authority, note, recorded_by, evidence_pdf)
    VALUES ($1, 'eligible', 'ผู้มีอำนาจ', 'มีสิทธิ์', $2, $3)`, [request, manager, pdf])
  await sql(`INSERT INTO p32.exam_schedule_revisions (request_id, revision, exam_date, start_time, room, recorded_by, appointment_pdf)
    VALUES ($1, 1, DATE '2026-11-20', TIME '09:00', 'ห้อง', $2, $3)`, [request, manager, pdf])
  await sql(`INSERT INTO p32.exam_results (request_id, schedule_revision, outcome, note, recorded_by, assessment_pdf) VALUES ($1, 1, 'passed', 'ผลลับ', $2, $3)`, [request, manager, pdf])
  await sql('INSERT INTO p32.thesis_versions (request_id, version, submitted_by, pdf) VALUES ($1, 1, $2, $3)', [request, student, pdf])
  await sql(`INSERT INTO p32.thesis_reviews (request_id, version, reviewed_by, endorsed, checklist_revision, checks)
    VALUES ($1, 1, $2, TRUE, 'p32-dev-v0', '[{"itemNumber":1,"label":"หมวด","outcome":"passed"}]')`, [request, advisor])
  return request
}
const approveThesis = (request) => sql("INSERT INTO p32.thesis_binding_decisions (request_id, version, outcome, note, decided_by) VALUES ($1, 1, 'approved', NULL, $2)", [request, manager])

const preview = (offering = course, actor = manager) => read(get(`/preview?courseOfferingId=${offering}`, actor))
async function prepare() {
  const { fingerprint } = await preview()
  return (await read(post('/', { courseOfferingId: course, fingerprint }), 201)).exportId
}
const packOf = async (exportId) => JSON.parse(await (await get(`/${exportId}/pack`)).text())
const listed = async (exportId) => (await read(get())).exports.find((item) => item.exportId === exportId)
const deliver = (exportId) => read(post(`/${exportId}/deliver`))

before(async () => {
  database = await createFixtureDatabase()
  for (const [user, ...roles] of [[manager, 'course_manager'], [otherManager, 'course_manager'], [student, 'student'], [partner, 'student'], [advisor, 'advisor'], [admin, 'system_admin']]) {
    await addUser(database, user, { roles })
  }
  simulator = createP1p2Simulator({ apiKey })
  origin = await simulator.listen()
  app = await startHttpApp(database, (db) => ({
    dataExportRepository: createDataExportRepository(db),
    partner: { mode: 'local', client: createP1p2Client({ origin, apiKey, timeoutMs: 1000 }) },
  }))
  for (const user of [manager, otherManager, student, advisor, admin]) await app.signIn(user)
})
beforeEach(async () => {
  tag = `T${++sequence}`
  ;[course, otherCourse] = [id(++sequence), id(++sequence)]
  await sql("INSERT INTO p32.course_offerings VALUES ($1, $3, 2569, '2'), ($2, $4, 2569, '2')", [course, otherCourse, `C${tag}`, `D${tag}`])
  await sql('INSERT INTO p32.course_manager_assignments VALUES ($1, $2), ($3, $4)', [course, manager, otherCourse, otherManager])
  Object.assign(simulator.control, { status: null, delayMs: 0, change: null })
})
after(async () => { simulator?.close(); await app?.close(); await database?.close() })

test('FR-16.01, 16.02, 16.05 only approved evidence leaves, as references, counted once per project', async () => {
  const { projectId, ref } = await addProject()
  const waiting = await addProject()
  const unlinked = await addProject({ ref: null })
  await submitReport(projectId, 1)
  const firstReport = await approveReport(projectId, 1)
  await submitReport(projectId, 2)
  const thesis = await submitThesis(projectId)
  await approveThesis(thesis)
  await approveThesis(await submitThesis(unlinked.projectId))
  await submitThesis(waiting.projectId)

  const seen = await preview()
  assert.deepEqual(seen.projects.map((item) => [item.projectRef, item.evidence]), [
    [ref, [{ milestone: 'report_1', version: 1 }, { milestone: 'thesis', version: 1 }]], [waiting.ref, []], [null, [{ milestone: 'thesis', version: 1 }]],
  ])
  const response = await get(`/${await prepare()}/pack`)
  assert.match(response.headers.get('content-disposition'), /^attachment; filename="?P32-IF03-2569-2-[0-9A-F]{12}\.json"?$/)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  const text = await response.text()
  const pack = JSON.parse(text)
  assert.deepEqual(pack.records.map((record) => [record.source_record_id, record.source_record_version, record.data]), [
    [projectId, 1, { approved_project_id: ref, milestone_total: 4, milestone_done: 2, evidence: [
      { source_system: 'P32', evidence_id: firstReport, evidence_version: 1, type: 'progress', milestone: 'report_1' },
      { source_system: 'P32', evidence_id: thesis, evidence_version: 1, type: 'output', milestone: 'thesis' }] }],
    [waiting.projectId, 1, { approved_project_id: waiting.ref, milestone_total: 4, milestone_done: 0, evidence: [] }],
  ])
  assert.doesNotMatch(text, /ลับ/)
  for (const person of [student, partner, advisor, manager]) assert.ok(!text.includes(person))
})

test('a report sent back or replaced by a newer version is not counted until it is approved again', async () => {
  const { projectId } = await addProject()
  await submitReport(projectId, 1)
  await approveReport(projectId, 1)
  await submitReport(projectId, 1, 2)
  assert.deepEqual((await preview()).projects[0].evidence, [])
  await approveReport(projectId, 1, 2)
  assert.deepEqual((await preview()).projects[0].evidence, [{ milestone: 'report_1', version: 2 }])
})

test('FR-16.06 sending shows waiting until a person at P1P2 confirms, then accepted', async () => {
  await addProject()
  const exportId = await prepare()
  assert.deepEqual([(await listed(exportId)).state, (await listed(exportId)).lastAttempt], ['ready', null])
  assert.deepEqual(await deliver(exportId), { state: 'waiting', code: null })
  const { importBatchId, preparedBy, lastAttempt } = await listed(exportId)
  assert.ok(simulator.batches.has(importBatchId))
  assert.deepEqual([preparedBy, lastAttempt.channel, lastAttempt.code], [manager, 'api', null])
  assert.deepEqual(simulator.batches.get(importBatchId).pack, await packOf(exportId))

  assert.equal((await deliver(exportId)).state, 'waiting')
  assert.equal([...simulator.batches.values()].filter((batch) => batch.pack.batch_id === simulator.batches.get(importBatchId).pack.batch_id).length, 1)
  // ถามสถานะไม่ได้ชั่วคราว ผลที่มีใบรับแล้วไม่ถอยกลับ
  simulator.control.status = 503
  assert.deepEqual(await deliver(exportId), { state: 'waiting', code: 'DESTINATION_503' })
  simulator.control.status = null
  simulator.decide(importBatchId, 'committed')
  assert.equal((await deliver(exportId)).state, 'accepted')
  await refused(post(`/${exportId}/deliver`), 409, 'EXPORT_CLOSED')
})

test('FR-16.04 after a lost answer the same pack goes again and P1P2 keeps one copy', async () => {
  await addProject()
  const exportId = await prepare()
  const before = simulator.batches.size
  simulator.control.delayMs = 1500
  assert.deepEqual(await deliver(exportId), { state: 'unknown', code: 'DESTINATION_TIMEOUT' })
  assert.equal((await listed(exportId)).state, 'unknown')
  simulator.control.delayMs = 0
  assert.equal((await deliver(exportId)).state, 'waiting')
  assert.equal(simulator.batches.size, before + 1)
})

test('FR-16.06 a receipt for another pack is never shown as sent', async () => {
  await addProject()
  const exportId = await prepare()
  simulator.control.change = (receipt) => ({ ...receipt, status: 'committed', checksum: '0'.repeat(64) })
  assert.deepEqual(await deliver(exportId), { state: 'unknown', code: 'RECEIPT_MISMATCH' })
  assert.equal((await listed(exportId)).importBatchId, null)
})

test('refusals say whether to fix the connection or prepare a new pack', async () => {
  await addProject()
  const exportId = await prepare()
  simulator.control.status = 401
  assert.deepEqual(await deliver(exportId), { state: 'failed', code: 'DESTINATION_401' })
  simulator.control.status = null
  simulator.control.change = (receipt) => ({ ...receipt, accepted_count: 0, rejected_count: 1, errors: [{ row: 1, field: 'approved_project_id', message: 'ไม่รู้จักรหัสนี้' }] })
  assert.equal((await deliver(exportId)).state, 'rejected')
  assert.deepEqual((await listed(exportId)).errors, [{ row: 1, field: 'approved_project_id', message: 'ไม่รู้จักรหัสนี้' }])
  await refused(post(`/${exportId}/deliver`), 409, 'EXPORT_CLOSED')
  // แพ็กที่ถูกปฏิเสธไม่กันการเตรียมใหม่ แม้ข้อมูลเหมือนเดิม
  assert.notEqual(await prepare(), exportId)
})

test('FR-16.02 only changed projects get a new version, and an identical pack is not made twice', async () => {
  const [changing, steady] = [await addProject(), await addProject()]
  const first = await prepare()
  await refused(post('/', { courseOfferingId: course, fingerprint: (await preview()).fingerprint }), 409, 'EXPORT_UNCHANGED')
  await submitReport(changing.projectId, 1)
  await approveReport(changing.projectId, 1)
  const [one, two] = [await packOf(first), await packOf(await prepare())]
  assert.notEqual(one.batch_id, two.batch_id)
  assert.deepEqual(two.records.map((record) => [record.source_record_id, record.source_record_version]), [[changing.projectId, 2], [steady.projectId, 1]])
})

test('what is saved is what the manager saw', async () => {
  const { projectId } = await addProject()
  const { fingerprint } = await preview()
  await submitReport(projectId, 1)
  await approveReport(projectId, 1)
  await refused(post('/', { courseOfferingId: course, fingerprint }), 409, 'EXPORT_CHANGED')
  await refused(post('/', { courseOfferingId: course, fingerprint: 'x' }), 400, 'INVALID_EXPORT_REQUEST')
  await refused(post('/', { courseOfferingId: 'x', fingerprint }), 400, 'INVALID_EXPORT_REQUEST')
  await refused(get('/preview?courseOfferingId=' + course + '&all=1'), 400, 'INVALID_EXPORT_REQUEST')
  // ฐานข้อมูลตรวจซ้ำเอง ไม่พึ่งการเทียบใน Backend อย่างเดียว
  const repository = createDataExportRepository(database)
  const stale = await repository.save(manager, course, fingerprint, { batchId: 'STALE-' + tag, body: '{}', checksum: 'a'.repeat(64), records: [{ projectId, version: 1, digest: 'd' }] })
  assert.deepEqual(stale, { outcome: 'changed' })
  assert.deepEqual((await read(get())).exports.filter((item) => item.courseCode === `C${tag}`), [])
})

test('a course whose projects have no P3.1 reference cannot produce an empty pack', async () => {
  await addProject({ ref: null })
  await refused(post('/', { courseOfferingId: course, fingerprint: (await preview()).fingerprint }), 409, 'EXPORT_EMPTY')
})

test('CFR-01.01 the same pack can go by file, and only its own receipt is accepted back', async () => {
  await addProject()
  const exportId = await prepare()
  // P1P2 รับไฟล์นอกระบบ แล้วออกใบรับผลให้
  const text = await (await get(`/${exportId}/pack`)).text()
  const answer = await fetch(origin + '/api/v1/import-batches', { method: 'POST', headers: { 'X-API-Key': apiKey }, body: text })
  const receipt = await answer.json()
  for (const [change, code] of [[{ checksum: 'c'.repeat(64) }, 'RECEIPT_MISMATCH'], [{ checksum: undefined }, 'RECEIPT_WITHOUT_CHECKSUM'], [{ status: 'ok' }, 'RECEIPT_INVALID']]) {
    await refused(post(`/${exportId}/receipt`, { receipt: { ...receipt, ...change } }), 422, code)
  }
  await refused(post(`/${exportId}/receipt`, {}), 422, 'RECEIPT_INVALID')
  assert.equal((await listed(exportId)).state, 'ready')
  assert.equal((await read(post(`/${exportId}/receipt`, { receipt }))).state, 'waiting')
  await refused(post(`/${exportId}/receipt`, { receipt: { ...receipt, import_batch_id: 'another' } }), 422, 'RECEIPT_MISMATCH')
  assert.equal((await read(post(`/${exportId}/receipt`, { receipt: { ...receipt, status: 'committed' } }))).state, 'accepted')
  assert.equal((await listed(exportId)).lastAttempt.channel, 'file')
})
test('a second click while the first is still sending is refused, and a crash does not lock the pack for good', async () => {
  await addProject()
  const exportId = await prepare()
  const repository = createDataExportRepository(database)
  const open = await repository.start(manager, exportId, 'api')
  assert.equal(open.outcome, 'started')
  assert.equal((await listed(exportId)).state, 'unknown')
  await refused(post(`/${exportId}/deliver`), 409, 'EXPORT_BUSY')
  await sql("UPDATE p32.export_attempts SET started_at = now() - INTERVAL '2 minutes' WHERE attempt_id = $1", [open.attemptId])
  assert.equal((await deliver(exportId)).state, 'waiting')
  // ผลของครั้งที่ค้างมาถึงทีหลัง ไม่ทับใบรับที่ได้แล้ว และบันทึกซ้ำไม่ได้
  assert.equal(await repository.record(open.attemptId, { state: 'unknown', code: 'DESTINATION_TIMEOUT' }), 'waiting')
  await assert.rejects(repository.record(open.attemptId, { state: 'accepted' }), /not open/)
})

test('only the manager of the course can see, prepare, download or send its packs', async () => {
  await addProject()
  const { fingerprint } = await preview()
  const exportId = await prepare()
  for (const actor of [student, advisor, admin]) {
    for (const response of [get('', actor), get(`/${exportId}/pack`, actor), post(`/${exportId}/deliver`, {}, actor)]) assert.equal((await response).status, 403)
  }
  assert.equal((await app.request(EXPORTS)).status, 401)
  await refused(get(`/preview?courseOfferingId=${course}`, otherManager), 403, 'FORBIDDEN')
  await refused(post('/', { courseOfferingId: course, fingerprint }, otherManager), 403, 'FORBIDDEN')
  for (const response of [get(`/${exportId}/pack`, otherManager), post(`/${exportId}/deliver`, {}, otherManager), post(`/${exportId}/receipt`, { receipt: {} }, otherManager), get(`/${id(9)}/pack`), get('/x/pack')]) {
    await refused(response, 404, 'EXPORT_NOT_FOUND')
  }
  assert.equal((await read(get('', otherManager))).exports.length, 0)
  const { Cookie } = app.sessions.get(manager)
  assert.equal((await app.request(`${EXPORTS}/${exportId}/deliver`, { method: 'POST', json: {}, headers: { Cookie } })).status, 403)
  assert.equal((await listed(exportId)).state, 'ready')
  // ถอนจากรายวิชาแล้วหมดสิทธิ์ทันที
  await sql('DELETE FROM p32.course_manager_assignments WHERE course_offering_id = $1', [course])
  await refused(get(`/${exportId}/pack`), 404, 'EXPORT_NOT_FOUND')
  await refused(post(`/${exportId}/deliver`), 404, 'EXPORT_NOT_FOUND')
})

test('CFR-01.04 the key never reaches the browser or the database, and without settings only the file is offered', async () => {
  await addProject()
  const exportId = await prepare()
  await deliver(exportId)
  const overview = await (await get()).text()
  assert.equal(JSON.parse(overview).destination, 'local')
  assert.ok(!overview.includes(apiKey) && !overview.includes('127.0.0.1'))
  const stored = await sql('SELECT to_jsonb(batch)::text || COALESCE((SELECT string_agg(to_jsonb(a)::text, \'\') FROM p32.export_attempts AS a), \'\') AS text FROM p32.export_batches AS batch')
  assert.ok(stored.every(({ text }) => !text.includes(apiKey)))

  const off = await startHttpAppWithoutPartner()
  try {
    assert.equal((await (await off.request(EXPORTS, { actor: manager })).json()).destination, 'off')
    await refused(off.request(`${EXPORTS}/${exportId}/deliver`, { actor: manager, method: 'POST', json: {} }), 409, 'EXPORT_NOT_CONNECTED')
    assert.equal((await off.request(`${EXPORTS}/${exportId}/pack`, { actor: manager })).status, 200)
  } finally { await off.close() }
})
async function startHttpAppWithoutPartner() {
  await database.exec('RESET ROLE')
  const other = await startHttpApp(database, (db) => ({ dataExportRepository: createDataExportRepository(db) }))
  await other.signIn(manager)
  return other
}

test('FR-16.03 the pack does not depend on Portfolio sharing', async () => {
  const [definition] = await sql("SELECT string_agg(prosrc, '') AS body FROM pg_proc WHERE proname IN ('if03_source', 'save_export')")
  assert.doesNotMatch(definition.body, /portfolio/i)
})

test('the app role has no direct access to the export tables', async () => {
  for (const table of ['export_batches', 'export_records', 'export_attempts']) await assert.rejects(database.query(`SELECT 1 FROM p32.${table}`), /permission denied/)
})

test('the migration refuses to drop sent packs and round-trips when empty', async () => {
  await addProject()
  await prepare()
  await app.asOwner(async (db) => {
    await assert.rejects(applyMigration(db, MIGRATION, 'down'), /Exports exist/)
    await db.exec('ROLLBACK; TRUNCATE p32.export_attempts, p32.export_records, p32.export_batches')
    await applyMigration(db, MIGRATION, 'down')
    assert.equal((await db.query("SELECT count(*)::int AS n FROM pg_class WHERE relname LIKE 'export\\_%' AND relkind = 'r'")).rows[0].n, 0)
    await applyMigration(db, MIGRATION)
  })
  await addProject()
  assert.ok(await prepare())
})
