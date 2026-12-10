import assert from 'node:assert/strict'
import test from 'node:test'
import {
  advisorReportPdfUrl, approveAdvisorReport, listAdvisorReports, returnAdvisorReport,
} from '../src/api/advisorReportApi.ts'

const projectId = '00000000-0000-4000-8000-000000000021'
const target = { projectId, versionNumber: 2 }
const path = `/api/v1/advisor/reports/${projectId}/report-rounds/1/versions/2`
const csrfToken = 'a'.repeat(43)
const file = new File(['%PDF-1.7\nfixture'], 'signed.pdf', { type: 'application/pdf' })

test('validates the queue and builds the exact download URL for the selected version', async (t) => {
  const report = { ...target, roundNumber: 1, groupLabel: 'กลุ่มทดสอบ', submittedAt: '2026-11-10T03:22:00Z' }
  let reports = [report]
  const signal = new AbortController().signal
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/v1/advisor/reports')
    assert.equal(options.credentials, 'same-origin')
    assert.equal(options.cache, 'no-store')
    assert.equal(options.signal, signal)
    return Response.json({ reports, nextCursor: null })
  })
  assert.deepEqual(await listAdvisorReports(null, signal), { reports: [report], nextCursor: null })
  assert.equal(advisorReportPdfUrl(report), `${path}/pdf`)
  reports = [{ ...reports[0], roundNumber: 2 }]
  await assert.rejects(listAdvisorReports(null, signal), TypeError)
})

test('filters the advisor queue by round and keeps the returned round in the PDF link', async (t) => {
  const report = { ...target, roundNumber: 3, groupLabel: 'กลุ่มทดสอบ', submittedAt: '2026-11-10T03:22:00Z' }
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url, '/api/v1/advisor/reports?round=3')
    return Response.json({ reports: [report], nextCursor: null })
  })
  const page = await listAdvisorReports(null, undefined, 3)
  assert.equal(advisorReportPdfUrl(page.reports[0]), path.replace('/report-rounds/1/', '/report-rounds/3/') + '/pdf')
})

test('sends trimmed feedback with session CSRF for the selected version', async (t) => {
  let posted = false
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === '/api/v1/auth/csrf') return Response.json({ csrfToken })
    posted = true
    assert.equal(url, `${path}/request-changes`)
    assert.equal(options.method, 'POST')
    assert.equal(options.headers['X-CSRF-Token'], csrfToken)
    assert.equal(options.headers['Content-Type'], 'application/json')
    assert.deepEqual(JSON.parse(options.body), { feedback: 'แก้ไขบทสรุป' })
    return new Response(null, { status: 204 })
  })
  await returnAdvisorReport(target, ' แก้ไขบทสรุป ')
  assert.equal(posted, true)
})

test('requires explicit PDF confirmation and preserves a stale-version conflict without retrying', async (t) => {
  let posted = 0
  const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === '/api/v1/auth/csrf') return Response.json({ csrfToken })
    posted += 1
    assert.equal(url, `${path}/signed-approval`)
    assert.equal(options.method, 'POST')
    assert.equal(options.headers['X-CSRF-Token'], csrfToken)
    assert.equal(options.headers['X-P32-Signed-Pdf-Confirmed'], 'true')
    assert.equal(options.headers['Content-Type'], 'application/pdf')
    assert.equal(options.body, file)
    return Response.json({ code: 'REPORT_NOT_PENDING' }, { status: 409 })
  })

  await assert.rejects(approveAdvisorReport(target, file, false), TypeError)
  assert.equal(fetch.mock.callCount(), 0)
  await assert.rejects(approveAdvisorReport(target, file, true), { status: 409, code: 'REPORT_NOT_PENDING' })
  assert.equal(posted, 1)
})
