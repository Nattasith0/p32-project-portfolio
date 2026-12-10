import assert from 'node:assert/strict'
import test from 'node:test'
import { listCourseManagerReports, recordCourseManagerReview, signedReportPdfUrl } from '../src/api/courseManagerReportApi.ts'

const projectId = '00000000-0000-4000-8000-000000000021'
const report = { projectId, versionNumber: 2 }
const path = `/api/v1/course-manager/reports/${projectId}/report-rounds/1/versions/2`
const csrfToken = 'a'.repeat(43)

test('reads the manager queue and links only the signed download for the exact version', async (t) => {
  const expected = {
    ...report, roundNumber: 1, groupLabel: 'กลุ่มทดสอบ',
    approvedAt: '2026-11-10T03:22:00Z', reviewedAt: null, reviewFeedback: null,
  }
  const item = expected
  let response = item
  const signal = new AbortController().signal
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/v1/course-manager/reports')
    assert.equal(options.credentials, 'same-origin')
    assert.equal(options.cache, 'no-store')
    assert.equal(options.signal, signal)
    return Response.json({ reports: [response], nextCursor: null })
  })
  const result = await listCourseManagerReports(null, signal)
  assert.deepEqual(result, { reports: [expected], nextCursor: null })
  assert.equal(signedReportPdfUrl(result.reports[0]), `${path}/pdf`)
  response = { ...item, reviewFeedback: 'มีหมายเหตุแต่ไม่มีเวลาตรวจ' }
  await assert.rejects(listCourseManagerReports(null, signal), TypeError)
})

test('posts a review with session CSRF and sends an empty object when there is no note', async (t) => {
  const bodies = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === '/api/v1/auth/csrf') return Response.json({ csrfToken })
    assert.equal(url, `${path}/review`)
    assert.equal(options.method, 'POST')
    assert.equal(options.headers['Content-Type'], 'application/json')
    assert.equal(options.headers['X-CSRF-Token'], csrfToken)
    bodies.push(JSON.parse(options.body))
    return new Response(null, { status: 204 })
  })
  await recordCourseManagerReview(report, '  ')
  await recordCourseManagerReview(report, ' ตรวจแล้ว ')
  assert.deepEqual(bodies, [{}, { feedback: 'ตรวจแล้ว' }])
})

test('rejects invalid notes before requesting CSRF and leaves conflict handling to the interface', async (t) => {
  let requests = 0
  t.mock.method(globalThis, 'fetch', async (url) => {
    requests += 1
    if (url === '/api/v1/auth/csrf') return Response.json({ csrfToken })
    return Response.json({ code: 'REPORT_ALREADY_REVIEWED' }, { status: 409 })
  })
  await assert.rejects(recordCourseManagerReview(report, 'x'.repeat(2001)), TypeError)
  assert.equal(requests, 0)
  await assert.rejects(recordCourseManagerReview(report, ''), { status: 409, code: 'REPORT_ALREADY_REVIEWED' })
  assert.equal(requests, 2)
})
