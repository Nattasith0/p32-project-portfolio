import assert from 'node:assert/strict'
import test from 'node:test'
import {
  certifyExamRequest, downloadExamPdf, downloadSimilarityPdf, examPdfUrl, ExamRequestInputError, listAdvisorExamRequests,
  listExamRequests, recordExamSimilarity, returnExamRequest,
} from '../src/api/examRequestApi.ts'

const projectId = '00000000-0000-4000-8000-000000000042'
const requestId = '00000000-0000-4000-8000-000000000051'
const reviewedAt = '2026-12-02T04:00:00Z'
const legacy = {
  requestId, projectId, groupLabel: 'B', courseCode: 'PROJECT', termCode: '1', academicYear: 2569,
  versionNumber: 3, title: 'ขอสอบโครงงาน', submittedAt: '2026-12-02T03:00:00Z', status: 'eligible',
  documentReview: { outcome: 'documents_complete', note: 'เอกสารครบ', recordedAt: reviewedAt },
  eligibility: { outcome: 'eligible', note: 'มีสิทธิ์สอบ', authority: 'ประธานหลักสูตรสมมติ', recordedAt: reviewedAt },
  schedule: null, examResult: null, resultRecorder: null,
}
const pending = {
  ...legacy, status: 'changes_requested', eligibility: null,
  documentReview: { outcome: 'changes_requested', note: 'แก้ไขเอกสาร', recordedAt: reviewedAt },
}
const sizes = { form: 2048, manuscript: 4096, supporting: 1024, evidence: 1536 }
const withFiles = (item, fileBytes = sizes) => ({ ...item, submittedByName: 'นักศึกษาสมมติ', fileBytes })
const page = (requests) => Response.json({ requests, nextCursor: null })

test('reads exam request submitter and file sizes and keeps legacy pages readable', async (t) => {
  let requests = [withFiles(legacy)]
  const signal = new AbortController().signal
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.equal(path, '/api/v1/student/exam-requests/projects/' + projectId)
    assert.equal(options.credentials, 'same-origin')
    assert.equal(options.signal, signal)
    return page(requests)
  })

  const [eligible] = (await listExamRequests('student', projectId, null, signal)).requests
  assert.equal(eligible.submittedByName, 'นักศึกษาสมมติ')
  assert.deepEqual(eligible.fileBytes, { ...sizes, certification: null })

  requests = [withFiles(pending, { ...sizes, evidence: null })]
  assert.equal((await listExamRequests('student', projectId, null, signal)).requests[0].fileBytes.evidence, null)

  // API ก่อน migration ไม่ส่งข้อมูลไฟล์ ให้แยกเป็น "ยังไม่ทราบ" ไม่ใช่ "ไม่มีไฟล์"
  requests = [legacy]
  const [old] = (await listExamRequests('student', projectId, null, signal)).requests
  assert.equal(old.fileBytes, null)
  assert.equal(old.submittedByName, null)
  assert.equal(old.eligibility.authority, legacy.eligibility.authority)
})

test('rejects partial or contradictory exam request file metadata', async (t) => {
  let item
  t.mock.method(globalThis, 'fetch', async () => page([item]))
  for (item of [
    { ...legacy, fileBytes: sizes },
    { ...legacy, submittedByName: 'นักศึกษาสมมติ' },
    withFiles(legacy, { ...sizes, manuscript: 8 }),
    withFiles(legacy, { ...sizes, form: 5242881 }),
    withFiles(legacy, { ...sizes, supporting: '1024' }),
    withFiles(legacy, { ...sizes, evidence: null }),
    withFiles(pending, sizes),
    withFiles(legacy, { ...sizes, assessment: 100 }),
    { ...withFiles(legacy), submittedByName: ' ' },
  ]) await assert.rejects(listExamRequests('student', projectId, null, new AbortController().signal), TypeError)
})

