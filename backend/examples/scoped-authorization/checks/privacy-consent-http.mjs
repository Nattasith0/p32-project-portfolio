import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import sharp from 'sharp'
import { createPortfolioRepository } from '../../../src/modules/portfolio/portfolio.repository.js'
import { createPortfolioViewerRepository } from '../../../src/modules/portfolio/portfolio-viewer.repository.js'
import { createPrivacyRepository } from '../../../src/modules/privacy/privacy.repository.js'
import { createProfileRepository } from '../../../src/modules/profile/profile.repository.js'
import { addUser, applyMigration, createFixtureDatabase, id } from './support/fixture-database.mjs'
import { startHttpApp } from './support/http-app.mjs'

// ประกาศความเป็นส่วนตัวและความยินยอม: ตรวจผ่าน Express จริง session/CSRF จริง และฐานข้อมูลที่ลง migration ครบ
const MIGRATION = '1794456000000_add-privacy-notice-consent.js'
const [owner, legacy, advisor, viewer] = [1, 2, 3, 4].map(id)
const [offering, project] = [11, 21].map(id)
let database, app, webp

before(async () => {
  database = await createFixtureDatabase()
  await addUser(database, owner, { roles: ['student'] })
  await addUser(database, legacy, { roles: ['student'] })
  await addUser(database, advisor, { roles: ['advisor'] })
  await addUser(database, viewer, { roles: ['portfolio_viewer'] })
  await database.query("INSERT INTO p32.course_offerings VALUES ($1, 'PRIV', 2569, '1')", [offering])
  await database.query("INSERT INTO p32.projects VALUES ($1, $2, 'กลุ่มทดสอบ')", [project, offering])
  await database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'student')", [project, owner, legacy])
  await database.query("INSERT INTO p32.internal_student_statuses (user_id, source, status) VALUES ($1, 'fixture', 'verified')", [viewer])
  await database.query("UPDATE p32.internal_student_status_sources SET enabled = TRUE WHERE source = 'fixture'")
  webp = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#c33' } }).webp().toBuffer()
  app = await startHttpApp(database, (db) => ({
    portfolioRepository: createPortfolioRepository(db),
    portfolioViewerRepository: createPortfolioViewerRepository(db),
    privacyRepository: createPrivacyRepository(db),
    profileRepository: createProfileRepository(db),
  }))
  for (const user of [owner, legacy, advisor, viewer]) await app.signIn(user)
})
after(async () => { await app?.close(); await database?.close() })

const api = (path, options) => app.request('/api/v1' + path, options)
const json = async (response, status = 200) => {
  assert.equal(response.status, status, await response.clone().text())
  return response.json()
}
const me = async (actor) => (await json(await api('/privacy/me', { actor }))).privacy
const consent = (actor, purpose, granted, version = '0.5') =>
  api('/privacy/consents/' + purpose, { actor, method: 'PUT', json: { granted, version } })
const revisionOfProfile = async (actor) => (await json(await api('/profile', { actor }))).profile.revision
const upload = async (actor) => api('/profile/avatar', {
  actor, method: 'PUT',
  form: { revision: String(await revisionOfProfile(actor)), image: new File([webp], 'a.webp', { type: 'image/webp' }) },
})
const draftPath = `/student/portfolio/projects/${project}`
const draftOf = async (actor) => (await json(await api(draftPath, { actor }))).draft
async function share(actor, shareWork) {
  if (!await draftOf(actor)) {
    assert.equal((await api(draftPath, { actor, method: 'PUT', json: { revision: 0, title: 'ผลงานทดสอบ', summary: 'สรุป', contribution: 'ทำ API', skills: ['SQL'], collaborators: null } })).status, 204)
  }
  return api(draftPath + '/sharing', { actor, method: 'PUT', json: { revision: (await draftOf(actor)).revision, shareWork, shareFile: false } })
}
const sharedItems = async () => (await json(await api('/portfolio/shared', { actor: viewer }))).items

test('the current notice is readable before login and names what is collected', async () => {
  const response = await api('/privacy/notice')
  assert.equal(response.headers.get('cache-control').startsWith('no-store'), true)
  const { notice } = await json(response)
  assert.equal(notice.version, '0.5')
  assert.equal(notice.content.sections.length, 6)
  assert.deepEqual(Object.keys(notice.content.consents).sort(), ['avatar', 'portfolio_share', 'signature'])
})

test('acknowledgement is per account, needs CSRF and the current version, and keeps the first time', async () => {
  const post = (actor, body, headers) => api('/privacy/acknowledgement', { actor, method: 'POST', json: body, headers })
  assert.equal((await api('/privacy/me')).status, 401)
  assert.deepEqual(await me(owner), {
    noticeVersion: '0.5', acknowledgedAt: null,
    consents: { avatar: { granted: false, at: null }, portfolio_share: { granted: false, at: null }, signature: { granted: false, at: null } },
  })
  assert.equal((await post(null, { version: '0.5' })).status, 401)
  assert.equal((await post(owner, { version: '0.5' }, { 'X-CSRF-Token': '' })).status, 403)
  assert.equal((await post(owner, { version: '0.5' }, { Origin: 'https://other.example' })).status, 403)
  assert.equal((await post(owner, { version: '0.5', userId: advisor })).status, 400)
  assert.equal((await json(await post(owner, { version: '0.0' }), 409)).code, 'PRIVACY_NOTICE_CHANGED')

  const first = (await json(await post(owner, { version: '0.5' }))).privacy.acknowledgedAt
  assert.ok(first)
  assert.equal((await json(await post(owner, { version: '0.5' }))).privacy.acknowledgedAt, first)
  assert.equal((await me(advisor)).acknowledgedAt, null)
})

