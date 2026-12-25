import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { after, before, beforeEach, test } from 'node:test'
import { runPartnerKeyCommand } from '../../../scripts/partner-key.js'
import { createDataImportRepository } from '../../../src/modules/imports/data-import.repository.js'
import { createSystemLogRepository } from '../../../src/modules/logs/system-log.repository.js'
import { hashPartnerKey } from '../../../src/modules/partners/partner-key.js'
import { createPartnerRepository } from '../../../src/modules/partners/partner.repository.js'
import { addUser, applyMigration, createFixtureDatabase, id } from './support/fixture-database.mjs'
import { startHttpApp } from './support/http-app.mjs'

// CFR-01.01–01.04, AC-CFR-06, NFR-06: P1P2 และ P3.1 ส่งแพ็กด้วย X-API-Key แล้วคนตรวจก่อนนำเข้า ผ่าน API จริง
const MIGRATION = '1794495600000_add-partner-api.js'
const [admin, manager, otherManager, student] = [1, 2, 3, 4].map(id)
const [course, otherCourse] = [50, 51].map(id)
const API = '/api/v1/import-batches'
const PROJECTS = '/api/v1/course-manager/imports'
const REFERENCE = '/api/v1/admin/reference-imports'
let database, app, keys, sequence = 0, tag

const sql = (text, values) => app.asOwner(async (db) => (await db.query(text, values)).rows)
const count = async (table) => (await sql(`SELECT count(*)::int AS n FROM p32.${table}`))[0].n
const sorted = (value) => Array.isArray(value) ? value.map(sorted) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, sorted(value[key])])) : value
const checksum = (pack) => createHash('sha256').update(JSON.stringify(sorted(pack))).digest('hex')

const envelope = (interfaceId, records, extra = {}) => ({
  schema_version: '1.0', interface_id: interfaceId, source_system: interfaceId === 'IF01' ? 'P1P2' : 'P31', target_system: 'P32',
  batch_id: `B-${tag}-${++sequence}`, exported_at: '2026-12-25T03:00:00Z', period: { academic_year_id: 'AY2569', term_id: '2' },
  records, attachments: [], ...extra,
})
const project = (data = {}, name = tag) => ({
  source_record_id: `R-${name}`, source_record_version: 1,
  data: { approved_project_id: `PRJ-${name}`, approval_status: 'approved', proposal_version: 1, member_refs: [`S-${name}`], advisor_ref: `T-${name}`, ...data },
})
const offering = () => ({
  source_record_id: `O-${tag}`, source_record_version: 1,
  data: { programme_id: 'DEMO-SE', reference_version: '1', course_offering_id: `OFF-${tag}`, course_code: `C${tag}` },
})

