import assert from 'node:assert/strict'
import { crc32 } from 'node:zlib'
import { after, before, test } from 'node:test'
import sharp from 'sharp'
import { createPortfolioRepository } from '../../../src/modules/portfolio/portfolio.repository.js'
import { createPortfolioViewerRepository } from '../../../src/modules/portfolio/portfolio-viewer.repository.js'
import { createProfileRepository } from '../../../src/modules/profile/profile.repository.js'
import { addUser, createFixtureDatabase, grantConsents, id } from './support/fixture-database.mjs'
import { startHttpApp } from './support/http-app.mjs'

// PLAN-11/18 + โปรไฟล์บัญชี: ตรวจผ่าน Express จริง session/CSRF จริง และฐานข้อมูลที่ลง migration ครบ
const [ownerA, ownerB, advisor, viewer, viewerNoStatus, admin, outsider] = [1, 2, 3, 4, 5, 6, 7].map(id)
const [offering, project] = [11, 21].map(id)
const pdf = Buffer.from('%PDF-1.7\nviewer fixture\n%%EOF\n')
let database, app

before(async () => {
  database = await createFixtureDatabase()
  await addUser(database, ownerA, { displayName: 'เจ้าของ เอ', roles: ['student'] })
  await addUser(database, ownerB, { displayName: 'เจ้าของ บี', roles: ['student'] })
  await addUser(database, advisor, { roles: ['advisor'] })
  await addUser(database, viewer, { displayName: 'ผู้ชม', roles: ['portfolio_viewer'] })
  await addUser(database, viewerNoStatus, { roles: ['portfolio_viewer'] })
  await addUser(database, admin, { roles: ['system_admin'] })
  await addUser(database, outsider, { roles: ['student'] })
  await database.query("INSERT INTO p32.course_offerings VALUES ($1, 'VIEW', 2569, '1')", [offering])
  await database.query("INSERT INTO p32.projects VALUES ($1, $2, 'กลุ่มลับ')", [project, offering])
  await database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'student'), ($1, $4, 'advisor')", [project, ownerA, ownerB, advisor])
  await database.query("INSERT INTO p32.internal_student_statuses (user_id, source, status) VALUES ($1, 'fixture', 'verified')", [viewer])
  await database.query("UPDATE p32.internal_student_status_sources SET enabled = TRUE WHERE source = 'fixture'")
  // กติกาความยินยอมมีชุดตรวจของตัวเอง ชุดนี้ถือว่าเจ้าของยินยอมแล้ว
  for (const user of [ownerA, ownerB, outsider]) await grantConsents(database, user)
  app = await startHttpApp(database, (db) => ({
    portfolioRepository: createPortfolioRepository(db),
    portfolioViewerRepository: createPortfolioViewerRepository(db),
    profileRepository: createProfileRepository(db),
  }))
  for (const user of [ownerA, ownerB, advisor, viewer, viewerNoStatus, admin, outsider]) await app.signIn(user)
})
after(async () => { await app?.close(); await database?.close() })

const api = (path, options) => app.request('/api/v1' + path, options)
const json = async (response, status = 200) => {
  assert.equal(response.status, status, await response.clone().text())
  assert.equal(response.headers.get('cache-control')?.startsWith('no-store'), true)
  return response.json()
}
const image = (bytes, name, type) => new File([bytes], name, { type })
const photo = (format, options = {}) => sharp({ create: { width: 800, height: 400, channels: 3, background: { r: 200, g: 40, b: 40 } } })
  .withMetadata(options).toFormat(format).toBuffer()

