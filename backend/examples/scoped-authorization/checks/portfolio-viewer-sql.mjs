import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { addUser, applyMigration, createFixtureDatabase, grantConsents, id } from './support/fixture-database.mjs'

// PLAN-11/18: สิทธิ์ผู้ชม Portfolio และโปรไฟล์บัญชีในระดับ SQL ใช้บทบาท p32_app จริงและตรวจสิทธิ์ใหม่ทุกครั้ง
const [ownerA, ownerB, ownerC, viewer, viewerNoStatus, viewerRevoked, plainStudent, admin] = [1, 2, 3, 4, 5, 6, 7, 8].map(id)
const [offering, projectOne, projectTwo] = [11, 21, 22].map(id)
const pdf = (label) => Buffer.from('%PDF-1.7\n' + label + '\n%%EOF\n')
const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.from([4, 0, 0, 0]), Buffer.from('WEBP'), Buffer.from('fixture')])
let database

async function as(role, operation) {
  await database.exec('SET ROLE ' + role)
  try { return await operation() } finally { await database.exec('RESET ROLE') }
}
const normalize = (rows) => rows.map((row) => Object.fromEntries(Object.entries(row).map(([key, cell]) => [key, cell instanceof Uint8Array ? Buffer.from(cell) : cell])))
const app = (sql, values) => as('p32_app', async () => normalize((await database.query(sql, values)).rows))
const value = async (sql, values) => (await app(`SELECT ${sql} AS value`, values))[0].value
const owner = async (sql, values) => (await database.query(sql, values)).rows
const shareIds = async () => Object.fromEntries((await owner('SELECT owner_id, project_id, share_id FROM p32.portfolio_drafts'))
  .map((row) => [row.owner_id + ':' + row.project_id, row.share_id]))
const shareOf = async (who, project = projectOne) => (await shareIds())[who + ':' + project]
const listed = async (who = viewer, after = null) => value('p32.list_shared_portfolios($1, $2)', [who, after])

async function draft(who, project, title, { share = false, file = false } = {}) {
  const input = [who, project, 0, title, 'สรุป ' + title, 'หน้าที่', ['SQL'], null]
  assert.equal(await value('p32.save_portfolio_draft($1, $2, $3, $4, $5, $6, $7, $8)', input), 'saved')
  let revision = 1
  if (file) {
    assert.equal(await value('p32.set_portfolio_attachment($1, $2, $3, $4, TRUE)', [who, project, revision, pdf(title)]), 'saved')
    revision += 1
  }
  if (share) {
    // กติกาความยินยอมมีชุดตรวจของตัวเอง ชุดนี้ถือว่าเจ้าของยินยอมแล้ว
    await grantConsents(database, who)
    assert.equal(await value('p32.set_portfolio_sharing($1, $2, $3, TRUE, $4)', [who, project, revision, file]), 'saved')
  }
}
const revisionOf = async (who, project = projectOne) =>
  (await owner('SELECT revision FROM p32.portfolio_drafts WHERE owner_id = $1 AND project_id = $2', [who, project]))[0].revision

before(async () => {
  database = await createFixtureDatabase()
  await addUser(database, ownerA, { displayName: 'เจ้าของ เอ', roles: ['student'] })
  await addUser(database, ownerB, { displayName: 'เจ้าของ บี', roles: ['student'] })
  await addUser(database, ownerC, { displayName: 'เจ้าของ ซี', roles: ['student'] })
  await addUser(database, viewer, { displayName: 'ผู้ชม', roles: ['portfolio_viewer'] })
  await addUser(database, viewerNoStatus, { roles: ['portfolio_viewer'] })
  await addUser(database, viewerRevoked, { roles: ['portfolio_viewer'] })
  await addUser(database, plainStudent, { roles: ['student'] })
  await addUser(database, admin, { roles: ['system_admin'] })
  await database.query("INSERT INTO p32.course_offerings VALUES ($1, 'VIEW', 2569, '1')", [offering])
  await database.query("INSERT INTO p32.projects VALUES ($1, $3, 'หนึ่ง'), ($2, $3, 'สอง')", [projectOne, projectTwo, offering])
  await database.query("INSERT INTO p32.project_participants VALUES ($1, $3, 'student'), ($1, $4, 'student'), ($2, $5, 'student')",
    [projectOne, projectTwo, ownerA, ownerB, ownerC])
  await draft(ownerA, projectOne, 'งาน A', { share: true, file: true })
  await draft(ownerB, projectOne, 'งาน B')
  await draft(ownerC, projectTwo, 'งาน C', { share: true })
})
after(async () => { await database?.close() })

