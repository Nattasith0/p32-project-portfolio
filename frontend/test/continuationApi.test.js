import assert from 'node:assert/strict'
import test from 'node:test'
import {
  assessmentFileUrl, continuationPdfUrl, downloadAssessmentFile, downloadContinuationPdf, isProgressPercent, listContinuation,
  recordAssessment, recordContinuationException,
} from '../src/api/continuationApi.ts'

const projectId = '00000000-0000-4000-8000-000000000022'
const requestId = '00000000-0000-4000-8000-000000000031'
const legacy = {
  requestId, projectId, groupLabel: 'B', courseCode: 'PROJECT', termCode: '1', academicYear: 2569,
  versionNumber: 2, title: 'ขอทำโครงงานต่อ', submittedAt: '2026-12-02T03:00:00Z',
  status: 'changes_requested', note: 'แนบหลักฐานเพิ่ม', recordedAt: '2026-12-02T04:00:00Z',
}
const metadata = { submittedByName: 'นักศึกษาสมมติ', formPdfBytes: 2048, hasEvidencePdf: true, evidencePdfBytes: 1536 }
const page = (requests) => Response.json({ requests, nextCursor: null })

test('reads submitter and file metadata and keeps legacy continuation pages readable', async (t) => {
  let requests = [{ ...legacy, ...metadata }]
  const signal = new AbortController().signal
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.equal(path, '/api/v1/student/continuation/projects/' + projectId)
    assert.equal(options.credentials, 'same-origin')
    assert.equal(options.signal, signal)
    return page(requests)
  })

  const [current] = (await listContinuation('student', projectId, null, signal)).requests
  assert.equal(current.submittedByName, metadata.submittedByName)
  assert.deepEqual(current.files, { formPdfBytes: 2048, hasEvidencePdf: true, evidencePdfBytes: 1536 })

  requests = [{ ...legacy, status: 'submitted', note: null, recordedAt: null, ...metadata, hasEvidencePdf: false, evidencePdfBytes: null }]
  assert.deepEqual((await listContinuation('student', projectId, null, signal)).requests[0].files,
    { formPdfBytes: 2048, hasEvidencePdf: false, evidencePdfBytes: null })

  // API ก่อน migration ไม่ส่ง metadata ให้แยกเป็น "ยังไม่ทราบ" ไม่ใช่ "ไม่มีไฟล์"
  requests = [legacy]
  const [old] = (await listContinuation('student', projectId, null, signal)).requests
  assert.equal(old.files, null)
  assert.equal(old.submittedByName, null)
  assert.equal(old.note, legacy.note)
})

test('rejects partial or contradictory continuation file metadata', async (t) => {
  let item
  t.mock.method(globalThis, 'fetch', async () => page([item]))
  for (item of [
    { ...legacy, formPdfBytes: 2048 },
    { ...legacy, ...metadata, submittedByName: ' ' },
    { ...legacy, ...metadata, formPdfBytes: 8 },
    { ...legacy, ...metadata, formPdfBytes: 5242881 },
    { ...legacy, ...metadata, hasEvidencePdf: 'true' },
    { ...legacy, ...metadata, hasEvidencePdf: false, evidencePdfBytes: null },
    { ...legacy, ...metadata, evidencePdfBytes: null },
    { ...legacy, status: 'submitted', note: null, recordedAt: null, ...metadata },
  ]) await assert.rejects(listContinuation('student', projectId, null, new AbortController().signal), TypeError)
})

test('builds scoped continuation file URLs and rejects invalid targets before fetching', async (t) => {
  t.mock.method(globalThis, 'fetch', () => assert.fail('Invalid targets must not be fetched'))
  assert.equal(continuationPdfUrl('student', requestId.toUpperCase(), 'form'),
    '/api/v1/student/continuation/' + requestId + '/form')
  assert.equal(continuationPdfUrl('course-manager', requestId, 'evidence'),
    '/api/v1/course-manager/continuation/' + requestId + '/evidence')
  const item = { requestId, projectId, versionNumber: 2 }
  for (const args of [
    ['student', { ...item, requestId: 'invalid' }, 'form'],
    ['student', { ...item, projectId: 'invalid' }, 'form'],
    ['student', { ...item, versionNumber: 0 }, 'evidence'],
    ['student', item, 'internal'],
  ]) await assert.rejects(downloadContinuationPdf(...args), TypeError)
})