test('profile: every login role reads only its own account and the data is read-only except name and avatar', async () => {
  assert.equal((await api('/profile')).status, 401)
  assert.equal((await api('/portfolio/shared/%E0%A4%A', { actor: viewer })).status, 400, 'a malformed path is a client error')
  for (const [user, role] of [[ownerA, 'student'], [advisor, 'advisor'], [viewer, 'portfolio_viewer'], [admin, 'system_admin']]) {
    const { profile } = await json(await api('/profile', { actor: user }))
    assert.deepEqual(Object.keys(profile).sort(), ['accountStatus', 'avatarVersion', 'displayName', 'email', 'revision', 'roles', 'username'])
    assert.equal(profile.email, user + '@example.test')
    assert.deepEqual(profile.roles.map((entry) => entry.roleCode), [role])
    assert.equal(profile.accountStatus, 'active')
    assert.equal(profile.avatarVersion, null, 'older accounts without a picture keep working')
  }
  const me = await json(await api('/auth/me', { actor: ownerA }))
  assert.equal(me.user.avatarVersion, null)
})

test('profile name: updates session data immediately, survives reload and new login, rejects unsafe input', async () => {
  const put = (actor, body, headers) => api('/profile', { actor, method: 'PUT', json: body, headers })
  assert.equal((await put(null, { revision: 0, displayName: 'x' })).status, 401)
  assert.equal((await put(ownerA, { revision: 0, displayName: 'x' }, { 'X-CSRF-Token': '' })).status, 403)
  assert.equal((await put(ownerA, { revision: 0, displayName: 'x' }, { Origin: 'https://other.example' })).status, 403)
  for (const body of [
    { revision: 0, displayName: 'x', userId: ownerB }, { revision: 0, displayName: 'x', role: 'system_admin' },
    { revision: 0, displayName: 'x', email: 'a@b.c' }, { revision: 0, displayName: 'x', username: 'z' }, { revision: 0, displayName: 'x', status: 'verified' },
    { displayName: 'x' }, { revision: -1, displayName: 'x' }, { revision: 0, displayName: 7 }, { revision: 0, displayName: '' }, { revision: 0, displayName: '   ' },
    { revision: 0, displayName: '<img src=x onerror=alert(1)>' }, { revision: 0, displayName: '<script>alert(1)</script>' },
    { revision: 0, displayName: 'a\nb' }, { revision: 0, displayName: 'a\0b' }, { revision: 0, displayName: 'a\u202Eb' }, { revision: 0, displayName: 'x'.repeat(81) },
  ]) assert.equal((await put(ownerA, body)).status, 400, JSON.stringify(body).slice(0, 60))

  const saved = await json(await put(ownerA, { revision: 0, displayName: '  สมชาย ใจดี  ' }))
  assert.equal(saved.profile.displayName, 'สมชาย ใจดี')
  assert.equal(saved.profile.revision, 1)
  assert.equal((await json(await api('/auth/me', { actor: ownerA }))).user.displayName, 'สมชาย ใจดี')
  assert.equal((await json(await api('/profile', { actor: ownerB }))).profile.displayName, 'เจ้าของ บี', 'other accounts stay untouched')
  const relogin = await app.signIn(ownerA, 'ownerA-second-session')
  assert.equal(relogin.displayName, 'สมชาย ใจดี', 'a brand-new login sees the same name')
  assert.equal((await put(ownerA, { revision: 0, displayName: 'เก่า' })).status, 409)

  const [first, second] = await Promise.all([put(ownerA, { revision: 1, displayName: 'พร้อมกัน หนึ่ง' }), put(ownerA, { revision: 1, displayName: 'พร้อมกัน สอง' })])
  assert.deepEqual([first.status, second.status].sort(), [200, 409])
  const winner = (await json(first.status === 200 ? first : second)).profile.displayName
  assert.equal((await json(await api('/profile', { actor: ownerA }))).profile.displayName, winner, 'exactly one write won')
})