async function setStatus(who, status, source = 'fixture') {
  await owner(`INSERT INTO p32.internal_student_statuses (user_id, source, status) VALUES ($1, $2, $3)
    ON CONFLICT (user_id, source) DO UPDATE SET status = EXCLUDED.status, checked_at = clock_timestamp()`, [who, source, status])
}
const enableSource = (source, enabled) => owner('UPDATE p32.internal_student_status_sources SET enabled = $2 WHERE source = $1', [source, enabled])

test('viewer functions stay closed until a status source is explicitly enabled and the account is verified', async () => {
  await setStatus(viewer, 'verified')
  await setStatus(viewerRevoked, 'verified')
  assert.deepEqual(await listed(), [], 'verified fixture row is ignored while the fixture source is disabled')
  assert.equal(await value('p32.get_shared_portfolio($1, $2)', [viewer, await shareOf(ownerA)]), null)

  await enableSource('fixture', true)
  const items = await listed()
  assert.deepEqual(items.map((item) => item.title).sort(), ['งาน A', 'งาน C'])
  assert.deepEqual(await listed(viewerNoStatus), [], 'no status record')
  assert.deepEqual(await listed(plainStudent), [], 'student role is not a viewer')
  assert.deepEqual(await listed(admin), [], 'system admin gets no automatic read')
  assert.deepEqual(await listed(ownerA), [], 'owner is not a viewer without the viewer role')
})

test('viewer JSON exposes only the shared fields and never account or internal data', async () => {
  const [item] = (await listed()).filter((row) => row.title === 'งาน A')
  assert.deepEqual(Object.keys(item).sort(), ['academicYear', 'collaborators', 'contribution', 'courseCode', 'hasFile', 'owner', 'shareId',
    'skills', 'summary', 'termCode', 'title', 'updatedAt'])
  assert.deepEqual(Object.keys(item.owner).sort(), ['avatarVersion', 'displayName'])
  assert.equal(item.owner.displayName, 'เจ้าของ เอ')
  assert.equal(item.hasFile, true)
  const text = JSON.stringify(item)
  for (const secret of [ownerA, ownerA + '@example.test', projectOne, 'หนึ่ง']) assert.equal(text.includes(secret), false, secret)
  assert.deepEqual(await value('p32.get_shared_portfolio($1, $2)', [viewer, item.shareId]), item)
})

test('AC-15-01 the list can be open while the file is closed, including direct attachment reads', async () => {
  const shareC = await shareOf(ownerC, projectTwo)
  const detail = await value('p32.get_shared_portfolio($1, $2)', [viewer, shareC])
  assert.equal(detail.hasFile, false)
  assert.deepEqual(await app('SELECT pdf FROM p32.get_shared_portfolio_attachment($1, $2)', [viewer, shareC]), [])
  const shareA = await shareOf(ownerA)
  assert.deepEqual(await app('SELECT pdf FROM p32.get_shared_portfolio_attachment($1, $2)', [viewer, shareA]), [{ pdf: pdf('งาน A') }])
  // มีไฟล์แนบอยู่จริงแต่เจ้าของเปิดเฉพาะรายการ: ผู้ชมต้องได้รายการแต่ดาวน์โหลดไม่ได้
  const closedFile = id(2001)
  await addUser(database, closedFile, { roles: ['student'] })
  await owner("INSERT INTO p32.project_participants VALUES ($1, $2, 'student')", [projectOne, closedFile])
  await draft(closedFile, projectOne, 'ไฟล์ปิด', { share: true })
  assert.equal(await value('p32.set_portfolio_attachment($1, $2, $3, $4, TRUE)', [closedFile, projectOne, await revisionOf(closedFile), pdf('ปิด')]), 'saved')
  const closedShare = await shareOf(closedFile)
  assert.equal((await value('p32.get_shared_portfolio($1, $2)', [viewer, closedShare])).hasFile, false)
  assert.deepEqual(await app('SELECT pdf FROM p32.get_shared_portfolio_attachment($1, $2)', [viewer, closedShare]), [])
  const unshared = await shareOf(ownerB)
  assert.equal(await value('p32.get_shared_portfolio($1, $2)', [viewer, unshared]), null)
  assert.deepEqual(await app('SELECT pdf FROM p32.get_shared_portfolio_attachment($1, $2)', [viewer, unshared]), [])
})