test('downloads continuation PDFs with session cookies and names each version and kind', async (t) => {
  const bytes = '%PDF-1.7\ncontinuation fixture\n%%EOF\n'
  const signal = new AbortController().signal
  let kind = 'form'
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.equal(path, continuationPdfUrl('student', requestId, kind))
    assert.equal(options.credentials, 'same-origin')
    assert.equal(options.cache, 'no-store')
    assert.equal(options.redirect, 'error')
    assert.equal(options.signal, signal)
    assert.deepEqual(options.headers, { Accept: 'application/pdf' })
    return new Response(bytes, { headers: { 'Content-Type': 'application/pdf' } })
  })
  for (kind of ['form', 'evidence']) {
    const file = await downloadContinuationPdf('student', { requestId, projectId: projectId.toUpperCase(), versionNumber: 2 }, kind, signal)
    assert.equal(await file.blob.text(), bytes)
    assert.equal(file.filename, `continuation-${projectId}-v2-${kind}.pdf`)
  }
})

test('keeps HTTP status on download errors and rejects non-PDF or oversized responses', async (t) => {
  let response
  t.mock.method(globalThis, 'fetch', async () => response)
  const item = { requestId, projectId, versionNumber: 1 }
  for (const status of [401, 403, 404]) {
    response = Response.json({ code: 'CONTINUATION_NOT_FOUND' }, { status })
    await assert.rejects(downloadContinuationPdf('student', item, 'evidence'), { status })
  }
  for (response of [
    Response.json({ unexpected: true }),
    new Response('not a PDF file', { headers: { 'Content-Type': 'application/pdf' } }),
    new Response(new Uint8Array(5242881), { headers: { 'Content-Type': 'application/pdf' } }),
  ]) await assert.rejects(downloadContinuationPdf('student', item, 'form'), TypeError)
  const controller = new AbortController()
  controller.abort()
  response = new Response('%PDF-1.7\nfixture', { headers: { 'Content-Type': 'application/pdf' } })
  await assert.rejects(downloadContinuationPdf('student', item, 'form', controller.signal), { name: 'AbortError' })
})

const assessedAt = '2026-12-05T03:00:00Z'
const below = {
  sequence: 2, progressPercent: 79.99, chapter1Complete: true, chapter2Complete: true, chapter3Complete: true,
  meetsNormalCriteria: false, criteriaRevision: 'p32-continuation-80-ch1-3', assessedByName: 'ที่ปรึกษาสมมติ', assessedAt,
  evidenceBytes: 1024,
  exception: { outcome: 'granted', reason: 'งานใกล้เสร็จตามหลักฐาน', decidedByName: 'ที่ปรึกษาสมมติ', decidedAt: assessedAt, evidenceBytes: 2048 },
}
const first = { ...below, sequence: 1, progressPercent: 80, meetsNormalCriteria: true, exception: null }
const advisorItem = {
  ...legacy, status: 'submitted', note: null, recordedAt: null,
  submittedByName: 'นักศึกษาสมมติ', formPdfBytes: 2048, isLatest: true, assessments: [below, first],
}

test('PLAN-14 reads assessments for advisors and managers and keeps students without them', async (t) => {
  let requests = [advisorItem]
  let url
  t.mock.method(globalThis, 'fetch', async (path) => { url = path; return page(requests) })
  const signal = new AbortController().signal

  const [advised] = (await listContinuation('advisor', null, null, signal)).requests
  assert.equal(url, '/api/v1/advisor/continuation')
  assert.equal(advised.isLatest, true)
  assert.deepEqual(advised.files, { formPdfBytes: 2048, hasEvidencePdf: false, evidencePdfBytes: null })
  assert.deepEqual(advised.assessments, [below, first])

  requests = [{ ...legacy, ...metadata, assessments: [first] }]
  assert.deepEqual((await listContinuation('course-manager', null, null, signal)).requests[0].assessments, [first])
  requests = [{ ...legacy, ...metadata }]
  assert.equal((await listContinuation('course-manager', null, null, signal)).requests[0].assessments, null)

  requests = [{ ...legacy, ...metadata, assessments: [first] }]
  assert.equal((await listContinuation('student', null, null, signal)).requests[0].assessments, null)
})