test('profile avatar: validates by content, re-encodes to a small WebP without metadata and can be removed', async () => {
  const upload = (actor, fields, headers) => api('/profile/avatar', { actor, method: 'PUT', form: fields, headers })
  const revision = async (actor) => String((await json(await api('/profile', { actor }))).profile.revision)

  assert.equal((await api('/profile/avatar', { actor: ownerB })).status, 404, 'no picture yet')
  const rotated = await photo('jpeg', { orientation: 6 })
  assert.equal((await upload(null, { revision: '0', image: image(rotated, 'a.jpg', 'image/jpeg') })).status, 401)
  assert.equal((await upload(ownerB, { revision: await revision(ownerB), image: image(rotated, 'a.jpg', 'image/jpeg') }, { 'X-CSRF-Token': '' })).status, 403)
  const result = await json(await upload(ownerB, { revision: await revision(ownerB), image: image(rotated, 'a.jpg', 'image/jpeg') }))
  assert.equal(result.profile.avatarVersion, 1)

  const stored = await api('/profile/avatar', { actor: ownerB })
  assert.equal(stored.status, 200)
  assert.equal(stored.headers.get('content-type'), 'image/webp')
  assert.equal(stored.headers.get('cache-control').startsWith('no-store'), true)
  assert.equal(stored.headers.get('x-content-type-options'), 'nosniff')
  const bytes = Buffer.from(await stored.arrayBuffer())
  const meta = await sharp(bytes).metadata()
  assert.equal(meta.format, 'webp')
  assert.ok(meta.width <= 512 && meta.height <= 512 && meta.width === meta.height, `square within 512: ${meta.width}x${meta.height}`)
  assert.equal(meta.exif, undefined, 'metadata is stripped')
  assert.equal((await api('/profile/avatar', { actor: ownerA })).status, 404, 'a different account never receives this picture')
  assert.equal((await api('/profile/avatar?userId=' + ownerB, { actor: ownerA })).status, 400)
  assert.equal((await json(await api('/auth/me', { actor: ownerB }))).user.avatarVersion, 1)

  for (const format of ['png', 'webp']) {
    const next = await json(await upload(ownerB, { revision: await revision(ownerB), image: image(await photo(format), 'a.' + format, 'image/' + format) }))
    assert.ok(next.profile.avatarVersion > 1)
  }

  const reject = async (name, fields, status, code) => {
    const response = await upload(ownerB, { revision: await revision(ownerB), ...fields })
    assert.equal(response.status, status, name)
    assert.equal(response.headers.get('cache-control').startsWith('no-store'), true)
    const body = await response.json()
    if (code) assert.equal(body.code, code, name)
    assert.ok(typeof body.message === 'string' && body.message.length > 0, name + ' explains why')
  }
  // เฟรมต้องต่างกันจริง ไม่เช่นนั้นตัวเข้ารหัสรวมเฟรมซ้ำจนไฟล์กลายเป็นภาพนิ่ง
  const solid = (background) => sharp({ create: { width: 100, height: 100, channels: 3, background } }).png().toBuffer()
  const frames = [await solid('#ff0000'), await solid('#0000ff')]
  const gifFrames = await sharp(frames, { join: { animated: true } }).gif().toBuffer()
  const animatedWebp = await sharp(frames, { join: { animated: true } }).webp().toBuffer()
  assert.equal((await sharp(animatedWebp).metadata()).pages, 2, 'fixture really is animated')
  assert.equal((await sharp(gifFrames).metadata()).pages, 2, 'fixture really is animated')
  const png = await photo('png')
  const ihdrEnd = 8 + 4 + 4 + 13 + 4
  const chunk = Buffer.concat([Buffer.from([0, 0, 0, 8]), Buffer.from('acTL'), Buffer.from([0, 0, 0, 2, 0, 0, 0, 0])])
  const apng = Buffer.concat([png.subarray(0, ihdrEnd), chunk, (() => { const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(chunk.subarray(4))); return crc })(), png.subarray(ihdrEnd)])
  const bomb = await sharp({ create: { width: 6200, height: 6200, channels: 3, background: '#fff' } }).png({ compressionLevel: 9 }).toBuffer()
  assert.ok(bomb.length < 2 * 1024 * 1024, 'bomb stays under the byte limit so the pixel limit is what rejects it')
  await reject('text pretending to be png', { image: image(Buffer.from('this is not an image'), 'a.png', 'image/png') }, 400, 'INVALID_AVATAR_IMAGE')
  await reject('declared jpeg but png bytes', { image: image(png, 'a.jpg', 'image/jpeg') }, 400, 'INVALID_AVATAR_IMAGE')
  await reject('truncated jpeg', { image: image(rotated.subarray(0, 300), 'a.jpg', 'image/jpeg') }, 400, 'INVALID_AVATAR_IMAGE')
  await reject('gif', { image: image(gifFrames, 'a.gif', 'image/gif') }, 400, 'INVALID_AVATAR_IMAGE')
  await reject('gif declared as png', { image: image(gifFrames, 'a.png', 'image/png') }, 400, 'INVALID_AVATAR_IMAGE')
  await reject('animated webp', { image: image(animatedWebp, 'a.webp', 'image/webp') }, 400, 'INVALID_AVATAR_IMAGE')
  await reject('animated png', { image: image(apng, 'a.png', 'image/png') }, 400, 'INVALID_AVATAR_IMAGE')
  await reject('svg', { image: image(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), 'a.svg', 'image/svg+xml') }, 400, 'INVALID_AVATAR_IMAGE')
  await reject('too many pixels', { image: image(bomb, 'a.png', 'image/png') }, 400, 'INVALID_AVATAR_IMAGE')
  await reject('missing image', {}, 400, 'INVALID_AVATAR_IMAGE')
  await reject('extra fields', { image: image(png, 'a.png', 'image/png'), userId: ownerA }, 400, 'INVALID_AVATAR_IMAGE')
  const oversize = Buffer.concat([png, Buffer.alloc(2 * 1024 * 1024 + 1)])
  await reject('over 2 MiB', { image: image(oversize, 'a.png', 'image/png') }, 413, 'PAYLOAD_TOO_LARGE')
  assert.equal((await upload(ownerB, { revision: '1', image: image(png, 'a.png', 'image/png') })).status, 409, 'stale revision')
  assert.equal((await upload(ownerB, { revision: 'abc', image: image(png, 'a.png', 'image/png') })).status, 400)

  const removed = await api('/profile/avatar', { actor: ownerB, method: 'DELETE', json: { revision: Number(await revision(ownerB)) } })
  assert.equal((await removed.json()).profile.avatarVersion, null)
  assert.equal((await api('/profile/avatar', { actor: ownerB })).status, 404)
  assert.equal((await json(await api('/auth/me', { actor: ownerB }))).user.avatarVersion, null)
})

