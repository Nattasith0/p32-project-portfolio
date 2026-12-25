import test from 'node:test'
import assert from 'node:assert/strict'
import {
  confirmImport, DataImportError, dataImportErrorMessage, describeChanges, issueLabel, listImportPeople, MAX_PACK_BYTES, orderImportRows, previewImport, readPackFile, rejectReceivedBatch,
} from '../src/api/dataImportApi.ts'
import { focusLinks, navigationGroups, workspaceRoleForPath } from '../src/components/layout/focusNavigation.ts'

const signal = new AbortController().signal
const row = (status, extra = {}) => ({ recordId: status, version: 1, status, issues: [], target: status, title: null, courseCode: null, newCourse: false, course: null, changes: null, ...extra })

test('each role calls only its own import address and writes carry the session token', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, init = {}) => {
    calls.push([url, init.method, init.headers?.['X-CSRF-Token'], init.body && JSON.parse(init.body)])
    return url.includes('/auth/csrf') ? Response.json({ csrfToken: 'a'.repeat(43) }) : Response.json({ rows: [], people: [], nextCursor: null })
  })
  const options = { courseOfferingId: null, managers: {} }
  await previewImport('course_manager', { batch: { a: 1 } }, options, signal)
  await confirmImport('system_admin', { receivedId: 'r-1' }, options, 'f', signal)
  await listImportPeople('course_manager', false, 'x y', signal)
  await rejectReceivedBatch('course_manager', 'r 1', 'ส่งผิดภาคเรียน', signal)
  const own = calls.filter(([url]) => !url.includes('/auth/'))
  assert.deepEqual(own.map(([url, method]) => [url, method]), [
    ['/api/v1/course-manager/imports/preview', 'POST'], ['/api/v1/admin/reference-imports/confirm', 'POST'],
    ['/api/v1/course-manager/imports/people?waiting=false&after=x%20y', 'GET'],
    ['/api/v1/course-manager/imports/received/r%201/reject', 'POST'],
  ])
  assert.ok(own[0][2] && own[1][2] && !own[2][2])
  assert.deepEqual(own[0][3], { batch: { a: 1 }, ...options })
  assert.deepEqual(own[1][3], { receivedId: 'r-1', ...options, fingerprint: 'f' })
  assert.deepEqual(own[3][3], { reason: 'ส่งผิดภาคเรียน' })
})

test('messages name the point to fix, and unknown server text is not shown', () => {
  assert.equal(dataImportErrorMessage(new DataImportError(422, 'INVALID_IMPORT_PACK', 'target_system ต้องเป็น "P32"')), 'target_system ต้องเป็น "P32"')
  assert.match(dataImportErrorMessage(new DataImportError(401, 'AUTH_REQUIRED', 'x')), /^เซสชันหมดอายุ/)
  assert.ok(!dataImportErrorMessage(new DataImportError(500, 'INTERNAL_ERROR', 'secret')).includes('secret'))
  assert.ok(!dataImportErrorMessage(new DataImportError(502, 'UNKNOWN', '')).includes('undefined'))
  assert.match(dataImportErrorMessage(new DataImportError(409, 'BATCH_REJECTED', 'แพ็กนี้ตอบผู้ส่งไปแล้ว')), /ตอบผู้ส่ง/)
  assert.match(issueLabel('COURSE_NOT_FOUND'), /IF01/)
  assert.equal(issueLabel('constructor-like'), 'ข้อมูลไม่ผ่านการตรวจ')
})

test('the pack file is read as strict UTF-8 JSON within the size limit', async () => {
  assert.deepEqual(await readPackFile(new File(['{"a":"ก"}'], 'a.json')), { a: 'ก' })
  for (const content of ['{', new Uint8Array([0x22, 0xff, 0x22])]) {
    await assert.rejects(readPackFile(new File([content], 'a.json')), (error) => /JSON/.test(dataImportErrorMessage(error)))
  }
  await assert.rejects(readPackFile(new File([], 'a.json')), { status: 413 })
  await assert.rejects(readPackFile(new File([new Uint8Array(MAX_PACK_BYTES + 1)], 'a.json')), { status: 413 })
})

test('problems come first and changes say who loses access', () => {
  assert.deepEqual(orderImportRows(['same', 'new', 'pending', 'update', 'error'].map((status) => row(status))).map((item) => item.status), ['error', 'pending', 'new', 'update', 'same'])
  assert.deepEqual(describeChanges(row('new')), [])
  const lines = describeChanges(row('update', { changes: { title: { from: null, to: 'ข' }, advisor: null, added: ['S3'], removed: ['S1', 'S2'] } }))
  assert.deepEqual(lines, ['ชื่อ: ไม่มีชื่อ → ข', 'เพิ่มสมาชิก: S3', 'สมาชิกออก (หมดสิทธิ์ทันที): S1, S2'])
})

test('the import pages appear only in the workspace of their role', () => {
  const access = { roles: ['course_manager', 'system_admin', 'advisor'], items: ['manager-imports', 'admin-reference-imports'] }
  const paths = (role) => focusLinks(access, role).map((link) => link.href)
  assert.deepEqual(paths('course_manager'), ['/course-manager/imports'])
  assert.deepEqual(paths('system_admin'), ['/admin/roles', '/admin/logs', '/admin/reference-imports'])
  assert.deepEqual(paths('advisor'), [])
  assert.equal(workspaceRoleForPath('/course-manager/imports', { roles: ['system_admin'], items: [] }), null)
  const group = navigationGroups(focusLinks(access, 'course_manager'), '/course-manager/imports').find((item) => item.active)
  assert.deepEqual([group.label, group.links[0].short], ['โครงงาน', 'นำเข้าโครงงาน'])
})
