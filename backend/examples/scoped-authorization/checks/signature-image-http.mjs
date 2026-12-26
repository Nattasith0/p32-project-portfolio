import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import sharp from 'sharp'
import { createPrivacyRepository } from '../../../src/modules/privacy/privacy.repository.js'
import { createSignatureRepository } from '../../../src/modules/signature/signature.repository.js'
import { addUser, applyMigration, createFixtureDatabase, id } from './support/fixture-database.mjs'
import { startHttpApp } from './support/http-app.mjs'

// CFR-07.01, 07.02 และ 07.09: รูปลายเซ็นของที่ปรึกษา ตรวจผ่าน Express จริง session/CSRF จริง และฐานข้อมูลที่ลง migration ครบ
const MIGRATION = '1794459600000_add-signature-images.js'
const EMAIL_MIGRATION = '1794470400000_add-email-notifications.js'
const WORK_EMAIL_MIGRATION = '1794481200000_extend-email-notifications.js'
const NOTICE_MIGRATION = '1794484800000_describe-email-content-in-notice.js'
const LINE_MIGRATION = '1794488400000_add-line-notifications.js'
const [advisor, colleague, student, admin, former] = [1, 2, 3, 4, 5].map(id)
let database, app, ink, otherInk

const drawing = (color, width = 400, height = 160) => sharp(Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><path d="M20 120 C 120 10 200 150 380 40" stroke="${color}" stroke-width="8" fill="none"/></svg>`))

before(async () => {
  database = await createFixtureDatabase()
  await addUser(database, advisor, { roles: ['advisor'] })
  await addUser(database, colleague, { roles: ['advisor', 'course_manager'] })
  await addUser(database, student, { roles: ['student'] })
  await addUser(database, admin, { roles: ['system_admin', 'course_manager', 'examiner'] })
  await addUser(database, former, { roles: ['advisor'] })
  ink = await drawing('#123').withMetadata({ exif: { IFD0: { Copyright: 'SECRET-METADATA' } } }).png().toBuffer()
  otherInk = await drawing('#a00').png().toBuffer()
  app = await startHttpApp(database, (db) => ({
    privacyRepository: createPrivacyRepository(db),
    signatureRepository: createSignatureRepository(db),
  }))
  for (const user of [advisor, colleague, student, admin, former]) await app.signIn(user)
})
after(async () => { await app?.close(); await database?.close() })

const api = (path, options) => app.request('/api/v1' + path, options)
const json = async (response, status = 200) => {
  assert.equal(response.status, status, await response.clone().text())
  return response.json()
}
const consent = (actor, granted, version = '0.5') =>
  api('/privacy/consents/signature', { actor, method: 'PUT', json: { granted, version } })
const upload = (actor, bytes = ink, { type = 'image/png', extra = {}, headers } = {}) =>
  api('/signature/image', { actor, method: 'PUT', headers, form: { image: new File([bytes], 'sign.png', { type }), ...extra } })
const status = async (actor) => (await json(await api('/signature', { actor }))).signature
const image = (actor) => api('/signature/image', { actor })
const remove = (actor, headers) => api('/signature/image', { actor, method: 'DELETE', headers })

test('CFR-07.01 the current notice names signature pictures and asks everyone to read it again', async () => {
  const { notice } = await json(await api('/privacy/notice'))
  assert.equal(notice.version, '0.5')
  assert.match(notice.content.consents.signature, /ลายเซ็น/)
  assert.match(JSON.stringify(notice.content.sections), /ลายเซ็น/)
  const { privacy } = await json(await api('/privacy/me', { actor: advisor }))
  assert.equal(privacy.acknowledgedAt, null)
  assert.deepEqual(privacy.consents.signature, { granted: false, at: null })
})

test('CFR-07.01 only an advisor can agree, and nothing is stored before agreeing', async () => {
  assert.equal((await json(await upload(advisor), 403)).code, 'CONSENT_REQUIRED')
  assert.equal((await json(await consent(student, true), 403)).code, 'FORBIDDEN')
  assert.equal((await json(await consent(admin, true), 403)).code, 'FORBIDDEN')
  assert.equal((await json(await upload(student), 403)).code, 'FORBIDDEN')
  assert.equal((await consent(advisor, true, '0.1')).status, 409)
  assert.equal((await consent(student, false)).status, 200, 'turning it off is always allowed')
  assert.deepEqual(await status(advisor), { uploadedAt: null })
  assert.equal((await image(advisor)).status, 404)
})

test('CFR-07.01 an advisor uploads, replaces and removes the picture', async () => {
  await json(await consent(advisor, true))
  const first = (await json(await upload(advisor))).signature.uploadedAt
  assert.ok(first)
  const response = await image(advisor)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), 'image/png')
  assert.match(response.headers.get('cache-control'), /no-store/)
  const stored = Buffer.from(await response.arrayBuffer())
  assert.equal(stored.includes('SECRET-METADATA'), false, 'metadata is removed')
  assert.equal((await sharp(stored).metadata()).hasAlpha, true, 'transparent background is kept')

  const second = (await json(await upload(advisor, otherInk))).signature.uploadedAt
  assert.ok(second > first)
  assert.notDeepEqual(Buffer.from(await (await image(advisor)).arrayBuffer()), stored)

  assert.deepEqual((await json(await remove(advisor))).signature, { uploadedAt: null })
  assert.equal((await image(advisor)).status, 404)
  assert.equal((await remove(advisor)).status, 200, 'removing twice is harmless')
  assert.equal((await upload(advisor)).status, 200, 'consent stays after removing the picture')
})

test('CFR-07.01 only a still PNG of at most 1 MiB with something drawn on it is accepted', async () => {
  const rejected = async (bytes, options) => assert.equal((await json(await upload(advisor, bytes, options), 400)).code, 'INVALID_SIGNATURE_IMAGE')
  const before = await status(advisor)
  await rejected(await drawing('#123').jpeg().toBuffer())
  await rejected(await drawing('#123').jpeg().toBuffer(), { type: 'image/jpeg' })
  await rejected(await drawing('#123').webp().toBuffer(), { type: 'image/webp' })
  await rejected(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))
  await rejected(ink.subarray(0, 200))
  await rejected(Buffer.alloc(0))
  await rejected(await sharp({ create: { width: 300, height: 100, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer())
  await rejected(await sharp({ create: { width: 300, height: 100, channels: 3, background: '#fff' } }).png().toBuffer())
  await rejected(ink, { extra: { userId: colleague } })
  const chunk = Buffer.alloc(20)
  chunk.writeUInt32BE(8, 0); chunk.write('acTL', 4, 'latin1')
  await rejected(Buffer.concat([ink.subarray(0, 33), chunk, ink.subarray(33)]))

  const limit = 1024 * 1024
  const pad = (size) => Buffer.concat([ink, Buffer.alloc(size - ink.length)])
  assert.equal((await json(await upload(advisor, pad(limit + 1)), 413)).code, 'PAYLOAD_TOO_LARGE')
  assert.equal((await json(await upload(advisor, Buffer.alloc(2 * limit)), 413)).code, 'PAYLOAD_TOO_LARGE')
  assert.deepEqual(await status(advisor), before, 'a rejected file keeps the old picture')
  assert.equal((await upload(advisor, pad(limit))).status, 200, 'exactly 1 MiB passes')
})

test('CFR-07.02 nobody but the owner can open or change the picture', async () => {
  for (const other of [colleague, student, admin]) {
    assert.deepEqual(await status(other), { uploadedAt: null })
    assert.equal((await image(other)).status, 404)
    await remove(other)
  }
  assert.equal((await image(advisor)).status, 200)
  assert.equal((await api('/signature')).status, 401)
  assert.equal((await image()).status, 401)
  assert.equal((await api('/signature?userId=' + advisor, { actor: colleague })).status, 400)
  assert.equal((await api('/signature/image?userId=' + advisor, { actor: colleague })).status, 400)
  assert.equal((await api('/signature/image?v=1766540000000', { actor: advisor })).status, 200)
  for (const headers of [{ 'X-CSRF-Token': '' }, { Origin: 'https://other.example' }]) {
    assert.equal((await upload(advisor, ink, { headers })).status, 403)
    assert.equal((await remove(advisor, headers)).status, 403)
  }
  assert.equal((await image(advisor)).status, 200)
  for (const statement of ['SELECT * FROM p32.signature_images', 'DELETE FROM p32.signature_images', 'UPDATE p32.signature_images SET uploaded_at = now()']) {
    await assert.rejects(database.query(statement), { code: '42501' }, statement)
  }
})

test('CFR-07.09 withdrawing deletes the picture for good and keeps the history', async () => {
  await json(await consent(advisor, false))
  assert.equal((await image(advisor)).status, 404)
  assert.equal(await app.asOwner(async (db) => (await db.query('SELECT * FROM p32.signature_images WHERE user_id = $1', [advisor])).rows.length), 0)
  assert.equal((await upload(advisor)).status, 403)
  await json(await consent(advisor, true))
  assert.equal((await image(advisor)).status, 404, 'agreeing again does not bring it back')
  assert.deepEqual(await app.asOwner(async (db) => (await db.query(
    "SELECT granted FROM p32.consent_events WHERE user_id = $1 AND purpose = 'signature' ORDER BY event_id", [advisor])).rows.map((row) => row.granted)),
  [true, false, true])
})

test('a person who is no longer an advisor cannot upload but can still withdraw', async () => {
  await json(await consent(former, true))
  await json(await upload(former))
  await app.asOwner((db) => db.query("DELETE FROM p32.user_roles WHERE user_id = $1", [former]))
  assert.equal((await upload(former)).status, 403)
  await json(await consent(former, false))
  assert.deepEqual(await status(former), { uploadedAt: null })
})

test('the migration keeps signature evidence and reverts cleanly when unused', async () => {
  await app.asOwner(() => assert.rejects(applyMigration(database, MIGRATION, 'down'), /signature|0\.2/i))
  const empty = await createFixtureDatabase()
  try {
    await addUser(empty, advisor, { roles: ['advisor'] })
    await applyMigration(empty, LINE_MIGRATION, 'down')
    await applyMigration(empty, NOTICE_MIGRATION, 'down')
    await applyMigration(empty, WORK_EMAIL_MIGRATION, 'down')
    await applyMigration(empty, EMAIL_MIGRATION, 'down')
    await applyMigration(empty, MIGRATION, 'down')
    const read = async () => (await empty.query('SELECT p32.current_privacy_notice() AS notice, p32.get_my_privacy($1) AS mine', [advisor])).rows[0]
    let { notice, mine } = await read()
    assert.equal(notice.version, '0.1')
    assert.deepEqual(Object.keys(mine.consents).sort(), ['avatar', 'portfolio_share'])
    await applyMigration(empty, MIGRATION, 'up')
    ;({ notice, mine } = await read())
    assert.equal(notice.version, '0.2')
    assert.deepEqual(Object.keys(mine.consents).sort(), ['avatar', 'portfolio_share', 'signature'])
  } finally { await empty.close() }
})
