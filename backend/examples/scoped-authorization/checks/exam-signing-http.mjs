import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'
import { PDFDocument } from 'pdf-lib'
import sharp from 'sharp'
import { createExamRequestRepository } from '../../../src/modules/exam-requests/exam-request.repository.js'
import { createAdvisorReportRepository } from '../../../src/modules/reports/advisor-report.repository.js'
import { createPrivacyRepository } from '../../../src/modules/privacy/privacy.repository.js'
import { createSignatureRepository } from '../../../src/modules/signature/signature.repository.js'
import { addUser, applyMigration, createFixtureDatabase, id } from './support/fixture-database.mjs'
import { startHttpApp } from './support/http-app.mjs'

// CFR-07.03–07.08 กับการรับรองคำขอสอบ (ENG.P.03) ผ่าน Express จริงและฐานข้อมูลที่ลง migration ครบ
const MIGRATION = '1794466800000_add-exam-signatures.js'
const [advisor, colleague, student, manager] = [1, 2, 3, 4].map(id)
const course = id(90)
const FIELDS = {
  signature: { page: 1, x: 0.46, y: 0.7, width: 0.2 }, comment: { page: 1, x: 0.12, y: 0.66 }, date: { page: 1, x: 0.447, y: 0.79 },
}
const DETAILS = { fields: FIELDS, comment: 'เห็นควรให้สอบได้' }
let database, app, form, project = 100, projectId, requestId

async function makePdf(pages) {
  const document = await PDFDocument.create()
  for (let index = 0; index < pages; index += 1) document.addPage([595, 842])
  return Buffer.from(await document.save())
}

async function addRequest(version) {
  const { rows: [row] } = await app.asOwner((db) => db.query(`INSERT INTO p32.exam_requests
    (project_id, version_number, title, submitted_by, form_pdf, manuscript_pdf, supporting_pdf) VALUES ($1, $2, 'โครงงานสมมติ', $3, $4, $4, $4) RETURNING request_id`,
  [projectId, version, student, form]))
  requestId = row.request_id
}

before(async () => {
  database = await createFixtureDatabase()
  await addUser(database, advisor, { roles: ['advisor'], displayName: 'อาจารย์สมมติ' })
  await addUser(database, colleague, { roles: ['advisor'] })
  await addUser(database, student, { roles: ['student'] })
  await addUser(database, manager, { roles: ['course_manager'] })
  await database.query("INSERT INTO p32.course_offerings VALUES ($1, 'ENGSE212', 2569, '2')", [course])
  await database.query('INSERT INTO p32.course_manager_assignments VALUES ($1, $2)', [course, manager])
  form = await makePdf(2)
  app = await startHttpApp(database, (db) => ({
    privacyRepository: createPrivacyRepository(db), signatureRepository: createSignatureRepository(db),
    advisorReportRepository: createAdvisorReportRepository(db), examRequestRepository: createExamRequestRepository(db),
  }))
  for (const user of [advisor, colleague, student, manager]) await app.signIn(user)
  await addSignature()
})
beforeEach(async () => {
  project += 1
  projectId = id(project)
  await app.asOwner(async (db) => {
    await db.query("INSERT INTO p32.projects VALUES ($1, $2, 'Group ' || $3)", [projectId, course, String(project)])
    await db.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'advisor')", [projectId, student, advisor])
  })
  await addRequest(1)
})
after(async () => { await app?.close(); await database?.close() })

