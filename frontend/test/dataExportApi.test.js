import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DataExportError, dataExportErrorMessage, deliverExport, describeEvidence, describeExport, describeExportError, exportStates, MAX_RECEIPT_BYTES, readReceiptFile,
} from '../src/api/dataExportApi.ts'
import { focusLinks, navigationGroups, workspaceRoleForPath } from '../src/components/layout/focusNavigation.ts'

const at = (state, code = null) => ({ state, lastAttempt: { at: '', channel: 'api', code } })

test('FR-16.06 only a confirmed pack reads as received', () => {
  assert.deepEqual(Object.keys(exportStates).filter((state) => exportStates[state].tone === 'ok'), ['accepted'])
  assert.match(exportStates.waiting.label, /รอ P1P2 ยืนยัน/)
  assert.match(describeExport(at('unknown', 'DESTINATION_TIMEOUT')), /ส่งอีกครั้งได้/)
  assert.match(describeExport(at('unknown', 'RECEIPT_MISMATCH')), /ใบรับผลยืนยันแพ็กนี้ไม่ได้/)
  assert.match(describeExport(at('failed', 'DESTINATION_401')), /กุญแจ/)
  assert.match(describeExport(at('rejected')), /เตรียมแพ็กใหม่/)
  assert.match(describeExport(at('waiting', 'DESTINATION_503')), /ตรวจผลครั้งล่าสุดไม่สำเร็จ/)
  assert.equal(describeExport({ state: 'ready', lastAttempt: null }), '')
})

test('evidence and partner errors read as plain text', () => {
  assert.deepEqual(describeEvidence({ evidence: [{ milestone: 'report_1', version: 2 }, { milestone: 'thesis', version: 1 }] }), ['รายงานครั้งที่ 1 ฉบับที่ 2', 'เล่มที่อนุมัติแล้ว ฉบับที่ 1'])
  assert.equal(describeExportError({ row: 2, field: 'x', message: 'ผิด' }), 'รายการที่ 2 · x · ผิด')
  assert.equal(describeExportError({ message: 'ผิด' }), 'ผิด')
})

test('messages tell the manager what to do next without showing internals', () => {
  assert.equal(dataExportErrorMessage(new DataExportError(409, 'EXPORT_CHANGED', 'ดูใหม่')), 'ดูใหม่')
  assert.equal(dataExportErrorMessage(new DataExportError(422, 'RECEIPT_MISMATCH', 'ไม่ใช่ของแพ็กนี้')), 'ไม่ใช่ของแพ็กนี้')
  assert.match(dataExportErrorMessage(new DataExportError(401)), /เซสชันหมดอายุ/)
  for (const error of [new DataExportError(500, 'INTERNAL', 'stack'), new TypeError('fetch failed')]) assert.match(dataExportErrorMessage(error), /ลองอีกครั้ง/)
})

test('receipt files are checked before they are sent', async () => {
  assert.deepEqual(await readReceiptFile(new File(['{"a":1}'], 'r.json')), { a: 1 })
  await assert.rejects(readReceiptFile(new File(['{'], 'r.json')), /JSON/)
  for (const size of [0, MAX_RECEIPT_BYTES + 1]) await assert.rejects(readReceiptFile(new File([new Uint8Array(size)], 'r.json')), { status: 413 })
})

const token = 'a'.repeat(43)
test('sending carries the CSRF token and an empty body', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push([url, options])
    return Response.json(String(url).includes('/exports/') ? { state: 'waiting', code: null } : { csrfToken: token })
  })
  assert.equal((await deliverExport('id 1', new AbortController().signal)).state, 'waiting')
  const [url, options] = calls.at(-1)
  assert.deepEqual([url, options.method, options.body, options.headers['X-CSRF-Token'], options.redirect], ['/api/v1/course-manager/exports/id%201/deliver', 'POST', '{}', token, 'error'])
})

test('the page appears only for course managers', () => {
  const access = { roles: ['course_manager', 'advisor'], items: ['manager-exports'] }
  assert.deepEqual(focusLinks(access, 'course_manager').map((link) => link.href), ['/course-manager/exports'])
  assert.deepEqual(focusLinks(access, 'advisor'), [])
  assert.equal(workspaceRoleForPath('/course-manager/exports', { roles: ['advisor'], items: [] }), null)
  assert.equal(navigationGroups(focusLinks(access, 'course_manager'), '/course-manager/exports').find((group) => group.active).links[0].short, 'ส่งผลให้ P1P2')
})