async function openWork(actor, body) {
  const draftPath = `/student/portfolio/projects/${project}`
  const current = (await json(await api(draftPath, { actor }))).draft
  if (!current) assert.equal((await api(draftPath, { actor, method: 'PUT', json: { revision: 0, title: 'ระบบจัดการโครงงาน', summary: 'สรุปผลงาน', contribution: 'ทำ API', skills: ['SQL'], collaborators: null } })).status, 204)
  if (body.file) {
    const revision = (await json(await api(draftPath, { actor }))).draft.revision
    const put = await api(draftPath + '/attachment', { actor, method: 'PUT', form: { revision: String(revision), rightsConfirmed: 'true', pdf: image(pdf, 'portfolio.pdf', 'application/pdf') } })
    assert.equal(put.status, 204)
  }
  const revision = (await json(await api(draftPath, { actor }))).draft.revision
  assert.equal((await api(draftPath + '/sharing', { actor, method: 'PUT', json: { revision, shareWork: body.work, shareFile: body.fileShared ?? false } })).status, 204)
}

test('viewer menu and roles: only portfolio viewers see the entry and no other role reads the list', async () => {
  const items = async (actor) => (await json(await api('/report-menu', { actor }))).items
  assert.ok((await items(viewer)).includes('portfolio-viewer'))
  assert.ok((await items(viewerNoStatus)).includes('portfolio-viewer'), 'the entry is shown by role; the status decides data access')
  for (const actor of [ownerA, advisor, admin]) assert.ok(!(await items(actor)).includes('portfolio-viewer'))
  for (const actor of [ownerA, advisor, admin, outsider]) assert.ok((await items(actor)).includes('account-profile'), 'every account has the profile entry')
  assert.equal((await api('/portfolio/shared')).status, 401)
  for (const actor of [ownerA, advisor, admin]) assert.equal((await api('/portfolio/shared', { actor })).status, 403)
})