const json = async (response, status = 200) => {
  assert.equal(response.status, status, await response.clone().text())
  return response.json()
}
const code = async (response, status) => (await json(response, status)).code
const consent = (granted) => app.request('/api/v1/privacy/consents/signature', { actor: advisor, method: 'PUT', json: { granted, version: '0.5' } })
async function addSignature() {
  const ink = await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="160"><path d="M20 120 C 120 10 200 150 380 40" stroke="#123" stroke-width="8" fill="none"/></svg>')).png().toBuffer()
  await json(await consent(true))
  await json(await app.request('/api/v1/signature/image', { actor: advisor, method: 'PUT', form: { image: new File([ink], 'sign.png', { type: 'image/png' }) } }))
}
const base = () => '/api/v1/advisor/exam-requests/' + requestId
const layout = (actor = advisor) => app.request(base() + '/signature-layout', { actor })
const preview = (change, actor = advisor) => app.request(base() + '/signature-preview', { actor, method: 'POST', json: { ...DETAILS, page: 1, ...change } })
const sign = ({ actor = advisor, password = app.password, headers, ...change } = {}) =>
  app.request(base() + '/signature-approval', { actor, method: 'POST', headers, json: { ...DETAILS, ...change, password } })
const stored = () => app.asOwner(async (db) => (await db.query(`SELECT r.outcome, r.note, r.signed_pdf, s.reference, s.signed_by
  FROM p32.exam_advisor_reviews AS r LEFT JOIN p32.exam_signatures AS s USING (request_id) JOIN p32.exam_requests AS e USING (request_id)
  WHERE e.project_id = $1 ORDER BY e.version_number`, [projectId])).rows)

test('CFR-07.08 ENG.P.03 offers a signature, comment and date but no evaluation', async () => {
  const start = await json(await layout())
  assert.deepEqual(Object.keys(start.fields), ['signature', 'comment', 'date'])
  assert.equal(start.pages.length, 2)
  const response = await preview({ fields: start.fields })
  assert.equal(response.headers.get('content-type'), 'application/pdf')
  assert.equal((await PDFDocument.load(await response.arrayBuffer())).getPageCount(), 1)
  assert.deepEqual(await stored(), [])
})

test('CFR-07.04 CFR-07.07 signing certifies the request, keeps the comment as the note and passes the copy on', async () => {
  const { reference } = await json(await sign({ comment: ' เห็นควร\nให้สอบได้ ' }))
  const [row] = await stored()
  assert.deepEqual([row.outcome, row.note, row.reference, row.signed_by], ['certified', 'เห็นควร ให้สอบได้', reference, advisor])
  for (const [area, actor] of [['student', student], ['advisor', advisor], ['course-manager', manager]]) {
    const copy = await app.request(`/api/v1/${area}/exam-requests/${requestId}/certification`, { actor })
    assert.deepEqual(Buffer.from(await copy.arrayBuffer()), Buffer.from(row.signed_pdf), area)
  }
  const original = await app.request(base() + '/form', { actor: advisor })
  assert.deepEqual(Buffer.from(await original.arrayBuffer()), form)
  assert.equal(await code(await sign(), 409), 'EXAM_REVIEW_CONFLICT')
  assert.equal(await code(await layout(), 409), 'EXAM_REVIEW_CONFLICT')
})

test('CFR-07.02 only the assigned advisor can sign the request', async () => {
  for (const response of [await layout(colleague), await preview({}, colleague), await sign({ actor: colleague })]) {
    assert.equal(await code(response, 404), 'EXAM_REQUEST_NOT_FOUND')
  }
  for (const actor of [student, manager]) for (const response of [await layout(actor), await sign({ actor })]) assert.equal(response.status, 403)
  for (const area of ['student', 'course-manager']) {
    const response = await app.request(`/api/v1/${area}/exam-requests/${requestId}/signature-approval`, { actor: area === 'student' ? student : manager, method: 'POST', json: DETAILS })
    assert.equal(response.status, 404, area + ' has no signing route')
  }
  for (const headers of [{ 'X-CSRF-Token': '' }, { Origin: 'https://other.example' }]) assert.equal((await sign({ headers })).status, 403)
  assert.equal((await app.request('/api/v1/advisor/exam-requests/nope/signature-layout', { actor: advisor })).status, 400)
  assert.deepEqual(await stored(), [])
})