test('builds scoped exam file URLs and rejects invalid targets before fetching', async (t) => {
  t.mock.method(globalThis, 'fetch', () => assert.fail('Invalid targets must not be fetched'))
  assert.equal(examPdfUrl('student', requestId.toUpperCase(), 'manuscript'),
    '/api/v1/student/exam-requests/' + requestId + '/manuscript')
  assert.equal(examPdfUrl('course-manager', requestId, 'evidence'),
    '/api/v1/course-manager/exam-requests/' + requestId + '/evidence')
  const item = { requestId, projectId, versionNumber: 3 }
  for (const args of [
    ['student', { ...item, requestId: 'invalid' }, 'form'],
    ['student', { ...item, projectId: 'invalid' }, 'form'],
    ['student', { ...item, versionNumber: 0 }, 'supporting'],
    ['student', item, 'assessment'],
  ]) await assert.rejects(downloadExamPdf(...args), TypeError)
})

test('downloads every exam file kind with session cookies and names each version and kind', async (t) => {
  const bytes = '%PDF-1.7\nexam fixture\n%%EOF\n'
  const signal = new AbortController().signal
  let kind = 'form'
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.equal(path, examPdfUrl('student', requestId, kind))
    assert.equal(options.credentials, 'same-origin')
    assert.equal(options.cache, 'no-store')
    assert.equal(options.redirect, 'error')
    assert.equal(options.signal, signal)
    assert.deepEqual(options.headers, { Accept: 'application/pdf' })
    return new Response(bytes, { headers: { 'Content-Type': 'application/pdf' } })
  })
  for (kind of ['form', 'manuscript', 'supporting', 'evidence']) {
    const file = await downloadExamPdf('student', { requestId, projectId: projectId.toUpperCase(), versionNumber: 3 }, kind, signal)
    assert.equal(await file.blob.text(), bytes)
    assert.equal(file.filename, `exam-request-${projectId}-v3-${kind}.pdf`)
  }
})

test('keeps HTTP status on exam download errors and rejects non-PDF or oversized responses', async (t) => {
  let response
  t.mock.method(globalThis, 'fetch', async () => response)
  const item = { requestId, projectId, versionNumber: 1 }
  for (const status of [401, 403, 404]) {
    response = Response.json({ code: 'EXAM_REQUEST_NOT_FOUND' }, { status })
    await assert.rejects(downloadExamPdf('student', item, 'evidence'), { status })
  }
  for (response of [
    Response.json({ unexpected: true }),
    new Response('not a PDF file', { headers: { 'Content-Type': 'application/pdf' } }),
    new Response(new Uint8Array(5242881), { headers: { 'Content-Type': 'application/pdf' } }),
  ]) await assert.rejects(downloadExamPdf('student', item, 'form'), TypeError)
  const controller = new AbortController()
  controller.abort()
  response = new Response('%PDF-1.7\nfixture', { headers: { 'Content-Type': 'application/pdf' } })
  await assert.rejects(downloadExamPdf('student', item, 'form', controller.signal), { name: 'AbortError' })
})

const signedAt = '2026-12-02T03:30:00Z'
const certified = { outcome: 'certified', note: '', recordedAt: signedAt, reviewerName: 'อาจารย์สมมติ' }
const fiveSizes = { ...sizes, certification: 3072 }
const waiting = withFiles(
  { ...legacy, status: 'submitted', advisorReview: null, documentReview: null, eligibility: null },
  { ...sizes, certification: null, evidence: null },
)
const queued = withFiles(
  { ...waiting, status: 'advisor_certified', advisorReview: certified }, { ...fiveSizes, evidence: null },
)
const check = {
  sequence: 1, similarityPercent: 31.25, outcome: 'revision_required', considerer: 'ผู้รับผิดชอบรายวิชาสมมติ',
  note: 'ตามรายงานภายนอก', recordedAt: reviewedAt, recordedByName: 'ผู้ดูแลสมมติ', reportBytes: 900,
}
const managed = (item, similarityChecks = [], latestCheckedVersion = null) => ({ ...item, similarityChecks, latestCheckedVersion })

