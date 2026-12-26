import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { after, before, beforeEach, test } from 'node:test'
import { PDFDocument, StandardFonts, degrees } from 'pdf-lib'
import sharp from 'sharp'
import { createAdvisorReportRepository } from '../../../src/modules/reports/advisor-report.repository.js'
import { createCourseManagerReportRepository } from '../../../src/modules/reports/course-manager-report.repository.js'
import { createReportSubmissionRepository } from '../../../src/modules/reports/report-submission.repository.js'
import { createPrivacyRepository } from '../../../src/modules/privacy/privacy.repository.js'
import { createSignatureRepository } from '../../../src/modules/signature/signature.repository.js'
import { readPdfPages, signPdf } from '../../../src/modules/signature/pdf-signing.js'
import { addUser, applyMigration, createFixtureDatabase, id } from './support/fixture-database.mjs'
import { startHttpApp } from './support/http-app.mjs'

// CFR-07.03–07.09 กับรายงานความก้าวหน้า ผ่าน Express จริงและฐานข้อมูลที่ลง migration ครบ
const MIGRATION = '1794463200000_add-report-signatures.js'
const [advisor, colleague, student, manager, unsigned] = [1, 2, 3, 4, 5].map(id)
const course = id(90)
const FIELDS = {
  signature: { page: 2, x: 0.55, y: 0.7, width: 0.35 }, comment: { page: 1, x: 0.12, y: 0.71 },
  evaluation: { page: 1, x: 0.46, y: 0.775 }, date: { page: 2, x: 0.46, y: 0.87 },
}
const DETAILS = { fields: FIELDS, comment: 'ทำได้ตามแผน น้ำเสียงรายงานชัดเจน', evaluation: 'good' }
const withField = (name, change) => ({ fields: { ...FIELDS, [name]: { ...FIELDS[name], ...change } } })
let database, app, ink, report, plainPdf, project = 100, projectId

async function makePdf(pages = 2) {
  const document = await PDFDocument.create()
  const font = await document.embedFont(StandardFonts.Helvetica)
  for (let index = 0; index < pages; index += 1) document.addPage([595, 842]).drawText(`ORIGINAL PAGE ${index + 1}`, { x: 60, y: 760, font })
  return Buffer.from(await document.save())
}

const addVersion = (version, pdf = report) => app.asOwner((db) => db.query(
  'INSERT INTO p32.report_versions (project_id, round_number, version_number, submitted_by, document_pdf) VALUES ($1, 1, $2, $3, $4)',
  [projectId, version, student, pdf]))

async function newProject(pdf = report, owner = advisor) {
  project += 1
  projectId = id(project)
  await app.asOwner(async (db) => {
    await db.query("INSERT INTO p32.projects VALUES ($1, $2, 'Group ' || $3)", [projectId, course, String(project)])
    await db.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'advisor')", [projectId, student, owner])
    await db.query('INSERT INTO p32.report_rounds (project_id, round_number) VALUES ($1, 1)', [projectId])
  })
  await addVersion(1, pdf)
}

before(async () => {
  database = await createFixtureDatabase()
  await addUser(database, advisor, { roles: ['advisor'], displayName: 'อาจารย์สมมติ น้ำทิพย์' })
  await addUser(database, colleague, { roles: ['advisor'] })
  await addUser(database, unsigned, { roles: ['advisor'] })
  await addUser(database, student, { roles: ['student'] })
  for (const member of [6, 7]) await addUser(database, id(member), { roles: ['student'] })
  await addUser(database, manager, { roles: ['course_manager'] })
  await database.query("INSERT INTO p32.course_offerings VALUES ($1, 'ENGSE212', 2569, '2')", [course])
  await database.query('INSERT INTO p32.course_manager_assignments VALUES ($1, $2)', [course, manager])
  ink = await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="160"><path d="M20 120 C 120 10 200 150 380 40" stroke="#123" stroke-width="8" fill="none"/></svg>')).png().toBuffer()
  report = await makePdf()
  plainPdf = await makePdf(3)
  app = await startHttpApp(database, (db) => ({
    privacyRepository: createPrivacyRepository(db), signatureRepository: createSignatureRepository(db),
    advisorReportRepository: createAdvisorReportRepository(db), courseManagerReportRepository: createCourseManagerReportRepository(db),
    reportSubmissionRepository: createReportSubmissionRepository(db),
  }))
  for (const user of [advisor, colleague, unsigned, student, manager]) await app.signIn(user)
  for (const user of [advisor, colleague]) await addSignature(user)
})
beforeEach(() => newProject())
after(async () => { await app?.close(); await database?.close() })