test('viewer reads only what owners opened and loses access on the next call after revocation (AC-15-01, AC-15-02)', async () => {
  const list = async (actor = viewer) => (await json(await api('/portfolio/shared', { actor })))
  assert.deepEqual((await list()).items, [], 'nothing is open yet')
  await openWork(ownerA, { work: true, file: true, fileShared: false })
  await openWork(ownerB, { work: false, file: false })
  const { items, nextCursor } = await list()
  assert.equal(nextCursor, null)
  assert.equal(items.length, 1)
  const [item] = items
  assert.equal(item.title, 'ระบบจัดการโครงงาน')
  assert.equal(item.hasFile, false)
  assert.ok(['พร้อมกัน หนึ่ง', 'พร้อมกัน สอง'].includes(item.owner.displayName), 'viewer reads the current account name: ' + item.owner.displayName)
  const text = JSON.stringify(item)
  for (const secret of [ownerA, ownerA + '@example.test', 'กลุ่มลับ', project]) assert.equal(text.includes(secret), false, 'no internal data: ' + secret)
  assert.deepEqual((await json(await api('/portfolio/shared/' + item.shareId, { actor: viewer }))).portfolio, item)

  // AC-15-01: เปิดรายการแต่ปิดไฟล์ ดาวน์โหลดตรงต้องถูกปฏิเสธทั้งที่มีไฟล์ในระบบ
  assert.equal((await api(`/portfolio/shared/${item.shareId}/file`, { actor: viewer })).status, 404)
  await openWork(ownerA, { work: true, file: false, fileShared: true })
  const file = await api(`/portfolio/shared/${item.shareId}/file`, { actor: viewer })
  assert.equal(file.status, 200)
  assert.equal(file.headers.get('content-type'), 'application/pdf')
  assert.match(file.headers.get('content-disposition'), /^attachment/)
  assert.equal(file.headers.get('cache-control'), 'no-store, no-transform')
  assert.deepEqual(Buffer.from(await file.arrayBuffer()), pdf)

  // AC-15-02: ใช้ session เดิมของผู้ชมทั้งก่อนและหลังเพิกถอน โดยไม่ล็อกอินใหม่
  await app.asOwner((db) => db.query("UPDATE p32.internal_student_statuses SET status = 'revoked' WHERE user_id = $1", [viewer]))
  for (const path of ['/portfolio/shared', '/portfolio/shared/' + item.shareId, `/portfolio/shared/${item.shareId}/file`, `/portfolio/shared/${item.shareId}/owner-avatar`]) {
    const response = await api(path, { actor: viewer })
    assert.equal(response.status, 403, path)
    assert.equal((await response.json()).code, 'PORTFOLIO_VIEWER_STATUS_REQUIRED')
  }
  await app.asOwner((db) => db.query("UPDATE p32.internal_student_statuses SET status = 'verified' WHERE user_id = $1", [viewer]))
  assert.equal((await api(`/portfolio/shared/${item.shareId}/file`, { actor: viewer })).status, 200, 'restored by the status source')

  // เจ้าของปิดแชร์ ผู้ชมที่เคยเปิดไฟล์ได้แล้วต้องถูกปฏิเสธทันที
  await openWork(ownerA, { work: false, file: false })
  assert.equal((await api(`/portfolio/shared/${item.shareId}/file`, { actor: viewer })).status, 404)
  assert.equal((await api('/portfolio/shared/' + item.shareId, { actor: viewer })).status, 404)
  assert.deepEqual((await list()).items, [])
})