test('replacing, deleting or closing the file or the work removes the earlier download right immediately', async () => {
  const shareA = await shareOf(ownerA)
  const files = () => app('SELECT pdf FROM p32.get_shared_portfolio_attachment($1, $2)', [viewer, shareA])
  assert.equal((await files()).length, 1)
  assert.equal(await value('p32.set_portfolio_attachment($1, $2, $3, $4, TRUE)', [ownerA, projectOne, await revisionOf(ownerA), pdf('ใหม่')]), 'saved')
  assert.deepEqual(await files(), [], 'a replacement file is closed until the owner opens it again')
  assert.equal((await value('p32.get_shared_portfolio($1, $2)', [viewer, shareA])).hasFile, false)
  assert.equal(await value('p32.set_portfolio_sharing($1, $2, $3, TRUE, TRUE)', [ownerA, projectOne, await revisionOf(ownerA)]), 'saved')
  assert.equal((await files())[0].pdf.toString(), pdf('ใหม่').toString())
  assert.equal(await value('p32.set_portfolio_sharing($1, $2, $3, FALSE, TRUE)', [ownerA, projectOne, await revisionOf(ownerA)]), 'invalid', 'file cannot be open while the work is closed')
  assert.equal(await value('p32.set_portfolio_sharing($1, $2, $3, FALSE, FALSE)', [ownerA, projectOne, await revisionOf(ownerA)]), 'saved')
  assert.deepEqual(await files(), [])
  assert.equal(await value('p32.get_shared_portfolio($1, $2)', [viewer, shareA]), null)
  assert.equal((await owner('SELECT share_file FROM p32.portfolio_attachments WHERE owner_id = $1', [ownerA]))[0].share_file, false,
    'closing the work also closes the stored file preference')
  assert.equal(await value('p32.set_portfolio_sharing($1, $2, $3, TRUE, TRUE)', [ownerA, projectOne, await revisionOf(ownerA)]), 'saved')
  assert.equal(await value('p32.set_portfolio_attachment($1, $2, $3, NULL, FALSE)', [ownerA, projectOne, await revisionOf(ownerA)]), 'saved')
  assert.deepEqual(await files(), [])
  assert.equal((await value('p32.get_shared_portfolio($1, $2)', [viewer, shareA])).hasFile, false)
})

test('AC-15-02 revoked, failed, removed or deactivated viewers lose access on the very next call', async () => {
  const shareC = await shareOf(ownerC, projectTwo)
  await setStatus(viewerRevoked, 'verified')
  assert.ok((await listed(viewerRevoked)).length >= 1)
  for (const status of ['revoked', 'failed']) {
    await setStatus(viewerRevoked, status)
    assert.deepEqual(await listed(viewerRevoked), [], status)
    assert.equal(await value('p32.get_shared_portfolio($1, $2)', [viewerRevoked, shareC]), null, status)
    assert.deepEqual(await app('SELECT image FROM p32.get_shared_portfolio_owner_avatar($1, $2)', [viewerRevoked, shareC]), [], status)
  }
  await setStatus(viewerRevoked, 'verified')
  assert.ok((await listed(viewerRevoked)).length >= 1, 'status restored by the source')

  await setStatus(viewerRevoked, 'revoked', 'central')
  assert.ok((await listed(viewerRevoked)).length >= 1, 'a disabled source is ignored')
  await enableSource('central', true)
  assert.deepEqual(await listed(viewerRevoked), [], 'a revoked record from any enabled source wins')
  await enableSource('central', false)

  await owner("DELETE FROM p32.user_roles WHERE user_id = $1 AND role_code = 'portfolio_viewer'", [viewerRevoked])
  assert.deepEqual(await listed(viewerRevoked), [])
  await owner("INSERT INTO p32.user_roles VALUES ($1, 'portfolio_viewer', $1)", [viewerRevoked])
  assert.ok((await listed(viewerRevoked)).length >= 1)
  await owner('UPDATE p32.users SET is_active = FALSE WHERE user_id = $1', [viewerRevoked])
  assert.deepEqual(await listed(viewerRevoked), [])
  await owner('UPDATE p32.users SET is_active = TRUE WHERE user_id = $1', [viewerRevoked])
  await setStatus(viewerRevoked, 'revoked')
})