const json = async (response, status = 200) => {
  assert.equal(response.status, status, await response.clone().text())
  return response.json()
}
const bytes = async (response) => Buffer.from(await response.arrayBuffer())
const consent = (actor, granted) => app.request('/api/v1/privacy/consents/signature', { actor, method: 'PUT', json: { granted, version: '0.5' } })
const upload = (actor) => app.request('/api/v1/signature/image', { actor, method: 'PUT', form: { image: new File([ink], 'sign.png', { type: 'image/png' }) } })
async function addSignature(actor) {
  await json(await consent(actor, true))
  await json(await upload(actor))
}
const base = (version = 1) => `/api/v1/advisor/reports/${projectId}/report-rounds/1/versions/${version}`
const layout = (actor = advisor, version) => app.request(base(version) + '/signature-layout', { actor })
const preview = (change, actor = advisor) => app.request(base() + '/signature-preview', { actor, method: 'POST', json: { ...DETAILS, page: 2, ...change } })
const sign = ({ actor = advisor, version, password = app.password, headers, ...change } = {}) =>
  app.request(base(version) + '/signature-approval', { actor, method: 'POST', headers, json: { ...DETAILS, ...change, password } })
const code = async (response, status) => (await json(response, status)).code
const stored = () => app.asOwner(async (db) => ({
  reviews: (await db.query('SELECT version_number, decision FROM p32.report_reviews WHERE project_id = $1 ORDER BY 1', [projectId])).rows,
  signatures: (await db.query(`SELECT s.reference, s.signed_by, s.signed_at, d.version_number, d.signed_pdf FROM p32.report_signatures AS s
    JOIN p32.report_approval_documents AS d USING (evidence_id) WHERE d.project_id = $1`, [projectId])).rows,
  originals: (await db.query('SELECT document_pdf FROM p32.report_versions WHERE project_id = $1 ORDER BY version_number', [projectId])).rows,
}))
const nothingStored = async () => assert.deepEqual((({ reviews, signatures }) => ({ reviews, signatures }))(await stored()), { reviews: [], signatures: [] })

test('CFR-07.08 the starting position is offered and the preview shows the chosen page without storing anything', async () => {
  const start = await json(await layout())
  assert.deepEqual(start.pages, [{ width: 595, height: 842 }, { width: 595, height: 842 }])
  assert.deepEqual(Object.keys(start.fields), ['signature', 'comment', 'evaluation', 'date'])
  assert.deepEqual(Object.values(start.fields).map((field) => field.page), [1, 1, 1, 1])
  assert.deepEqual(Object.keys(start.sizes), ['comment', 'evaluation', 'date'])
  const response = await preview({ fields: start.fields, page: 1, evaluation: null })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), 'application/pdf')
  assert.match(response.headers.get('cache-control'), /no-store/)
  assert.equal((await PDFDocument.load(await bytes(response))).getPageCount(), 1)
  const moved = await bytes(await preview(withField('signature', { x: 0.1 })))
  assert.notDeepEqual(moved, await bytes(await preview()))
  await nothingStored()
})

test('CFR-07.04 signing stores a copy with a reference, keeps the original and passes it on', async () => {
  const { reference } = await json(await sign())
  const { reviews, signatures: [row], originals } = await stored()
  assert.deepEqual(reviews, [{ version_number: 1, decision: 'approved' }])
  assert.equal(row.reference, reference)
  assert.equal(row.signed_by, advisor)
  assert.ok(Math.abs(Date.now() - row.signed_at) < 60_000)
  assert.deepEqual(Buffer.from(originals[0].document_pdf), report)
  const copy = Buffer.from(row.signed_pdf)
  assert.equal((await PDFDocument.load(copy)).getPageCount(), 2)
  const forManager = await app.request(`/api/v1/course-manager/reports/${projectId}/report-rounds/1/versions/1/pdf`, { actor: manager })
  assert.equal(forManager.status, 200)
  assert.deepEqual(await bytes(forManager), copy)
  assert.equal(await code(await sign(), 409), 'REPORT_NOT_PENDING')
  assert.equal(await code(await layout(), 409), 'REPORT_NOT_PENDING')
})