test('viewer without a verified internal-student status gets nothing, and clients cannot raise their own status', async () => {
  await openWork(ownerA, { work: true, file: true, fileShared: true })
  const response = await api('/portfolio/shared', { actor: viewerNoStatus })
  assert.equal(response.status, 403)
  assert.equal((await response.json()).code, 'PORTFOLIO_VIEWER_STATUS_REQUIRED')
  for (const [method, path] of [['PUT', '/portfolio/shared/status'], ['POST', '/portfolio/shared'], ['PUT', '/portfolio/viewer-status'], ['POST', '/profile/status']]) {
    const attempt = await api(path, { actor: viewerNoStatus, method, json: { status: 'verified', source: 'fixture' } })
    assert.ok([403, 404, 405].includes(attempt.status), `${method} ${path} -> ${attempt.status}`)
  }
  assert.equal((await api('/portfolio/shared', { actor: viewerNoStatus })).status, 403, 'still refused after the attempts')
  assert.equal((await api('/portfolio/shared/not-a-uuid', { actor: viewer })).status, 400)
  assert.equal((await api('/portfolio/shared?after=oops', { actor: viewer })).status, 400)
  assert.equal((await api('/portfolio/shared?x=1', { actor: viewer })).status, 400)
  assert.equal((await api('/portfolio/shared/' + id(404), { actor: viewer })).status, 404)

  await app.asOwner((db) => db.query("UPDATE p32.internal_student_status_sources SET enabled = FALSE WHERE source = 'fixture'"))
  assert.equal((await api('/portfolio/shared', { actor: viewer })).status, 403, 'fixture rows are ignored once test mode is off')
  await app.asOwner((db) => db.query("UPDATE p32.internal_student_status_sources SET enabled = TRUE WHERE source = 'fixture'"))
})

test('viewers see the current account name and picture of the owner through the viewing right only', async () => {
  const [item] = (await json(await api('/portfolio/shared', { actor: viewer }))).items
  assert.ok(['พร้อมกัน หนึ่ง', 'พร้อมกัน สอง'].includes(item.owner.displayName))
  assert.equal(item.owner.avatarVersion, null)
  assert.equal((await api(`/portfolio/shared/${item.shareId}/owner-avatar`, { actor: viewer })).status, 404)
  const current = (await json(await api('/profile', { actor: ownerA }))).profile
  const upload = await api('/profile/avatar', { actor: ownerA, method: 'PUT', form: { revision: String(current.revision), image: image(await photo('png'), 'a.png', 'image/png') } })
  assert.equal(upload.status, 200)
  const renamed = await api('/profile', { actor: ownerA, method: 'PUT', json: { revision: current.revision + 1, displayName: 'ชื่อใหม่ล่าสุด' } })
  assert.equal(renamed.status, 200)
  const [after] = (await json(await api('/portfolio/shared', { actor: viewer }))).items
  assert.equal(after.owner.displayName, 'ชื่อใหม่ล่าสุด')
  assert.equal(after.owner.avatarVersion, 1)
  const picture = await api(`/portfolio/shared/${item.shareId}/owner-avatar`, { actor: viewer })
  assert.equal(picture.status, 200)
  assert.equal(picture.headers.get('content-type'), 'image/webp')
  for (const actor of [ownerB, advisor, admin, viewerNoStatus]) assert.ok([403, 404].includes((await api(`/portfolio/shared/${item.shareId}/owner-avatar`, { actor })).status))
  await app.asOwner((db) => db.query("UPDATE p32.internal_student_statuses SET status = 'failed' WHERE user_id = $1", [viewer]))
  assert.equal((await api(`/portfolio/shared/${item.shareId}/owner-avatar`, { actor: viewer })).status, 403)
  await app.asOwner((db) => db.query("UPDATE p32.internal_student_statuses SET status = 'verified' WHERE user_id = $1", [viewer]))
})

