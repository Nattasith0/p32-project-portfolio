import assert from 'node:assert/strict'
import test from 'node:test'
import {
  appointmentUrl, downloadAppointmentPdf, ExamScheduleError, listAppointmentHistory, scheduleErrorMessage,
} from '../src/api/examScheduleApi.ts'

const requestId = '00000000-0000-4000-8000-000000000051'
const path = `/api/v1/student/exam-schedules/${requestId}/appointment`
const item = (revision) => ({ revision, recordedAt: '2026-12-02T10:15:30.123456+07:00', pdfBytes: 1000 + revision })
const history = (revisions, currentRevision = revisions[0] ?? null, nextBefore = null) =>
  ({ currentRevision, revisions: revisions.map(item), nextBefore })
const pdf = '%PDF-1.7\nappointment fixture\n%%EOF\n'
const range = (from, to) => Array.from({ length: from - to + 1 }, (_, index) => from - index)

test('reads appointment history pages and keeps the current revision separate from superseded ones', async (t) => {
  const signal = new AbortController().signal
  let expected = path
  let body = history([3, 2, 1])
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, expected)
    assert.equal(options.credentials, 'same-origin')
    assert.equal(options.cache, 'no-store')
    assert.equal(options.redirect, 'error')
    assert.equal(options.signal, signal)
    return Response.json(body)
  })

  assert.deepEqual(await listAppointmentHistory(requestId.toUpperCase(), null, signal), history([3, 2, 1]))
  body = history([])
  assert.deepEqual(await listAppointmentHistory(requestId, null, signal), history([]))
  body = history(range(23, 4), 23, 4)
  assert.deepEqual(await listAppointmentHistory(requestId, null, signal), body)
  expected = path + '?before=4'
  body = history([3, 2, 1], 23)
  assert.deepEqual(await listAppointmentHistory(requestId, 4, signal), body)
})

test('rejects appointment history that does not match the contract', async (t) => {
  let body
  t.mock.method(globalThis, 'fetch', async () => Response.json(body))
  const signal = new AbortController().signal
  const first = [
    null, [], { revisions: [], nextBefore: null }, history([3], null), history([], 3), history([2, 1], 3),
    history([3, 3]), history([1, 2], 2), history([4, 3], 3), history([3, 2], 3, 2), history(range(23, 4), 23, 5),
    history(range(21, 1), 21),
    { ...history([1]), revisions: [{ ...item(1), recordedAt: 'not a date' }] },
    { ...history([1]), revisions: [{ ...item(1), pdfBytes: null }] },
    { ...history([1]), revisions: [{ ...item(1), pdfBytes: 5 * 1024 * 1024 + 1 }] },
    { ...history([1]), revisions: [{ ...item(1), revision: 1.5 }] },
  ]
  for (const invalid of first) {
    body = invalid
    await assert.rejects(listAppointmentHistory(requestId, null, signal), TypeError, JSON.stringify(invalid)?.slice(0, 80))
  }
  // หน้าถัดไปต้องมีเฉพาะฉบับก่อน cursor
  body = history([4, 3], 23)
  await assert.rejects(listAppointmentHistory(requestId, 4, signal), TypeError)
})

test('validates appointment targets before any request', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => assert.fail('Unexpected request'))
  const signal = new AbortController().signal
  for (const revision of [0, -1, 1.5, 2147483648, Number.NaN]) {
    assert.throws(() => appointmentUrl('student', requestId, revision), TypeError)
    await assert.rejects(downloadAppointmentPdf(requestId, revision, signal), TypeError)
    await assert.rejects(listAppointmentHistory(requestId, revision, signal), TypeError)
  }
  await assert.rejects(listAppointmentHistory('not-a-request', null, signal), TypeError)
  await assert.rejects(downloadAppointmentPdf('../secret', 1, signal), TypeError)
})

test('downloads one appointment revision with a filename that names only the request and revision', async (t) => {
  const signal = new AbortController().signal
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, path + '/2')
    assert.equal(options.signal, signal)
    return new Response(pdf, { headers: { 'Content-Type': 'application/pdf' } })
  })
  const file = await downloadAppointmentPdf(requestId.toUpperCase(), 2, signal)
  assert.equal(file.filename, `exam-appointment-${requestId}-v2.pdf`)
  assert.equal(await file.blob.text(), pdf)
})

test('keeps the HTTP status of denied appointment requests and rejects non-PDF bodies', async (t) => {
  let respond
  t.mock.method(globalThis, 'fetch', async () => respond())
  const signal = new AbortController().signal
  for (const [status, message] of [[401, /เซสชันหมดอายุ/], [403, /ไม่พบกำหนดสอบ/], [404, /ไม่พบกำหนดสอบ/], [500, /เชื่อมต่อไม่สำเร็จ/]]) {
    respond = () => Response.json({ code: 'X' }, { status })
    for (const call of [() => listAppointmentHistory(requestId, null, signal), () => downloadAppointmentPdf(requestId, 1, signal)]) {
      await assert.rejects(call(), (error) => {
        assert.ok(error instanceof ExamScheduleError)
        assert.equal(error.status, status)
        assert.match(scheduleErrorMessage(error), message)
        return true
      })
    }
  }
  for (const make of [
    () => new Response('<html></html>', { headers: { 'Content-Type': 'text/html' } }),
    () => new Response('not a pdf at all', { headers: { 'Content-Type': 'application/pdf' } }),
  ]) {
    respond = make
    await assert.rejects(downloadAppointmentPdf(requestId, 1, signal), TypeError)
  }
})

test('stops an appointment download that was cancelled while reading the file', async (t) => {
  const controller = new AbortController()
  t.mock.method(globalThis, 'fetch', async () => {
    controller.abort()
    return new Response(pdf, { headers: { 'Content-Type': 'application/pdf' } })
  })
  await assert.rejects(downloadAppointmentPdf(requestId, 1, controller.signal), { name: 'AbortError' })
})
