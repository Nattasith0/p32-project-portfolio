import assert from 'node:assert/strict'
import test from 'node:test'
import { downloadThesisPdf, getThesis, reviewThesis, thesisErrorMessage, thesisPdfUrl } from '../src/api/thesisReviewApi.ts'

const requestId = '00000000-0000-4000-8000-000000000071'
const at = '2026-12-02T06:00:00Z'
const checklist = [1, 2].map((itemNumber) => ({ itemNumber, label: `รายการตรวจ ${itemNumber}` }))
const check = (itemNumber, outcome, extra = {}) => ({ itemNumber, label: `รายการเดิม ${itemNumber}`, outcome, note: null, ...extra })
const pending = {
  version: 3, submittedAt: at, status: 'pending', reviewer: null, reviewedAt: null,
  checklistRevision: null, checks: null, bindingDecision: null,
}
const endorsed = {
  version: 2, submittedAt: at, status: 'endorsed', reviewer: 'ที่ปรึกษาสมมติ', reviewedAt: at, checklistRevision: 'p32-dev-v1',
  checks: [check(1, 'passed'), check(2, 'not_applicable', { note: 'ไม่เกี่ยวข้อง' })],
  bindingDecision: { outcome: 'changes_required', note: 'ส่งกลับ', decidedAt: at, decider: 'ผู้ดูแลสมมติ' },
}
const returned = {
  version: 1, submittedAt: at, status: 'changes_required', reviewer: 'ที่ปรึกษาสมมติ', reviewedAt: at, checklistRevision: 'legacy-v0',
  checks: [check(1, 'passed'), check(2, 'changes_required', { note: 'แก้ข้อ 2' })], bindingDecision: null,
}
const withFile = (version, pdfBytes = 2048) => ({ ...version, submittedByName: 'นักศึกษาสมมติ', pdfBytes })
const page = (versions, nextBefore = null) => Response.json({ checklist, versions, nextBefore })

test('reads thesis versions with reviews, binding decisions and file metadata for every role path', async (t) => {
  const signal = new AbortController().signal
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.equal(path, '/api/v1/student/theses/' + requestId)
    assert.equal(options.credentials, 'same-origin')
    assert.equal(options.signal, signal)
    return page([withFile(pending), withFile(endorsed, 4096), withFile(returned, 1536)])
  })
  const result = await getThesis('student', requestId.toUpperCase(), null, signal)
  assert.deepEqual(result.versions.map(({ version, status, pdfBytes }) => [version, status, pdfBytes]),
    [[3, 'pending', 2048], [2, 'endorsed', 4096], [1, 'changes_required', 1536]])
  assert.equal(result.versions[1].bindingDecision.outcome, 'changes_required')
  assert.equal(result.versions[2].checklistRevision, 'legacy-v0')
  assert.equal(result.versions[2].checks[0].label, 'รายการเดิม 1')
})

test('keeps legacy thesis history readable and reports missing recorded labels as gaps', async (t) => {
  const noLabel = { ...endorsed, version: 1, bindingDecision: null, checks: [{ itemNumber: 1, outcome: 'passed', note: null }] }
  t.mock.method(globalThis, 'fetch', async () => page([noLabel]))
  const [version] = (await getThesis('advisor', requestId, null, new AbortController().signal)).versions
  assert.equal(version.checks[0].label, null)
  assert.notEqual(version.checks[0].label, checklist[0].label)
  assert.deepEqual([version.submittedByName, version.pdfBytes], [null, null])
})

test('rejects malformed thesis reviews, decisions, metadata and ordering', async (t) => {
  let response
  t.mock.method(globalThis, 'fetch', async () => response)
  for (response of [
    page([{ ...withFile(pending), pdfBytes: 8 }]),
    page([{ ...withFile(pending), submittedByName: ' ' }]),
    page([{ ...pending, pdfBytes: 2048 }]),
    page([{ ...pending, checks: returned.checks }]),
    page([{ ...pending, bindingDecision: endorsed.bindingDecision }]),
    page([{ ...returned, bindingDecision: endorsed.bindingDecision }]),
    page([{ ...endorsed, checks: returned.checks }]),
    page([{ ...returned, checks: endorsed.checks }]),
    page([{ ...endorsed, checks: [check(1, 'not_applicable', { note: 'x' })] }]),
    page([{ ...endorsed, checks: [check(1, 'passed'), check(1, 'passed')] }]),
    page([{ ...endorsed, checklistRevision: null }]),
    page([{ ...endorsed, bindingDecision: { ...endorsed.bindingDecision, note: null } }]),
    page([{ ...endorsed, bindingDecision: undefined }]),
    page([returned, endorsed]),
    page([endorsed], 2),
    Response.json({ versions: [], nextBefore: null }),
  ]) await assert.rejects(getThesis('student', requestId, null, new AbortController().signal), TypeError)
  response = page([returned])
  await assert.rejects(getThesis('student', requestId, 0, new AbortController().signal), TypeError)
})