test('avatar keeps the intended orientation from EXIF and a deactivated account loses its session and picture access', async () => {
  // ครึ่งบนแดง ครึ่งล่างน้ำเงิน แล้วระบุ orientation 6 (หมุน 90° ตามเข็ม) → หลังหมุน ซ้ายต้องน้ำเงิน ขวาต้องแดง
  const pixels = Buffer.alloc(100 * 100 * 3)
  for (let row = 0; row < 100; row += 1) for (let column = 0; column < 100; column += 1) {
    pixels.set(row < 50 ? [255, 0, 0] : [0, 0, 255], (row * 100 + column) * 3)
  }
  const source = await sharp(pixels, { raw: { width: 100, height: 100, channels: 3 } }).withMetadata({ orientation: 6 }).jpeg({ quality: 95 }).toBuffer()
  const current = (await json(await api('/profile', { actor: outsider }))).profile
  const saved = await api('/profile/avatar', { actor: outsider, method: 'PUT', form: { revision: String(current.revision), image: image(source, 'o.jpg', 'image/jpeg') } })
  assert.equal(saved.status, 200)
  const stored = Buffer.from(await (await api('/profile/avatar', { actor: outsider })).arrayBuffer())
  const { data, info } = await sharp(stored).raw().toBuffer({ resolveWithObject: true })
  const at = (x, y) => [...data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 3)]
  const [lr, , lb] = at(40, info.height / 2)
  const [rr, , rb] = at(info.width - 40, info.height / 2)
  assert.ok(lb > 200 && lr < 60, 'left side is blue after rotation')
  assert.ok(rr > 200 && rb < 60, 'right side is red after rotation')

  await app.asOwner((db) => db.query('UPDATE p32.users SET is_active = FALSE WHERE user_id = $1', [outsider]))
  assert.equal((await api('/profile', { actor: outsider })).status, 401)
  assert.equal((await api('/profile/avatar', { actor: outsider })).status, 401)
  assert.equal((await api('/profile', { actor: outsider, method: 'PUT', json: { revision: 1, displayName: 'ปิดแล้ว' } })).status, 401)
  await app.asOwner((db) => db.query('UPDATE p32.users SET is_active = TRUE WHERE user_id = $1', [outsider]))
})

test('owners see the sharing state of every project in their list and picture URLs accept only a numeric cache version', async () => {
  await openWork(ownerA, { work: true, file: true, fileShared: true })
  const list = await json(await api('/student/portfolio/projects', { actor: ownerA }))
  const mine = list.projects.find((entry) => entry.projectId === project).draft
  assert.deepEqual({ shareWork: mine.shareWork, shareFile: mine.shareFile, hasAttachment: mine.hasAttachment }, { shareWork: true, shareFile: true, hasAttachment: true })
  const other = (await json(await api('/student/portfolio/projects', { actor: ownerB }))).projects.find((entry) => entry.projectId === project).draft
  assert.equal(other.shareWork, false, 'another member keeps a separate sharing state')
  assert.equal((await api('/profile/avatar?v=1', { actor: ownerA })).status, 200)
  for (const query of ['?v=abc', '?v=1&userId=' + ownerB, '?v=', '?v=-1', '?user=' + ownerB]) assert.equal((await api('/profile/avatar' + query, { actor: ownerA })).status, 400, query)
  const [item] = (await json(await api('/portfolio/shared', { actor: viewer }))).items
  assert.equal((await api(`/portfolio/shared/${item.shareId}/owner-avatar?v=1`, { actor: viewer })).status, 200)
  assert.equal((await api(`/portfolio/shared/${item.shareId}/owner-avatar?v=x`, { actor: viewer })).status, 400)
})