test('PLAN-14 rejects malformed assessments', async (t) => {
  let item
  t.mock.method(globalThis, 'fetch', async () => page([item]))
  for (item of [
    { ...advisorItem, assessments: undefined },
    { ...advisorItem, isLatest: 'yes' },
    { ...advisorItem, assessments: [first, below] },
    { ...advisorItem, assessments: [{ ...first, progressPercent: 100.5 }] },
    { ...advisorItem, assessments: [{ ...first, chapter2Complete: 'true' }] },
    { ...advisorItem, assessments: [{ ...first, evidenceBytes: 8 }] },
    { ...advisorItem, assessments: [{ ...first, exception: below.exception }] },
    { ...advisorItem, assessments: [{ ...below, exception: { ...below.exception, reason: ' ' } }] },
  ]) await assert.rejects(listContinuation('advisor', null, null, new AbortController().signal), TypeError)
})

test('PLAN-14 builds assessment file URLs, saves multipart assessments and keeps server codes', async (t) => {
  assert.equal(continuationPdfUrl('advisor', requestId, 'form'), `/api/v1/advisor/continuation/${requestId}/form`)
  assert.throws(() => continuationPdfUrl('advisor', requestId, 'evidence'), TypeError)
  assert.equal(assessmentFileUrl('course-manager', requestId, 2, 'exception'),
    `/api/v1/course-manager/continuation/${requestId}/assessments/2/exception`)
  for (const [area, sequence, kind] of [['student', 1, 'assessment'], ['advisor', 0, 'assessment'], ['advisor', 1, 'form']]) {
    assert.throws(() => assessmentFileUrl(area, requestId, sequence, kind), TypeError)
  }

  const sent = []
  let reply = () => new Response(null, { status: 204 })
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    if (path === '/api/v1/auth/csrf') return Response.json({ csrfToken: 'c'.repeat(43) })
    if (options.method === 'POST') { sent.push({ path, body: options.body }); return reply() }
    return new Response('%PDF-1.7\nfixture', { headers: { 'Content-Type': 'application/pdf' } })
  })
  const signal = new AbortController().signal
  const file = new File(['%PDF-1.7\nfixture'], 'evidence.pdf', { type: 'application/pdf' })
  await recordAssessment(requestId, 2, { progressPercent: '79.99', chapters: [true, false, true] }, file, signal)
  assert.equal(sent[0].path, `/api/v1/advisor/continuation/${requestId}/assessments`)
  assert.deepEqual(['previous', 'progressPercent', 'chapter1Complete', 'chapter2Complete', 'chapter3Complete'].map((key) => sent[0].body.get(key)),
    ['2', '79.99', 'true', 'false', 'true'])
  await recordContinuationException(requestId, 2, 'declined', 'ยังไม่ใกล้เสร็จ', file, signal)
  assert.equal(sent[1].path, `/api/v1/advisor/continuation/${requestId}/assessments/2/exception`)
  assert.deepEqual([sent[1].body.get('outcome'), sent[1].body.get('reason')], ['declined', 'ยังไม่ใกล้เสร็จ'])
  reply = () => Response.json({ code: 'CONTINUATION_EXCEPTION_NOT_APPLICABLE' }, { status: 409 })
  await assert.rejects(recordContinuationException(requestId, 1, 'granted', 'x', file, signal), { status: 409, code: 'CONTINUATION_EXCEPTION_NOT_APPLICABLE' })

  const downloaded = await downloadAssessmentFile('advisor', { ...advisorItem }, 2, 'assessment', signal)
  assert.equal(downloaded.filename, `continuation-${projectId}-v2-assessment-2.pdf`)
})

test('PLAN-14 checks progress input before sending', () => {
  for (const value of ['0', '79.99', '80', '100']) assert.equal(isProgressPercent(value), true, value)
  for (const value of ['', '-1', '100.01', '80.123', '1e2', ' 80']) assert.equal(isProgressPercent(value), false, value)
})
