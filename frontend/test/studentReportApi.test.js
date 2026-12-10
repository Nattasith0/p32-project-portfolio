import assert from 'node:assert/strict'
import test from 'node:test'
import {
  downloadStudentReportPdf, getLatestStudentReport, listStudentReportHistory, listStudentReportProjects,
  studentReportPdfUrl, submitStudentReport,
} from '../src/api/studentReportApi.ts'

const projectId = '00000000-0000-4000-8000-000000000021'
const project = { projectId, groupLabel: 'A', courseCode: 'PROJECT', academicYear: 2569, termCode: '1' }
const csrfToken = 'a'.repeat(43)
const pdf = new File(['%PDF-1.7\nfixture'], 'report.pdf', { type: 'application/pdf' })

test('reads a same-origin page of assigned projects and rejects malformed or repeated entries', async (t) => {
  let response = { projects: [project], nextCursor: null }
  const signal = new AbortController().signal
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.equal(path, '/api/v1/projects')
    assert.equal(options.credentials, 'same-origin')
    assert.equal(options.cache, 'no-store')
    assert.equal(options.signal, signal)
    return Response.json(response)
  })

  assert.deepEqual(await listStudentReportProjects(null, signal), response)
  response = { projects: [project, project], nextCursor: null }
  await assert.rejects(listStudentReportProjects(null, signal), TypeError)
})

test('only treats the scoped report-not-found response as an empty report', async (t) => {
  let code = 'REPORT_NOT_FOUND'
  t.mock.method(globalThis, 'fetch', async (path) => {
    assert.equal(path, `/api/v1/projects/${projectId}/report-rounds/1/versions/latest`)
    return Response.json({ code }, { status: 404 })
  })
  assert.equal(await getLatestStudentReport(projectId), null)
  code = 'NOT_FOUND'
  await assert.rejects(getLatestStudentReport(projectId), { status: 404, code: 'NOT_FOUND' })
})

test('reads only the selected round history, including its scheduled due date', async (t) => {
  const version = { versionNumber: 1, submittedAt: '2026-11-10T03:22:00Z',
    status: 'changes_requested', advisorFeedback: 'แก้ไข', progress: null }
  let roundNumber = 2
  t.mock.method(globalThis, 'fetch', async (path) => {
    assert.equal(path, '/api/v1/projects/' + projectId + '/report-rounds/2/versions/history?before=2')
    return Response.json({ projectId, roundNumber, dueOn: '2026-11-18', versions: [version], nextCursor: null })
  })
  const history = await listStudentReportHistory(projectId, 2, 2)
  assert.equal(history.dueOn, '2026-11-18')
  assert.equal(history.versions[0].advisorFeedback, 'แก้ไข')
  roundNumber = 3
  await assert.rejects(listStudentReportHistory(projectId, 2, 2), TypeError)
})

test('uses session CSRF and sends the file bytes to the exact revision URL', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    calls.push(path)
    if (path === '/api/v1/auth/csrf') return Response.json({ csrfToken })
    assert.equal(options.method, 'POST')
    assert.equal(options.headers['X-CSRF-Token'], csrfToken)
    assert.equal(options.headers['Content-Type'], 'application/pdf')
    assert.equal(options.body, pdf)
    return Response.json({ projectId, roundNumber: 1, versionNumber: 2, status: 'awaiting_advisor' }, { status: 201 })
  })

  assert.equal(await submitStudentReport(projectId, 1, pdf), 2)
  assert.deepEqual(calls, [
    '/api/v1/auth/csrf',
    `/api/v1/projects/${projectId}/report-rounds/1/versions/1/revisions`,
  ])
})

test('sends the PDF and both progress fields in one browser-encoded form', async (t) => {
  const progress = { progressSummary: 'พัฒนา API แล้ว', nextSteps: 'ทดสอบการเชื่อมต่อ' }
  const calls = []
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    calls.push(path)
    if (path === '/api/v1/auth/csrf') return Response.json({ csrfToken })
    assert.equal(options.method, 'POST')
    assert.equal(options.headers['X-CSRF-Token'], csrfToken)
    assert.equal(options.headers['Content-Type'], undefined)
    assert.ok(options.body instanceof FormData)
    assert.equal(options.body.get('pdf'), pdf)
    assert.deepEqual(
      { progressSummary: options.body.get('progressSummary'), nextSteps: options.body.get('nextSteps') },
      progress,
    )
    return Response.json({ projectId, roundNumber: 1, versionNumber: 1, status: 'awaiting_advisor' }, { status: 201 })
  })

  await assert.rejects(submitStudentReport(projectId, null, pdf, undefined, { ...progress, nextSteps: ' ' }), TypeError)
  assert.equal(calls.length, 0)
  assert.equal(await submitStudentReport(projectId, null, pdf, undefined, progress), 1)
  assert.deepEqual(calls, ['/api/v1/auth/csrf', `/api/v1/projects/${projectId}/report-rounds/1/versions`])
})