test('ENG.P.03 refuses an evaluation and incomplete details', async () => {
  assert.equal(await code(await sign({ evaluation: 'good' }), 400), 'INVALID_SIGNING_DETAILS')
  assert.equal(await code(await sign({ fields: { ...FIELDS, evaluation: { page: 1, x: 0.4, y: 0.7 } } }), 400), 'INVALID_SIGNATURE_PLACEMENT')
  assert.equal(await code(await sign({ comment: undefined }), 400), 'INVALID_SIGNING_DETAILS')
  assert.deepEqual(await stored(), [])
})

test('CFR-07.05 a new version needs its own certification', async () => {
  await json(await app.request(base() + '/return', { actor: advisor, method: 'POST', json: { note: 'แก้ชื่อเรื่อง' } }).then((response) => {
    assert.equal(response.status, 204)
    return Response.json({})
  }))
  assert.equal(await code(await sign(), 409), 'EXAM_REVIEW_CONFLICT', 'a returned version cannot be signed')
  await addRequest(2)
  await json(await sign())
  assert.deepEqual((await stored()).map((row) => row.outcome), ['changes_requested', 'certified'])
})

test('CFR-07.06 a PDF signed by hand is still accepted and has no system reference', async () => {
  const response = await app.request(base() + '/certification', { actor: advisor, method: 'POST', form: {
    confirmed: 'true', note: '', signed: new File([await makePdf(1)], 'signed.pdf', { type: 'application/pdf' }),
  } })
  assert.equal(response.status, 204, await response.text())
  assert.deepEqual((await stored()).map((row) => [row.outcome, row.reference]), [['certified', null]])
})

test('CFR-07.09 a picture withdrawn while the copy is being made cannot certify', async () => {
  const repository = createExamRequestRepository(database)
  const target = { userId: advisor, requestId }
  const material = await repository.getSigningMaterial(target)
  assert.equal(material.memberCount, 1)
  const certify = (extra) => repository.certifyWithSignature({ ...target, ...material, comment: '', pdf: form, reference: id(8), ...extra })
  assert.equal(await certify({ signedAt: new Date(Date.now() - 600_000) }), 'expired')
  assert.equal(await certify({ userId: colleague }), 'signature_changed')
  await json(await consent(false))
  assert.equal(await certify(), 'signature_changed')
  assert.equal(await code(await sign(), 409), 'SIGNATURE_REQUIRED')
  assert.deepEqual(await stored(), [])
  await addSignature()
  for (const query of ['SELECT * FROM p32.exam_signatures']) await assert.rejects(database.query(query), { code: '42501' })
  const { rows: [{ hidden }] } = await database.query('SELECT p32.count_advised_students($1, $2) AS hidden', [colleague, projectId])
  assert.equal(hidden, null)
})

test('CFR-07.03 wrong passwords create nothing and are counted together with reports', async () => {
  for (let index = 0; index < 4; index += 1) assert.equal(await code(await sign({ password: 'wrong' }), 403), 'PASSWORD_INCORRECT')
  const report = `/api/v1/advisor/reports/${projectId}/report-rounds/1/versions/1/signature-approval`
  const fields = { ...FIELDS, evaluation: { page: 1, x: 0.4, y: 0.7 } }
  assert.equal(await code(await app.request(report, { actor: advisor, method: 'POST', json: { ...DETAILS, fields, evaluation: 'good', password: 'wrong' } }), 403), 'PASSWORD_INCORRECT')
  assert.equal(await code(await sign(), 429), 'PASSWORD_RATE_LIMITED')
  assert.deepEqual(await stored(), [])
})

test('the migration keeps signing records and reverts cleanly when unused', async () => {
  await app.asOwner(() => assert.rejects(applyMigration(database, MIGRATION, 'down'), /signatures exist/i))
  const empty = await createFixtureDatabase()
  try {
    await applyMigration(empty, MIGRATION, 'down')
    await applyMigration(empty, MIGRATION, 'up')
  } finally { await empty.close() }
})