test('reads advisor certification states and keeps requests from before certification apart', async (t) => {
  let requests
  t.mock.method(globalThis, 'fetch', async () => page(requests))
  const read = async () => (await listExamRequests('student', projectId, null, new AbortController().signal)).requests[0]

  requests = [waiting]
  assert.deepEqual([(await read()).status, (await read()).advisorReview], ['submitted', null])
  requests = [queued]
  assert.deepEqual([(await read()).advisorReview.reviewerName, (await read()).fileBytes.certification], ['อาจารย์สมมติ', 3072])
  requests = [withFiles(
    { ...waiting, status: 'changes_requested', advisorReview: { ...certified, outcome: 'changes_requested', note: 'แก้บทที่ 3' } },
    { ...sizes, certification: null, evidence: null },
  )]
  assert.equal((await read()).status, 'changes_requested')
  // ข้อมูลเดิมที่ผู้ดูแลพิจารณาไว้ก่อนมีขั้นรับรอง
  requests = [withFiles(legacy, { ...sizes, certification: null })]
  assert.deepEqual([(await read()).status, (await read()).advisorReview, (await read()).fileBytes.certification], ['eligible', null, null])

  for (const item of [
    { ...queued, status: 'submitted' },
    { ...waiting, status: 'advisor_certified' },
    { ...queued, fileBytes: { ...sizes, certification: null, evidence: null } },
    { ...waiting, fileBytes: { ...fiveSizes, evidence: null } },
    { ...queued, advisorReview: { ...certified, outcome: 'approved' } },
    { ...queued, advisorReview: { ...certified, reviewerName: '' } },
    withFiles({ ...waiting, status: 'changes_requested', advisorReview: { ...certified, outcome: 'changes_requested' } },
      { ...sizes, certification: null, evidence: null }),
  ]) {
    requests = [item]
    await assert.rejects(read(), TypeError, JSON.stringify(item.advisorReview) + item.status)
  }
})

test('reads similarity checks only in the course manager area and rejects malformed ones', async (t) => {
  let item
  t.mock.method(globalThis, 'fetch', async () => page([item]))
  const read = async (area) => (await listExamRequests(area, null, null, new AbortController().signal)).requests[0]
  item = managed(queued, [check, { ...check, sequence: 2, similarityPercent: 0, outcome: 'acceptable' }], 3)
  const found = await read('course-manager')
  assert.deepEqual([found.similarity.checks.map((entry) => entry.similarityPercent), found.similarity.latestCheckedVersion], [[31.25, 0], 3])
  item = managed(queued)
  assert.deepEqual((await read('course-manager')).similarity, { checks: [], latestCheckedVersion: null })
  assert.equal((await read('student')).similarity, null)
  for (item of [
    managed(queued, [{ ...check, similarityPercent: 101 }], 3), managed(queued, [{ ...check, similarityPercent: '31' }], 3),
    managed(queued, [{ ...check, sequence: 2 }], 3), managed(queued, [{ ...check, outcome: 'passed' }], 3),
    managed(queued, [{ ...check, reportBytes: 3 }], 3), managed(queued, [check], null), managed(queued, [], 0),
  ]) await assert.rejects(read('course-manager'), TypeError, JSON.stringify(item.similarityChecks))
})

test('reads the advisor queue without later decision details', async (t) => {
  let item = queued
  let expected = '/api/v1/advisor/exam-requests?view=pending'
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.equal(path, expected)
    assert.equal(options.cache, 'no-store')
    return page([item])
  })
  const signal = new AbortController().signal
  assert.equal((await listAdvisorExamRequests('pending', null, signal)).requests[0].status, 'advisor_certified')
  expected = '/api/v1/advisor/exam-requests?view=all&after=' + requestId
  item = { ...withFiles(legacy, { ...sizes, certification: null, evidence: null }), eligibility: null }
  assert.equal((await listAdvisorExamRequests('all', requestId.toUpperCase(), signal)).requests[0].status, 'eligible')
  item = withFiles(legacy, { ...sizes, certification: null })
  await assert.rejects(listAdvisorExamRequests('all', requestId, signal), TypeError)
  await assert.rejects(listAdvisorExamRequests('mine', null, signal), TypeError)
})