test('rejects a non-PDF file before requesting CSRF or sending anything', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => assert.fail('unexpected fetch'))
  await assert.rejects(submitStudentReport(projectId, null, new File(['not a report'], 'report.txt')), TypeError)
  assert.equal(fetchMock.mock.callCount(), 0)
})


test('reads history file metadata and keeps legacy history and latest responses compatible', async (t) => {
  const version = { versionNumber: 2, submittedAt: '2026-12-02T03:00:00Z', status: 'advisor_approved', advisorFeedback: null }
  let files = { pdfBytes: 35, hasSignedPdf: true, signedPdfBytes: 51 }
  let latest = false
  t.mock.method(globalThis, 'fetch', async () => Response.json(latest
    ? { projectId, roundNumber: 2, ...version }
    : { projectId, roundNumber: 2, dueOn: null, versions: [{ ...version, ...files }], nextCursor: null }))
  const history = await listStudentReportHistory(projectId, 2, null)
  assert.deepEqual(history.versions[0].files, files)
  files = { pdfBytes: 35, hasSignedPdf: false, signedPdfBytes: null }
  assert.deepEqual((await listStudentReportHistory(projectId, 2, null)).versions[0].files, files)
  files = {}
  assert.equal((await listStudentReportHistory(projectId, 2, null)).versions[0].files, null)
  latest = true
  assert.deepEqual(await getLatestStudentReport(projectId, undefined, 2), version)
})

test('rejects partial or contradictory history file metadata', async (t) => {
  const version = { versionNumber: 1, submittedAt: '2026-12-02T03:00:00Z', status: 'awaiting_advisor', advisorFeedback: null }
  let files
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    projectId, roundNumber: 1, dueOn: null, versions: [{ ...version, ...files }], nextCursor: null,
  }))
  for (files of [
    { pdfBytes: 35 },
    { pdfBytes: '35', hasSignedPdf: false, signedPdfBytes: null },
    { pdfBytes: 8, hasSignedPdf: false, signedPdfBytes: null },
    { pdfBytes: 5242881, hasSignedPdf: false, signedPdfBytes: null },
    { pdfBytes: 35, hasSignedPdf: 'false', signedPdfBytes: null },
    { pdfBytes: 35, hasSignedPdf: false, signedPdfBytes: 51 },
    { pdfBytes: 35, hasSignedPdf: true, signedPdfBytes: null },
    { pdfBytes: 35, hasSignedPdf: true, signedPdfBytes: 9.5 },
  ]) await assert.rejects(listStudentReportHistory(projectId, 1, null), TypeError)
})

test('builds scoped report file URLs and rejects invalid targets before fetching', async (t) => {
  t.mock.method(globalThis, 'fetch', () => assert.fail('Invalid targets must not be fetched'))
  assert.equal(studentReportPdfUrl(projectId.toUpperCase(), 2, 3, 'original'),
    '/api/v1/projects/' + projectId + '/report-rounds/2/versions/3/pdf')
  assert.equal(studentReportPdfUrl(projectId, 3, 2, 'signed'),
    '/api/v1/projects/' + projectId + '/report-rounds/3/versions/2/signed-pdf')
  for (const args of [
    ['invalid', 1, 1, 'original'], [projectId, 4, 1, 'original'],
    [projectId, 1, 0, 'original'], [projectId, 1, 2147483648, 'signed'],
    [projectId, 1, 1, 'internal'],
  ]) await assert.rejects(downloadStudentReportPdf(...args), TypeError)
})

test('downloads scoped PDF bytes with session cookies and returns the version filename', async (t) => {
  const bytes = '%PDF-1.7\nfixture\n%%EOF\n'
  const signal = new AbortController().signal
  let kind = 'original'
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.equal(path, studentReportPdfUrl(projectId, 2, 3, kind))
    assert.equal(options.credentials, 'same-origin')
    assert.equal(options.cache, 'no-store')
    assert.equal(options.redirect, 'error')
    assert.equal(options.signal, signal)
    assert.deepEqual(options.headers, { Accept: 'application/pdf' })
    return new Response(bytes, { headers: { 'Content-Type': 'application/pdf' } })
  })
  for (kind of ['original', 'signed']) {
    const file = await downloadStudentReportPdf(projectId, 2, 3, kind, signal)
    assert.equal(await file.blob.text(), bytes)
    assert.equal(file.filename, 'report-' + projectId + '-round-2-v3-' + kind + '.pdf')
  }
})