test('AC-CFR-05 CFR-07.03 a wrong password creates nothing and the report still waits', async () => {
  for (const password of ['wrong', '', 5, null, 'x'.repeat(5000)]) {
    assert.equal(await code(await sign({ actor: colleague, password }), 403), 'PASSWORD_INCORRECT')
  }
  assert.equal(await code(await sign({ actor: colleague }), 429), 'PASSWORD_RATE_LIMITED', 'the right password is refused too after five failures')
  await nothingStored()
  assert.equal(await code(await sign({ password: 'wrong' }), 403), 'PASSWORD_INCORRECT')
  await nothingStored()
  assert.equal((await sign()).status, 200, 'another account is not blocked, and the report was still waiting')
})

test('CFR-07.02 only the advisor of the project can sign, with their own picture', async () => {
  for (const actor of [student, manager]) {
    for (const response of [await layout(actor), await preview({}, actor), await sign({ actor })]) assert.equal(response.status, 403)
  }
  assert.equal(await code(await layout(colleague), 404), 'REPORT_NOT_FOUND')
  assert.equal(await code(await preview({}, colleague), 404), 'REPORT_NOT_FOUND')
  assert.equal((await layout(null)).status, 401)
  for (const headers of [{ 'X-CSRF-Token': '' }, { Origin: 'https://other.example' }]) assert.equal((await sign({ headers })).status, 403)
  await nothingStored()
  await newProject(report, unsigned)
  assert.equal(await code(await layout(unsigned), 409), 'SIGNATURE_REQUIRED')
  assert.equal(await code(await sign({ actor: unsigned }), 409), 'SIGNATURE_REQUIRED')
  await nothingStored()
  await assert.rejects(database.query('SELECT * FROM p32.report_signatures'), { code: '42501' })
})

test('CFR-07.05 a new version needs its own approval and gets its own reference', async () => {
  const first = await json(await sign())
  await addVersion(2, plainPdf)
  assert.equal(await code(await sign(), 409), 'REPORT_NOT_PENDING')
  assert.deepEqual((await stored()).reviews.map((row) => row.version_number), [1])
  assert.equal((await json(await layout(advisor, 2))).pages.length, 3)
  const second = await json(await sign({ version: 2 }))
  assert.notEqual(second.reference, first.reference)
  assert.equal((await stored()).signatures.length, 2)
})

test('CFR-07.06 a PDF signed by hand is still accepted and has no system reference', async () => {
  const response = await app.request(base() + '/signed-approval', {
    actor: advisor, method: 'POST', body: plainPdf, headers: { 'Content-Type': 'application/pdf', 'X-P32-Signed-PDF-Confirmed': 'true' },
  })
  assert.equal(response.status, 204)
  const { reviews, signatures } = await stored()
  assert.equal(reviews.length, 1)
  assert.deepEqual(signatures, [])
})

test('a position outside the document is refused', async () => {
  const { evaluation, ...incomplete } = FIELDS
  assert.ok(evaluation)
  for (const wrong of [
    ...[{ page: 0 }, { page: 3 }, { page: 1.5 }, { x: 1.1 }, { y: -0.1 }, { width: 0.05 }, { width: 0.9 }, { page: '1' }, { extra: 1 }].map((change) => withField('signature', change)),
    withField('date', { page: 3 }), withField('comment', { width: 0.2 }), { fields: incomplete }, { fields: null },
  ]) assert.equal(await code(await sign(wrong), 400), 'INVALID_SIGNATURE_PLACEMENT', JSON.stringify(wrong))
  for (const wrong of [{ page: 3 }, { page: '1' }, withField('signature', { x: 'NaN' })]) assert.equal((await preview(wrong)).status, 400)
  await nothingStored()
})

test('CFR-07.07 the comment, evaluation and date are written where the advisor puts them', async () => {
  const page = async (change) => bytes(await preview({ page: 1, ...change }))
  const plain = await page({ comment: '', evaluation: null })
  assert.notDeepEqual(await page({ evaluation: null }), plain, 'the comment is drawn')
  const choices = await Promise.all(['excellent', 'good', 'fair', 'pass', 'improve'].map((evaluation) => page({ comment: '', evaluation })))
  assert.equal(new Set([plain, ...choices].map(String)).size, 6, 'every evaluation is marked in its own place')
  const dated = await bytes(await preview({}))
  assert.notDeepEqual(await bytes(await preview(withField('date', { page: 1 }))), dated, 'the date is drawn on its own page')
  await nothingStored()
  assert.equal((await sign({ comment: '  ' })).status, 200, 'the comment may be left empty')
})