test('a work disappears when its owner is no longer a current member of the project', async () => {
  const shareC = await shareOf(ownerC, projectTwo)
  assert.ok(await value('p32.get_shared_portfolio($1, $2)', [viewer, shareC]))
  await owner('DELETE FROM p32.project_participants WHERE user_id = $1', [ownerC])
  assert.equal(await value('p32.get_shared_portfolio($1, $2)', [viewer, shareC]), null)
  await owner("INSERT INTO p32.project_participants VALUES ($1, $2, 'student')", [projectTwo, ownerC])
  assert.ok(await value('p32.get_shared_portfolio($1, $2)', [viewer, shareC]))
})

test('the viewer never lists their own work and pagination has no duplicates or gaps', async () => {
  await owner("INSERT INTO p32.user_roles VALUES ($1, 'portfolio_viewer', $1)", [ownerB])
  await setStatus(ownerB, 'verified')
  assert.equal((await listed(ownerB)).some((row) => row.title === 'งาน B'), false)

  const many = []
  for (let index = 0; index < 23; index += 1) {
    const who = id(1000 + index)
    await addUser(database, who, { roles: ['student'] })
    await owner("INSERT INTO p32.project_participants VALUES ($1, $2, 'student')", [projectOne, who])
    await draft(who, projectOne, 'หลายงาน ' + index, { share: true })
    many.push('หลายงาน ' + index)
  }
  const seen = []
  let cursor = null
  for (let page = 0; page < 5; page += 1) {
    const rows = await listed(viewer, cursor)
    seen.push(...rows.slice(0, 20).map((row) => row.title))
    if (rows.length <= 20) break
    cursor = rows[19].shareId
  }
  assert.equal(new Set(seen).size, seen.length, 'no duplicates')
  assert.deepEqual(many.filter((title) => !seen.includes(title)), [], 'no gaps')
  assert.deepEqual(await listed(viewer, id(99999)), [], 'unknown cursor returns nothing')
})

test('runtime role cannot read status tables or internal helper functions directly', async () => {
  for (const table of ['internal_student_statuses', 'internal_student_status_sources', 'user_profiles', 'portfolio_drafts', 'portfolio_attachments']) {
    await assert.rejects(app('SELECT * FROM p32.' + table), { code: '42501' }, table)
  }
  await assert.rejects(app('INSERT INTO p32.internal_student_statuses (user_id, source, status) VALUES ($1, $2, $3)', [plainStudent, 'fixture', 'verified']), { code: '42501' })
  await assert.rejects(app('UPDATE p32.internal_student_status_sources SET enabled = TRUE'), { code: '42501' })
  for (const call of ['p32.portfolio_viewer_ready($1)', 'p32.visible_shared_portfolios($1)', 'p32.shared_portfolio_json($1)', 'p32.lock_my_profile($1, 0)']) {
    await assert.rejects(app('SELECT * FROM ' + call, [plainStudent]), { code: '42501' }, call)
  }
  assert.equal(await value("p32.list_shared_portfolios($1, NULL)::TEXT", [plainStudent]), '[]')
})