test('preserves download errors and rejects non-PDF or oversized responses', async (t) => {
  let response
  t.mock.method(globalThis, 'fetch', async () => response)
  for (const [status, code] of [[401, 'AUTH_REQUIRED'], [403, 'FORBIDDEN'], [404, 'REPORT_NOT_FOUND']]) {
    response = Response.json({ code }, { status })
    await assert.rejects(downloadStudentReportPdf(projectId, 1, 1, 'signed'), { status, code })
  }
  for (response of [
    Response.json({ error: 'unexpected' }),
    new Response('not a PDF at all', { headers: { 'Content-Type': 'application/pdf' } }),
    new Response(new Uint8Array(5242881), { headers: { 'Content-Type': 'application/pdf' } }),
  ]) await assert.rejects(downloadStudentReportPdf(projectId, 1, 1, 'original'), TypeError)
  const controller = new AbortController()
  controller.abort()
  response = new Response('%PDF-1.7\nfixture', { headers: { 'Content-Type': 'application/pdf' } })
  await assert.rejects(downloadStudentReportPdf(projectId, 1, 1, 'original', controller.signal), { name: 'AbortError' })
})

test('reads an older history page with mixed file metadata and keeps the cursor contract', async (t) => {
  const base = { submittedAt: '2026-12-02T03:00:00Z', advisorFeedback: null }
  t.mock.method(globalThis, 'fetch', async (path) => {
    assert.equal(path, '/api/v1/projects/' + projectId + '/report-rounds/3/versions/history?before=3')
    return Response.json({
      projectId, roundNumber: 3, dueOn: '2020-01-10', nextCursor: null, versions: [
        { ...base, versionNumber: 2, status: 'advisor_approved', pdfBytes: 1536, hasSignedPdf: true, signedPdfBytes: 2048 },
        { ...base, versionNumber: 1, status: 'changes_requested' },
      ],
    })
  })
  const page = await listStudentReportHistory(projectId, 3, 3)
  assert.deepEqual(page.versions.map(({ versionNumber, files }) => [versionNumber, files]), [
    [2, { pdfBytes: 1536, hasSignedPdf: true, signedPdfBytes: 2048 }],
    [1, null],
  ])
  assert.equal(page.dueOn, '2020-01-10')
  assert.equal(page.nextCursor, null)
})

test('reads the stored submitter and advisor review of each history version without filling gaps', async (t) => {
  const files = { pdfBytes: 100, hasSignedPdf: false, signedPdfBytes: null }
  const entry = (versionNumber, status, extra) => ({
    versionNumber, submittedAt: '2026-10-01T01:00:00Z', status, advisorFeedback: null, ...files, ...extra,
  })
  const review = { reviewedByName: 'ที่ปรึกษาสมมติ', reviewedAt: '2026-10-02T03:00:00.123456+07:00' }
  let versions = [
    entry(4, 'awaiting_advisor', { submittedByName: 'ผู้ส่งสี่', advisorReview: null }),
    entry(3, 'changes_requested', { submittedByName: 'ผู้ส่งสาม', advisorReview: review }),
    entry(2, 'advisor_approved', { submittedByName: null, advisorReview: { reviewedByName: null, reviewedAt: null } }),
    entry(1, 'changes_requested', {}),
  ]
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    projectId, roundNumber: 1, dueOn: null, versions, nextCursor: null,
  }))

  const result = (await listStudentReportHistory(projectId, 1, null)).versions
  assert.deepEqual(result.map(({ submittedByName }) => submittedByName), ['ผู้ส่งสี่', 'ผู้ส่งสาม', null, null])
  assert.equal(result[0].advisorReview, null)
  assert.deepEqual(result[1].advisorReview, review)
  assert.deepEqual(result[2].advisorReview, { reviewedByName: null, reviewedAt: null })
  assert.equal(result[3].advisorReview, undefined)

  for (const invalid of [
    entry(1, 'awaiting_advisor', { advisorReview: review }),
    entry(1, 'advisor_approved', { advisorReview: null }),
    entry(1, 'advisor_approved', { advisorReview: { reviewedByName: 5, reviewedAt: null } }),
    entry(1, 'advisor_approved', { advisorReview: { reviewedByName: null, reviewedAt: 'not a date' } }),
    entry(1, 'advisor_approved', { advisorReview: 'advisor' }),
    entry(1, 'awaiting_advisor', { submittedByName: 5 }),
  ]) {
    versions = [invalid]
    await assert.rejects(listStudentReportHistory(projectId, 1, null), TypeError, JSON.stringify(invalid))
  }
})