test('CFR-07.07 a report needs an evaluation and a comment that fits the form', async () => {
  for (const wrong of [{ evaluation: null }, { evaluation: 'best' }, { evaluation: ['good'] }, { comment: null }, { comment: 'ก'.repeat(501) }, { comment: 'a\0b' }, { userId: colleague }]) {
    assert.equal(await code(await sign(wrong), 400), 'INVALID_SIGNING_DETAILS', JSON.stringify(wrong).slice(0, 80))
  }
  const long = 'ความเห็นของอาจารย์ที่ปรึกษา '.repeat(15)
  assert.equal(await code(await preview({ page: 1, comment: long }), 422), 'SIGNING_COMMENT_TOO_LONG')
  assert.equal(await code(await sign({ comment: long }), 422), 'SIGNING_COMMENT_TOO_LONG')
  await nothingStored()
  assert.equal((await sign({ comment: 'ก'.repeat(120) })).status, 200, 'a word longer than a line is split')
})

test('CFR-07.08 a group of three starts with the advisor signature on page 2 of ENG.P.01', async () => {
  await app.asOwner((db) => db.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'student')", [projectId, id(6), id(7)]))
  const { fields } = await json(await layout())
  assert.deepEqual([fields.signature.page, fields.date.page, fields.comment.page, fields.evaluation.page], [2, 2, 1, 1])
  assert.equal((await sign({ fields })).status, 200)
})

test('a file the system cannot sign is left for signing by hand', async () => {
  await newProject(Buffer.from('%PDF-1.7\nnot really a pdf'))
  assert.equal(await code(await layout(), 422), 'PDF_NOT_SIGNABLE')
  assert.equal(await code(await sign(), 422), 'PDF_NOT_SIGNABLE')
  await nothingStored()
  const noise = await PDFDocument.create()
  noise.addPage(); noise.addPage()
  await noise.attach(randomBytes(5_238_000), 'noise.bin')
  const large = Buffer.from(await noise.save())
  assert.ok(large.length <= 5_242_880, 'the original itself is within the limit')
  await newProject(large)
  assert.equal(await code(await sign(), 422), 'SIGNED_PDF_TOO_LARGE')
  await nothingStored()
  assert.deepEqual(await readPdfPages(report, 1), { failure: 'unsupported' }, 'a file that takes too long is stopped')
})

test('rotated and cropped pages are signed the way the reader sees them', async () => {
  const document = await PDFDocument.create()
  for (const angle of [0, 90, 180, 270]) document.addPage([595, 842]).setRotation(degrees(angle))
  document.getPage(1).setCropBox(30, 40, 500, 700)
  const pdf = Buffer.from(await document.save())
  assert.deepEqual((await readPdfPages(pdf)).result, [{ width: 595, height: 842 }, { width: 700, height: 500 }, { width: 595, height: 842 }, { width: 842, height: 595 }])
  for (const page of [1, 2, 3, 4]) {
    assert.ok((await signPdf({ pdf, image: ink, name: 'ผู้ลงนาม', signedAt: new Date(), reference: id(7),
      ...DETAILS, fields: Object.fromEntries(Object.entries(FIELDS).map(([name, field]) => [name, { ...field, page }])) })).result)
  }
})

test('CFR-07.09 withdrawing stops signing and keeps copies that were already signed', async () => {
  await json(await sign())
  const signed = (await stored()).signatures[0].signed_pdf
  const signedProject = projectId
  await newProject()
  const repository = createAdvisorReportRepository(database)
  const target = { userId: advisor, projectId, roundNumber: 1, versionNumber: 1 }
  const material = await repository.getSigningMaterial(target)
  const approve = (extra = {}) => repository.approveWithSignature({ ...target, ...material, pdf: plainPdf, reference: id(8), ...extra })
  assert.equal(await approve({ signedAt: new Date(Date.now() - 600_000) }), 'expired')
  await json(await upload(advisor))
  assert.equal(await approve(), 'signature_changed', 'the picture was replaced while the copy was being made')
  await json(await consent(advisor, false))
  assert.equal(await approve(), 'signature_changed')
  assert.equal(await code(await sign(), 409), 'SIGNATURE_REQUIRED')
  await nothingStored()
  projectId = signedProject
  assert.deepEqual((await stored()).signatures[0].signed_pdf, signed)
  await addSignature(advisor)
})

test('the migration keeps signing records and reverts cleanly when unused', async () => {
  await app.asOwner(() => assert.rejects(applyMigration(database, MIGRATION, 'down'), /signatures exist/i))
  const empty = await createFixtureDatabase()
  try {
    await applyMigration(empty, MIGRATION, 'down')
    await applyMigration(empty, MIGRATION, 'up')
  } finally { await empty.close() }
})