test('sends certification, return and similarity records only after the form is complete', async (t) => {
  const calls = []
  let response = () => new Response(null, { status: 204 })
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    if (path === '/api/v1/auth/csrf') return Response.json({ csrfToken: 'a'.repeat(43) })
    calls.push({ path, options })
    return response()
  })
  const signal = new AbortController().signal
  const pdf = new File(['%PDF-1.7\nsigned\n%%EOF\n'], 'signed.pdf', { type: 'application/pdf' })
  const form = (entries) => { const data = new FormData(); for (const [key, value] of entries) data.set(key, value); return data }

  for (const entries of [[['signed', pdf]], [['confirmed', 'true']], [['confirmed', 'true'], ['signed', pdf], ['note', 'ก'.repeat(2001)]]]) {
    await assert.rejects(certifyExamRequest(requestId, form(entries), signal), ExamRequestInputError)
  }
  await assert.rejects(returnExamRequest(requestId, form([['note', '  ']]), signal), ExamRequestInputError)
  const similarity = [['similarityPercent', '31.25'], ['outcome', 'revision_required'], ['considerer', 'ผู้พิจารณา'], ['note', 'ตามรายงาน'], ['report', pdf]]
  for (const [key, value] of [['similarityPercent', '100.5'], ['similarityPercent', '1.234'], ['similarityPercent', ''], ['outcome', ''], ['considerer', ''], ['report', '']]) {
    await assert.rejects(recordExamSimilarity(requestId, 0, form([...similarity.filter(([name]) => name !== key), [key, value]]), signal), ExamRequestInputError, key + value)
  }
  assert.equal(calls.length, 0)

  await certifyExamRequest(requestId, form([['confirmed', 'true'], ['note', ''], ['signed', pdf]]), signal)
  await returnExamRequest(requestId, form([['note', ' แก้บทที่ 3 ']]), signal)
  await recordExamSimilarity(requestId, 1, form(similarity), signal)
  assert.deepEqual(calls.map(({ path }) => path), [
    `/api/v1/advisor/exam-requests/${requestId}/certification`, `/api/v1/advisor/exam-requests/${requestId}/return`,
    `/api/v1/course-manager/exam-requests/${requestId}/similarity-checks`,
  ])
  assert.deepEqual([...calls[0].options.body.keys()], ['confirmed', 'note', 'signed'])
  assert.deepEqual(JSON.parse(calls[1].options.body), { note: 'แก้บทที่ 3' })
  assert.equal(calls[2].options.body.get('previous'), '1')
  assert.ok(calls.every(({ options }) => options.method === 'POST' && options.headers['X-CSRF-Token'] === 'a'.repeat(43)))

  response = () => Response.json({ code: 'SIGNED_DOCUMENT_ALREADY_USED' }, { status: 409 })
  await assert.rejects(certifyExamRequest(requestId, form([['confirmed', 'true'], ['signed', pdf]]), signal),
    { status: 409, code: 'SIGNED_DOCUMENT_ALREADY_USED' })
})

test('opens certification and similarity files only through the routes of the role', async (t) => {
  assert.equal(examPdfUrl('advisor', requestId, 'certification'), `/api/v1/advisor/exam-requests/${requestId}/certification`)
  assert.throws(() => examPdfUrl('advisor', requestId, 'evidence'), TypeError)
  t.mock.method(globalThis, 'fetch', async (path) => {
    assert.equal(path, `/api/v1/course-manager/exam-requests/${requestId}/similarity-checks/2`)
    return new Response('%PDF-1.7\nreport\n%%EOF\n', { headers: { 'Content-Type': 'application/pdf' } })
  })
  const item = { requestId, projectId, versionNumber: 3 }
  assert.equal((await downloadSimilarityPdf(item, 2)).filename, `exam-request-${projectId}-v3-similarity-2.pdf`)
  await assert.rejects(downloadSimilarityPdf(item, 0), TypeError)
})