// ระบบเพื่อนไม่มี cookie และไม่ส่ง Origin
const partner = (path, { key, method = 'GET', body, headers = {}, ip } = {}) => fetch(app.baseUrl + path, {
  method, body: body === undefined || typeof body === 'string' ? body : JSON.stringify(body),
  headers: { ...(key ? { 'X-API-Key': key } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(ip ? { 'X-Forwarded-For': ip } : {}), ...headers },
})
const send = (pack, key = keys.P31, options = {}) => partner(API, { key, method: 'POST', body: pack, ...options })
async function deliver(pack, key, expected = 201) {
  const response = await send(pack, key)
  assert.equal(response.status, expected, await response.clone().text())
  return response.json()
}
const receipt = async (receivedId, key = keys.P31) => (await partner(`${API}/${receivedId}`, { key })).json()
const expectError = async (response, status, code) => {
  response = await response
  const body = await response.json()
  assert.deepEqual([response.status, body.code], [status, code])
  assert.match(body.request_id, /^[0-9a-f-]{36}$/)
  return body
}
const post = (path, json, actor = manager) => app.request(path, { actor, method: 'POST', json })
const received = async (actor = manager, base = PROJECTS) => (await (await app.request(base, { actor })).json()).received
const mine = async (pack, actor, base) => (await received(actor, base)).find((item) => item.batchId === pack.batch_id)
async function confirmReceived(receivedId, options = { courseOfferingId: course }, { actor = manager, base = PROJECTS } = {}) {
  const preview = await post(base + '/preview', { receivedId, ...options }, actor)
  assert.equal(preview.status, 200, await preview.clone().text())
  const { fingerprint, canConfirm, rows } = await preview.json()
  assert.equal(canConfirm, true, JSON.stringify(rows))
  return post(base + '/confirm', { receivedId, ...options, fingerprint }, actor)
}
// คำสั่งจริงของผู้ดูแลเครื่อง รันด้วยสิทธิ์ p32_migrator
async function keyCommand(...args) {
  const lines = []
  const ok = await app.asOwner(async (db) => {
    await db.exec('SET ROLE p32_migrator')
    try { return await runPartnerKeyCommand(db, args, (line) => lines.push(line)) } finally { await db.exec('RESET ROLE') }
  })
  const output = lines.join('\n')
  return { ok, output, key: /p32_[A-Za-z0-9_-]{43}/.exec(output)?.[0], keyId: /[0-9a-f]{8}-[0-9a-f-]{27}/.exec(output)?.[0] }
}

before(async () => {
  database = await createFixtureDatabase()
  for (const [user, role] of [[admin, 'system_admin'], [manager, 'course_manager'], [otherManager, 'course_manager'], [student, 'student']]) await addUser(database, user, { roles: [role] })
  await database.query("INSERT INTO p32.course_offerings VALUES ($1, 'ENGSE212', 2569, '2'), ($2, 'ENGSE999', 2569, '2')", [course, otherCourse])
  await database.query('INSERT INTO p32.course_manager_assignments VALUES ($1, $3), ($2, $4)', [course, otherCourse, manager, otherManager])
  app = await startHttpApp(database, (db) => ({
    dataImportRepository: createDataImportRepository(db), partnerRepository: createPartnerRepository(db), systemLogRepository: createSystemLogRepository(db),
  }))
  for (const user of [admin, manager, otherManager, student]) await app.signIn(user)
  keys = { P31: (await keyCommand('issue', 'P31', '30')).key, P1P2: (await keyCommand('issue', 'P1P2')).key }
})
beforeEach(() => { tag = `T${++sequence}` })
after(async () => { await app?.close(); await database?.close() })

test('CFR-01.02 AC-CFR-06 a missing, wrong, expired or revoked key gets 401 and nothing is stored', async () => {
  const pack = envelope('IF02', [project()])
  const before = await count('received_batches')
  await expectError(send(pack, null), 401, 'INVALID_API_KEY')
  await expectError(send(pack, 'p32_' + 'A'.repeat(43)), 401, 'INVALID_API_KEY')
  await expectError(send(pack, keys.P31 + 'x'), 401, 'INVALID_API_KEY')
  await expectError(partner(`${API}?api_key=${keys.P31}`, { method: 'POST', body: pack }), 401, 'INVALID_API_KEY')

  const expiring = await keyCommand('issue', 'P31', '1')
  await sql("UPDATE p32.partner_api_keys SET created_at = now() - INTERVAL '2 days', expires_at = now() - INTERVAL '1 second' WHERE key_id = $1", [expiring.keyId])
  await expectError(send(pack, expiring.key), 401, 'INVALID_API_KEY')
  assert.match((await keyCommand('list')).output, new RegExp(`${expiring.keyId}.*หมดอายุ`))

  const revoked = await keyCommand('issue', 'P31', '1')
  await expectError(partner(`${API}/${id(999)}`, { key: revoked.key }), 404, 'IMPORT_BATCH_NOT_FOUND')
  assert.equal((await keyCommand('revoke', revoked.keyId)).ok, true)
  await expectError(send(pack, revoked.key), 401, 'INVALID_API_KEY')
  assert.equal((await keyCommand('revoke', revoked.keyId)).ok, false)
  assert.equal(await count('received_batches'), before)
})

test('the key is checked before the body, and a signed-in user cannot use the partner route', async () => {
  await expectError(partner(API, { method: 'POST', body: '{broken' }), 401, 'INVALID_API_KEY')
  await expectError(partner(API, { key: keys.P31, method: 'POST', body: '{broken' }), 400, 'INVALID_JSON')
  await expectError(partner(API, { key: keys.P31, method: 'POST', body: 'a', headers: { 'Content-Type': 'text/plain' } }), 415, 'UNSUPPORTED_MEDIA_TYPE')
  await expectError(partner(API, { key: keys.P31, method: 'POST', body: JSON.stringify({ x: 'a'.repeat(10 * 1024 * 1024) }) }), 413, 'PAYLOAD_TOO_LARGE')
  await expectError(post(API, envelope('IF02', [project()])), 401, 'INVALID_API_KEY')
  // กุญแจใช้เข้าหน้าของผู้ใช้ไม่ได้
  assert.equal((await partner(PROJECTS, { key: keys.P31 })).status, 401)
})

test('CFR-01.03 a key works only for its own system and interface', async () => {
  await expectError(send(envelope('IF01', [offering()]), keys.P31), 403, 'SCOPE_REQUIRED')
  await expectError(send(envelope('IF02', [project()]), keys.P1P2), 403, 'SCOPE_REQUIRED')
  await expectError(send(envelope('IF02', [project()], { source_system: 'P1P2' }), keys.P31), 403, 'SCOPE_REQUIRED')
  const { import_batch_id: receivedId } = await deliver(envelope('IF02', [project()]), keys.P31)
  await expectError(partner(`${API}/${receivedId}`, { key: keys.P1P2 }), 404, 'IMPORT_BATCH_NOT_FOUND')
  await expectError(partner(`${API}/not-an-id`, { key: keys.P31 }), 404, 'IMPORT_BATCH_NOT_FOUND')
  // ฐานข้อมูลตรวจซ้ำ แม้ Backend ส่งค่าที่ไม่ตรงกับกุญแจ
  const [{ key_id: keyId }] = await sql('SELECT key_id FROM p32.partner_api_keys WHERE key_hash = $1', [hashPartnerKey(keys.P31)])
  const { rows: [{ result }] } = await database.query('SELECT p32.receive_import_batch($1, $2, $3, $4) AS result',
    [keyId, JSON.stringify({ interfaceId: 'IF01', sourceSystem: 'P1P2' }), '{"rows":[]}', 'a'.repeat(64)])
  assert.equal(result.outcome, 'forbidden')
})

test('a pack waits for a person: receiving creates no project, confirming does, and the sender sees committed', async () => {
  const pack = envelope('IF02', [project({ title: 'โครงงานจาก API' })])
  const projects = await count('projects')
  const first = await deliver(pack, keys.P31)
  assert.deepEqual(first, {
    import_batch_id: first.import_batch_id, status: 'preview', accepted_count: 1, rejected_count: 0, checksum: checksum(pack), committed_at: null, errors: [],
  })
  assert.equal(await count('projects'), projects)
  assert.deepEqual(await deliver(pack, keys.P31, 200), first)
  assert.deepEqual(await deliver({ ...pack, exported_at: '2026-12-26T03:00:00Z' }, keys.P31, 200), first)

  const waiting = await mine(pack)
  assert.deepEqual([waiting.receivedId, waiting.sourceSystem, waiting.recordCount, waiting.canOpen], [first.import_batch_id, 'P31', 1, true])
  const confirmed = await confirmReceived(first.import_batch_id)
  assert.equal(confirmed.status, 201, await confirmed.clone().text())
  assert.equal(await count('projects'), projects + 1)
  const done = await receipt(first.import_batch_id)
  assert.equal(done.status, 'committed')
  assert.match(done.committed_at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/)
  assert.deepEqual(await deliver(pack, keys.P31, 200), done)
  assert.equal(await mine(pack), undefined)
  // เนื้อหาที่รอตรวจถูกลบเมื่อมีผลแล้ว
  assert.equal((await sql('SELECT content FROM p32.received_batches WHERE received_id = $1', [first.import_batch_id]))[0].content, null)
  await expectError(post(PROJECTS + '/preview', { receivedId: first.import_batch_id }), 404, 'RECEIVED_BATCH_NOT_FOUND')
})

test('FR-01.07 the same batch id with different content is a conflict and changes nothing', async () => {
  const pack = envelope('IF02', [project()])
  const first = await deliver(pack, keys.P31)
  const changed = { ...pack, records: [project({ title: 'เนื้อหาใหม่' })] }
  await expectError(send(changed), 409, 'BATCH_CONFLICT')
  assert.deepEqual(await receipt(first.import_batch_id), first)
  // ไฟล์รหัสเดียวกันแต่เนื้อหาต่างก็นำเข้าแทนไม่ได้
  const preview = await (await post(PROJECTS + '/preview', { batch: changed, courseOfferingId: course })).json()
  await expectError(post(PROJECTS + '/confirm', { batch: changed, courseOfferingId: course, fingerprint: preview.fingerprint }), 409, 'BATCH_CONFLICT')
})

test('CFR-01.01 the same pack from a file and from the API gives the same business data and one receipt', async () => {
  const data = { title: 'เทียบสองทาง', approval_date: '2026-11-20', approved_document_ref: 'DOC-9', member_refs: ['S-same-1', 'S-same-2'] }
  const viaApi = envelope('IF02', [project(data, `A${tag}`)])
  const viaFile = envelope('IF02', [project(data, `F${tag}`)])
  await confirmReceived((await deliver(viaApi, keys.P31)).import_batch_id)
  const preview = await (await post(PROJECTS + '/preview', { batch: viaFile, courseOfferingId: course })).json()
  assert.equal((await post(PROJECTS + '/confirm', { batch: viaFile, courseOfferingId: course, fingerprint: preview.fingerprint })).status, 201)
  const saved = async (name) => (await sql(`SELECT source.proposal_version, source.title, source.approval_date::text, source.document_ref, project.course_offering_id,
    record.data - 'projectRef' - 'advisor' AS data, replace(project.group_label, $1, '') AS label
    FROM p32.project_sources AS source JOIN p32.projects AS project USING (project_id) JOIN p32.import_records AS record ON record.source_record_id = source.source_record_id
    WHERE source.project_ref = 'PRJ-' || $1`, [name]))[0]
  assert.ok(await saved(`A${tag}`))
  assert.deepEqual(await saved(`A${tag}`), await saved(`F${tag}`))

  // นำเข้าจากไฟล์ไปแล้ว ผู้ส่งส่งแพ็กเดิมทาง API ได้ผลว่ารับแล้ว และแพ็กที่รออยู่ปิดเองเมื่อนำเข้าจากไฟล์
  assert.equal((await deliver(viaFile, keys.P31, 200)).status, 'committed')
  await expectError(send({ ...viaFile, records: [project({ title: 'ต่าง' }, `F${tag}`)] }), 409, 'BATCH_CONFLICT')
  const both = envelope('IF02', [project({}, `W${tag}`)])
  const waiting = await deliver(both, keys.P31)
  const check = await (await post(PROJECTS + '/preview', { batch: both, courseOfferingId: course })).json()
  assert.equal((await post(PROJECTS + '/confirm', { batch: both, courseOfferingId: course, fingerprint: check.fingerprint })).status, 201)
  assert.equal((await receipt(waiting.import_batch_id)).status, 'committed')
  assert.equal(await mine(both), undefined)
})

test('a bad pack is refused with the row and field, and nothing is stored', async () => {
  const before = await count('received_batches')
  const bad = await expectError(send(envelope('IF02', [project(), project({ approval_status: 'draft', member_refs: [] }, `X${tag}`)])), 422, 'VALIDATION_ERROR')
  assert.deepEqual(bad.errors.map(({ row, field }) => [row, field]), [[2, 'data.approval_status'], [2, 'data.member_refs']])
  assert.ok(bad.errors.every((error) => error.message))
  assert.deepEqual((await expectError(send(envelope('IF02', [project()], { target_system: 'P4' })), 422, 'VALIDATION_ERROR')).errors.map((error) => [error.row, error.field]), [[0, 'target_system']])
  await expectError(send(envelope('IF09', [project()])), 422, 'VALIDATION_ERROR')
  for (const body of ['[]', '{}', 'null']) assert.ok([400, 422].includes((await partner(API, { key: keys.P31, method: 'POST', body })).status), body)
  const many = await expectError(send(envelope('IF02', Array.from({ length: 300 }, (_, n) => project({ advisor_ref: '' }, `N${n}`)))), 422, 'VALIDATION_ERROR')
  assert.equal(many.errors.length, 100)
  assert.equal(await count('received_batches'), before)
})

test('rejecting needs a reason, tells the sender, and the batch cannot come in from a file afterwards', async () => {
  const pack = envelope('IF02', [project()])
  const { import_batch_id: receivedId } = await deliver(pack, keys.P31)
  const reject = (body, actor = manager, base = PROJECTS) => post(`${base}/received/${receivedId}/reject`, body, actor)
  await expectError(reject({}), 400, 'INVALID_IMPORT_REQUEST')
  await expectError(reject({ reason: 'ก'.repeat(501) }), 400, 'INVALID_IMPORT_REQUEST')
  await expectError(reject({ reason: 'ลอง' }, admin, REFERENCE), 404, 'RECEIVED_BATCH_NOT_FOUND')
  assert.equal((await reject({ reason: 'ลอง' }, student)).status, 403)
  assert.equal((await app.request(`${PROJECTS}/received/${receivedId}/reject`, { actor: manager, method: 'POST', json: { reason: 'x' }, headers: { 'X-CSRF-Token': 'x' } })).status, 403)
  assert.equal((await reject({ reason: 'ส่งผิดภาคเรียน' })).status, 204)
  await expectError(reject({ reason: 'ซ้ำ' }), 404, 'RECEIVED_BATCH_NOT_FOUND')

  const result = await receipt(receivedId)
  assert.deepEqual([result.status, result.accepted_count, result.rejected_count, result.committed_at], ['rejected', 0, 1, null])
  assert.deepEqual(result.errors, [{ row: 0, field: 'batch', message: 'ส่งผิดภาคเรียน' }])
  assert.deepEqual(await deliver(pack, keys.P31, 200), result)
  const { fingerprint } = await (await post(PROJECTS + '/preview', { batch: pack, courseOfferingId: course })).json()
  await expectError(post(PROJECTS + '/confirm', { batch: pack, courseOfferingId: course, fingerprint }), 409, 'BATCH_REJECTED')
})

test('only people who may import a pack can see or open it', async () => {
  const reference = envelope('IF01', [offering()])
  const { import_batch_id: referenceId } = await deliver(reference, keys.P1P2)
  assert.equal((await mine(reference, admin, REFERENCE)).canOpen, true)
  assert.equal(await mine(reference), undefined)
  await expectError(post(PROJECTS + '/preview', { receivedId: referenceId }), 404, 'RECEIVED_BATCH_NOT_FOUND')
  const imported = await confirmReceived(referenceId, { managers: { [`OFF-${tag}`]: manager } }, { actor: admin, base: REFERENCE })
  assert.equal(imported.status, 201, await imported.clone().text())
  assert.equal((await receipt(referenceId, keys.P1P2)).status, 'committed')

  // แพ็กที่ระบุรายวิชาของผู้ดูแลคนหนึ่ง อีกคนไม่เห็น ส่วนผู้ดูแลระบบรู้ว่ามีแต่เปิดไม่ได้
  const named = envelope('IF02', [project({ course_offering_id: `OFF-${tag}` })])
  const { import_batch_id: namedId } = await deliver(named, keys.P31)
  assert.ok(await mine(named))
  assert.equal(await mine(named, otherManager), undefined)
  await expectError(post(PROJECTS + '/preview', { receivedId: namedId }, otherManager), 404, 'RECEIVED_BATCH_NOT_FOUND')
  assert.equal((await mine(named, admin, REFERENCE)).canOpen, false)
  await expectError(post(REFERENCE + '/preview', { receivedId: namedId }, admin), 404, 'RECEIVED_BATCH_NOT_FOUND')

  // ภาคเรียนที่ไม่มีใครดูแล เห็นเฉพาะผู้ดูแลระบบ
  const elsewhere = envelope('IF02', [project({}, `Z${tag}`)], { period: { academic_year_id: 'AY2571', term_id: '1' } })
  await deliver(elsewhere, keys.P31)
  assert.equal(await mine(elsewhere), undefined)
  assert.equal((await mine(elsewhere, admin, REFERENCE)).canOpen, false)

  await expectError(post(PROJECTS + '/preview', { receivedId: 'x' }), 400, 'INVALID_IMPORT_REQUEST')
  await expectError(post(PROJECTS + '/preview', { receivedId: namedId, batch: named }), 400, 'INVALID_IMPORT_REQUEST')
})

test('CFR-01.04 the key is stored only as a digest and never reaches logs, pages or answers', async () => {
  const pack = envelope('IF02', [project()])
  await sql("CREATE FUNCTION p32.fail_receive() RETURNS TRIGGER LANGUAGE plpgsql AS $f$ BEGIN RAISE EXCEPTION 'fixture failure'; END $f$")
  await sql('CREATE TRIGGER fail_receive BEFORE INSERT ON p32.received_batches FOR EACH ROW EXECUTE FUNCTION p32.fail_receive()')
  let failed
  try { failed = await send(pack) } finally {
    await sql('DROP TRIGGER fail_receive ON p32.received_batches')
    await sql('DROP FUNCTION p32.fail_receive()')
  }
  const text = await failed.text()
  assert.equal(failed.status, 500)
  const { request_id: requestId } = JSON.parse(text)
  let logged = []
  for (let attempt = 0; attempt < 20 && logged.length === 0; attempt++) {
    await new Promise((resolve) => { setTimeout(resolve, 25) })
    logged = await sql('SELECT to_jsonb(entry)::text AS line FROM p32.system_errors AS entry WHERE request_id = $1', [requestId])
  }
  assert.equal(logged.length, 1)
  const stored = (await sql('SELECT to_jsonb(entry)::text AS line FROM p32.partner_api_keys AS entry')).map((row) => row.line).join()
  const page = await (await app.request(PROJECTS, { actor: manager })).text()
  for (const [name, content] of Object.entries({ text, log: logged[0].line, stored, page, list: (await keyCommand('list')).output })) {
    assert.ok(!content.includes(keys.P31) && !content.includes(keys.P1P2), name)
  }
  // ส่งแพ็กเดิมซ้ำหลังระบบขัดข้องได้ตามปกติ
  await deliver(pack, keys.P31)
})

test('wrong keys are slowed down per caller while a working partner elsewhere is not', async () => {
  const noise = { ip: '203.0.113.9' }
  for (let attempt = 0; attempt < 30; attempt++) assert.equal((await partner(`${API}/${id(1)}`, { key: 'p32_wrong', ...noise })).status, 401)
  await expectError(partner(`${API}/${id(1)}`, { key: keys.P31, ...noise }), 429, 'TOO_MANY_ATTEMPTS')
  assert.equal((await partner(`${API}/${id(1)}`, { key: keys.P31, ip: '203.0.113.10' })).status, 404)
})

test('the largest pack is accepted and at most 100 packs wait for one partner', async () => {
  const records = Array.from({ length: 5000 }, (_, n) => project({ title: 'โครงงานสมมติ '.repeat(5) }, `L${n}-${tag}`))
  assert.equal((await deliver(envelope('IF02', records), keys.P31)).accepted_count, 5000)
  await sql(`INSERT INTO p32.received_batches (interface_id, source_system, batch_id, academic_year, term_code, digest, checksum, record_count, content, key_id)
    SELECT 'IF02', 'P31', 'FILL-' || n, 2569, '2', 'x', repeat('a', 64), 1, '{"rows":[]}', key_id FROM generate_series(1, 100) AS n,
    (SELECT key_id FROM p32.partner_api_keys WHERE caller_system = 'P31' LIMIT 1) AS one`)
  try {
    await expectError(send(envelope('IF02', [project()])), 429, 'TOO_MANY_WAITING')
    assert.equal((await send(envelope('IF01', [offering()]), keys.P1P2)).status, 201)
  } finally { await sql("DELETE FROM p32.received_batches WHERE batch_id LIKE 'FILL-%'") }
})

test('key commands refuse unknown input, and the app role cannot read or create keys', async () => {
  for (const args of [[], ['issue'], ['issue', 'P4'], ['issue', 'P31', '0'], ['issue', 'P31', '366'], ['issue', 'P31', 'x'], ['issue', 'toString'], ['revoke', 'x']]) {
    const before = await count('partner_api_keys')
    assert.equal((await keyCommand(...args)).ok, false, args.join(' '))
    assert.equal(await count('partner_api_keys'), before)
  }
  for (const table of ['partner_api_keys', 'received_batches']) {
    await assert.rejects(database.query(`SELECT * FROM p32.${table}`), { code: '42501' }, table)
  }
  await assert.rejects(runPartnerKeyCommand(database, ['issue', 'P31'], () => {}), { code: '42501' })
})

test('the migration reverts only while no key exists', async () => {
  await assert.rejects(app.asOwner((db) => applyMigration(db, MIGRATION, 'down')), /Partner keys or received batches exist/)
  const clean = await createFixtureDatabase({ before: (file) => file > MIGRATION })
  try {
    await applyMigration(clean, MIGRATION, 'down')
    await applyMigration(clean, MIGRATION)
  } finally { await clean.close() }
})