test('follows the older thesis cursor, including gaps in manager history, and builds scoped URLs', async (t) => {
  const approved = (version) => withFile({ ...endorsed, version })
  const first = [12, 11, 10, 9, 8, 7, 6, 4, 3, 2].map(approved)
  let response = page(first, 2)
  t.mock.method(globalThis, 'fetch', async (path) => {
    assert.match(path, /^\/api\/v1\/course-manager\/theses\/[\da-f-]+(\?before=\d+)?$/)
    return response
  })
  const result = await getThesis('course-manager', requestId, null, new AbortController().signal)
  assert.equal(result.nextBefore, 2)
  response = page([approved(1)])
  assert.deepEqual((await getThesis('course-manager', requestId, 2, new AbortController().signal)).versions.map(({ version }) => version), [1])
  assert.equal(thesisPdfUrl('advisor', requestId.toUpperCase(), 2), `/api/v1/advisor/theses/${requestId}/versions/2/pdf`)
  for (const [area, id, version] of [['student', 'invalid', 1], ['student', requestId, 0], ['student', requestId, 1.5]]) {
    await assert.rejects(downloadThesisPdf(area, id, version), TypeError)
  }
})

test('downloads thesis PDFs with session cookies and names each request and version', async (t) => {
  const bytes = '%PDF-1.7\nthesis fixture\n%%EOF\n'
  const signal = new AbortController().signal
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.equal(path, thesisPdfUrl('course-manager', requestId, 3))
    assert.equal(options.credentials, 'same-origin')
    assert.equal(options.cache, 'no-store')
    assert.equal(options.redirect, 'error')
    assert.equal(options.signal, signal)
    assert.deepEqual(options.headers, { Accept: 'application/pdf' })
    return new Response(bytes, { headers: { 'Content-Type': 'application/pdf' } })
  })
  const file = await downloadThesisPdf('course-manager', requestId.toUpperCase(), 3, signal)
  assert.equal(await file.blob.text(), bytes)
  assert.equal(file.filename, `thesis-${requestId}-v3.pdf`)
})

test('keeps HTTP status on thesis download errors and rejects non-PDF or oversized responses', async (t) => {
  let response
  t.mock.method(globalThis, 'fetch', async () => response)
  for (const status of [401, 403, 404]) {
    response = Response.json({ code: 'THESIS_NOT_AVAILABLE' }, { status })
    await assert.rejects(downloadThesisPdf('student', requestId, 1), { status })
  }
  for (response of [
    Response.json({ unexpected: true }),
    new Response('not a PDF file', { headers: { 'Content-Type': 'application/pdf' } }),
    new Response(new Uint8Array(5242881), { headers: { 'Content-Type': 'application/pdf' } }),
  ]) await assert.rejects(downloadThesisPdf('student', requestId, 1), TypeError)
  const controller = new AbortController()
  controller.abort()
  response = new Response('%PDF-1.7\nfixture', { headers: { 'Content-Type': 'application/pdf' } })
  await assert.rejects(downloadThesisPdf('student', requestId, 1, controller.signal), { name: 'AbortError' })
})

test('PLAN-14 reads the checklist revision in use and sends it with the advisor result', async (t) => {
  let revision = 'p32-dev-v1'
  let posted
  let reply = () => new Response(null, { status: 204 })
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    if (path === '/api/v1/auth/csrf') return Response.json({ csrfToken: 'c'.repeat(43) })
    if (options.method === 'POST') { posted = JSON.parse(options.body); return reply() }
    return Response.json({ checklist, versions: [], nextBefore: null, checklistRevision: revision })
  })
  const signal = new AbortController().signal
  assert.equal((await getThesis('advisor', requestId, null, signal)).checklistRevision, revision)
  for (revision of ['', ' ', 5]) await assert.rejects(getThesis('advisor', requestId, null, signal), TypeError)

  const items = [{ itemNumber: 1, outcome: 'passed', note: null }]
  await reviewThesis(requestId, 1, items, signal, 'p32-dev-v1')
  assert.deepEqual(posted, { items, checklistRevision: 'p32-dev-v1' })
  await reviewThesis(requestId, 1, items, signal, null)
  assert.deepEqual(posted, { items })

  reply = () => Response.json({ code: 'THESIS_CHECKLIST_CHANGED' }, { status: 409 })
  await assert.rejects(reviewThesis(requestId, 1, items, signal, 'old'), (error) => thesisErrorMessage(error).includes('รุ่นเช็กลิสต์เปลี่ยนแล้ว'))
})