test('a picture needs consent, and withdrawing deletes it for good', async () => {
  assert.equal((await json(await upload(owner), 403)).code, 'CONSENT_REQUIRED')
  assert.equal((await json(await consent(owner, 'avatar', true))).privacy.consents.avatar.granted, true)
  assert.equal((await json(await upload(owner))).profile.avatarVersion, 1)
  assert.equal((await api('/profile/avatar', { actor: owner })).status, 200)

  assert.equal((await json(await consent(owner, 'avatar', false))).privacy.consents.avatar.granted, false)
  assert.equal((await api('/profile/avatar', { actor: owner })).status, 404)
  assert.equal((await json(await api('/profile', { actor: owner }))).profile.avatarVersion, null)
  await json(await consent(owner, 'avatar', true))
  assert.equal((await api('/profile/avatar', { actor: owner })).status, 404, 'consenting again does not bring the old picture back')
})

test('sharing needs consent, and withdrawing closes every shared work at once', async () => {
  assert.equal((await json(await share(owner, true), 403)).code, 'CONSENT_REQUIRED')
  assert.equal((await share(owner, false)).status, 204, 'turning sharing off never needs consent')
  await json(await consent(owner, 'portfolio_share', true))
  assert.equal((await share(owner, true)).status, 204)
  assert.equal((await sharedItems()).length, 1)

  await json(await consent(owner, 'portfolio_share', false))
  assert.deepEqual(await sharedItems(), [])
  assert.equal((await draftOf(owner)).shareWork, false)
})

test('pictures and sharing saved before consent existed stay hidden until the owner agrees', async () => {
  assert.equal((await share(legacy, false)).status, 204)
  await app.asOwner(async (db) => {
    await db.query('INSERT INTO p32.user_profiles (user_id, avatar_webp, avatar_version) VALUES ($1, $2, 1)', [legacy, webp])
    await db.query('UPDATE p32.portfolio_drafts SET share_work = TRUE, revision = revision + 1 WHERE owner_id = $1', [legacy])
  })
  assert.equal((await api('/profile/avatar', { actor: legacy })).status, 404)
  assert.deepEqual(await sharedItems(), [])

  await json(await consent(legacy, 'portfolio_share', true))
  const [item] = await sharedItems()
  assert.equal(item.owner.avatarVersion, null, 'sharing consent does not include the picture')
  assert.equal((await api(`/portfolio/shared/${item.shareId}/owner-avatar`, { actor: viewer })).status, 404)

  await json(await consent(legacy, 'avatar', true))
  assert.equal((await sharedItems())[0].owner.avatarVersion, 1)
  assert.equal((await api(`/portfolio/shared/${item.shareId}/owner-avatar`, { actor: viewer })).status, 200)
  assert.equal((await api('/profile/avatar', { actor: legacy })).status, 200)
})

test('consent input is checked and the history can only be added to', async () => {
  assert.equal((await consent(owner, 'email', true)).status, 400)
  assert.equal((await api('/privacy/consents/avatar', { actor: owner, method: 'PUT', json: { granted: 'yes', version: '0.5' } })).status, 400)
  assert.equal((await consent(owner, 'avatar', true, '0.0')).status, 409)
  assert.equal((await api('/privacy/consents/avatar', { actor: owner, method: 'PUT', json: { granted: true, version: '0.5' }, headers: { 'X-CSRF-Token': '' } })).status, 403)

  const history = () => app.asOwner(async (db) => (await db.query(
    "SELECT granted FROM p32.consent_events WHERE user_id = $1 AND purpose = 'avatar' ORDER BY event_id", [owner])).rows.map((row) => row.granted))
  await json(await consent(owner, 'avatar', true))
  assert.deepEqual(await history(), [true, false, true], 'repeating the current choice adds nothing')

  for (const statement of [
    'SELECT * FROM p32.consent_events', 'DELETE FROM p32.consent_events', 'UPDATE p32.consent_events SET granted = TRUE',
    'SELECT * FROM p32.privacy_acknowledgements', 'DELETE FROM p32.privacy_acknowledgements',
    "UPDATE p32.privacy_notices SET version = '9'",
    'SELECT p32.set_my_avatar_unchecked(NULL, NULL, NULL)', 'SELECT p32.set_portfolio_sharing_unchecked(NULL, NULL, NULL, NULL, NULL)',
  ]) await assert.rejects(database.query(statement), { code: '42501' }, statement)
})

test('the migration refuses to drop consent history and reverts cleanly on an unused database', async () => {
  await app.asOwner(() => assert.rejects(applyMigration(database, MIGRATION, 'down'), /consent/i))
  const empty = await createFixtureDatabase()
  try {
    await applyMigration(empty, MIGRATION, 'down')
    const { rows } = await empty.query("SELECT proname FROM pg_proc WHERE proname LIKE '%_unchecked' OR proname = 'current_privacy_notice'")
    assert.deepEqual(rows, [])
    await applyMigration(empty, MIGRATION, 'up')
  } finally { await empty.close() }
})