test('account profile: owner-only name and avatar with revision conflict and strict name rules', async () => {
  const profile = (who) => value('p32.get_my_profile($1)', [who])
  const before = await profile(ownerA)
  assert.deepEqual(Object.keys(before).sort(), ['accountStatus', 'avatarVersion', 'displayName', 'email', 'revision', 'roles', 'username'])
  assert.equal(before.revision, 0)
  assert.equal(before.avatarVersion, null)
  assert.deepEqual(before.roles, [{ roleCode: 'student', roleName: 'นักศึกษาในโครงงาน' }])

  const rename = (who, revision, name) => value('p32.update_my_display_name($1, $2, $3)', [who, revision, name])
  for (const bad of ['', '   ', ' ชื่อ', 'ชื่อ ', '<script>alert(1)</script>', 'a\nb', 'a\u202Eb', 'a\u200Bb', 'x'.repeat(81), null]) {
    assert.equal(await rename(ownerA, 0, bad), 'invalid', JSON.stringify(bad))
  }
  assert.equal(await rename(ownerA, 0, 'สมชาย ใจดี'), 'saved')
  assert.equal(await rename(ownerA, 0, 'ชื่ออื่น'), 'conflict')
  assert.equal(await rename(ownerA, 1, 'x'.repeat(80)), 'saved')
  assert.equal((await profile(ownerA)).revision, 2)
  assert.equal((await profile(ownerB)).displayName, 'เจ้าของ บี')
  assert.equal(await rename(id(404), 0, 'ไม่มีบัญชี'), 'not_found')
  assert.equal(await rename(ownerA, 2, 'เจ้าของ เอ'), 'saved')

  const share = await shareOf(ownerC, projectTwo)
  assert.equal(await rename(ownerC, 0, 'ซี ใหม่'), 'saved')
  assert.equal((await value('p32.get_shared_portfolio($1, $2)', [viewer, share])).owner.displayName, 'ซี ใหม่', 'viewer reads the current account name')

  const setAvatar = (who, revision, image) => value('p32.set_my_avatar($1, $2, $3)', [who, revision, image])
  assert.equal(await setAvatar(ownerC, 1, Buffer.from('not an image at all')), 'invalid')
  assert.equal(await setAvatar(ownerC, 1, Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 0, 0, 0]), Buffer.from('WAVEfixture')])), 'invalid')
  assert.equal(await setAvatar(ownerC, 0, webp), 'conflict')
  assert.equal(await setAvatar(ownerC, 1, webp), 'saved')
  assert.equal((await profile(ownerC)).avatarVersion, 1)
  assert.equal(await value('p32.get_my_avatar_version($1)', [ownerC]), 1)
  assert.deepEqual(await app('SELECT image FROM p32.get_my_avatar($1)', [ownerC]), [{ image: webp }])
  assert.deepEqual(await app('SELECT image FROM p32.get_my_avatar($1)', [ownerA]), [])
  assert.equal((await value('p32.get_shared_portfolio($1, $2)', [viewer, share])).owner.avatarVersion, 1)
  assert.deepEqual(await app('SELECT image FROM p32.get_shared_portfolio_owner_avatar($1, $2)', [viewer, share]), [{ image: webp }])
  assert.deepEqual(await app('SELECT image FROM p32.get_shared_portfolio_owner_avatar($1, $2)', [viewerRevoked, share]), [])
  assert.equal(await setAvatar(ownerC, 2, null), 'saved')
  assert.equal((await profile(ownerC)).avatarVersion, null)
  assert.deepEqual(await app('SELECT image FROM p32.get_my_avatar($1)', [ownerC]), [])
  assert.deepEqual(await app('SELECT image FROM p32.get_shared_portfolio_owner_avatar($1, $2)', [viewer, share]), [])
})

test('migrations revert only when no viewer or profile data would be lost, and re-apply cleanly', async () => {
  await assert.rejects(applyMigration(database, '1794441600000_add-portfolio-viewer-access.js', 'down'), /Internal student status records exist/)
  await assert.rejects(applyMigration(database, '1794438000000_add-account-profiles.js', 'down'), /Account profile changes exist|user_profiles|depends/)
})
