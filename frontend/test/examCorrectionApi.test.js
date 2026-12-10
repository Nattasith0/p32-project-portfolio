import assert from 'node:assert/strict'
import test from 'node:test'
import {
  announcementPdfUrl, correctionErrorMessage, correctionPdfUrl, downloadAnnouncementPdf, downloadCorrectionPdf, getCorrections, saveExamAnnouncement,
} from '../src/api/examCorrectionApi.ts'

const requestId = '00000000-0000-4000-8000-000000000061'
const reviewedAt = '2026-12-02T05:00:00Z'
const items = [{ itemNumber: 1, instruction: 'ปรับบทที่ 2' }, { itemNumber: 2, instruction: 'เพิ่มแหล่งอ้างอิง' }]
const pending = { version: 3, note: 'ฉบับ 3', submittedAt: '2026-12-02T04:00:00Z', status: 'pending', reviewedAt: null, reviewer: null, checks: [] }
const accepted = {
  version: 2, note: 'ฉบับ 2', submittedAt: '2026-12-02T03:00:00Z', status: 'accepted', reviewedAt, reviewer: 'ที่ปรึกษาสมมติ',
  checks: [{ itemNumber: 1, outcome: 'accepted', note: null }, { itemNumber: 2, outcome: 'accepted', note: null }],
}
const returned = {
  version: 1, note: 'ฉบับ 1', submittedAt: '2026-12-02T02:00:00Z', status: 'changes_required', reviewedAt, reviewer: 'ที่ปรึกษาสมมติ',
  checks: [{ itemNumber: 1, outcome: 'accepted', note: null }, { itemNumber: 2, outcome: 'changes_required', note: 'เพิ่มอ้างอิง' }],
}
const withFile = (version, pdfBytes = 2048) => ({ ...version, submittedByName: 'นักศึกษาสมมติ', pdfBytes })
const page = (versions, nextBefore = null) => Response.json({ canSetItems: false, items, versions, nextBefore })

test('reads correction versions with file metadata and keeps legacy responses readable', async (t) => {
  let versions = [withFile(pending), withFile(accepted, 4096), withFile(returned, 1536)]
  const signal = new AbortController().signal
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.equal(path, '/api/v1/student/exam-corrections/' + requestId)
    assert.equal(options.credentials, 'same-origin')
    assert.equal(options.signal, signal)
    return page(versions)
  })
  const current = await getCorrections('student', requestId.toUpperCase(), null, signal)
  assert.deepEqual(current.versions.map(({ version, status, pdfBytes }) => [version, status, pdfBytes]),
    [[3, 'pending', 2048], [2, 'accepted', 4096], [1, 'changes_required', 1536]])
  assert.equal(current.versions[0].submittedByName, 'นักศึกษาสมมติ')
  assert.deepEqual(current.versions[2].checks[1], returned.checks[1])

  // API ก่อน migration ไม่ส่ง metadata ให้แยกเป็น "ยังไม่ทราบ"
  versions = [pending, returned]
  const legacy = await getCorrections('student', requestId, null, signal)
  assert.deepEqual(legacy.versions.map(({ submittedByName, pdfBytes }) => [submittedByName, pdfBytes]), [[null, null], [null, null]])
})

test('rejects malformed correction pages, reviews and file metadata', async (t) => {
  let response
  t.mock.method(globalThis, 'fetch', async () => response)
  for (response of [
    page([{ ...withFile(pending), pdfBytes: 8 }]),
    page([{ ...withFile(pending), submittedByName: ' ' }]),
    page([{ ...pending, pdfBytes: 2048 }]),
    page([{ ...pending, checks: returned.checks }]),
    page([{ ...accepted, checks: returned.checks }]),
    page([{ ...returned, reviewer: null }]),
    page([{ ...returned, checks: [{ itemNumber: 2, outcome: 'changes_required', note: null }] }]),
    page([returned, accepted]),
    page([accepted], 1),
    Response.json({ items, versions: [] }),
  ]) await assert.rejects(getCorrections('student', requestId, null, new AbortController().signal), TypeError)
  response = page([returned])
  await assert.rejects(getCorrections('student', requestId, 0, new AbortController().signal), TypeError)
})

test('follows the older-page cursor and builds scoped correction file URLs', async (t) => {
  const tenVersions = Array.from({ length: 10 }, (_, index) => withFile({ ...returned, version: 12 - index }))
  let response = page(tenVersions, 3)
  t.mock.method(globalThis, 'fetch', async (path) => {
    assert.match(path, /\/api\/v1\/advisor\/exam-corrections\/[\da-f-]+(\?before=\d+)?$/)
    return response
  })
  const first = await getCorrections('advisor', requestId, null, new AbortController().signal)
  assert.equal(first.nextBefore, 3)
  response = page([withFile({ ...returned, version: 2 }), withFile(returned)])
  const older = await getCorrections('advisor', requestId, 3, new AbortController().signal)
  assert.deepEqual(older.versions.map(({ version }) => version), [2, 1])

  assert.equal(correctionPdfUrl('examiner', requestId.toUpperCase(), 2), `/api/v1/examiner/exam-corrections/${requestId}/versions/2/pdf`)
  for (const [area, id, version] of [['student', 'invalid', 1], ['student', requestId, 0], ['student', requestId, 1.5]]) {
    await assert.rejects(downloadCorrectionPdf(area, id, version), TypeError)
  }
})

test('downloads correction PDFs with session cookies and names each request and version', async (t) => {
  const bytes = '%PDF-1.7\ncorrection fixture\n%%EOF\n'
  const signal = new AbortController().signal
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.equal(path, correctionPdfUrl('student', requestId, 3))
    assert.equal(options.credentials, 'same-origin')
    assert.equal(options.cache, 'no-store')
    assert.equal(options.redirect, 'error')
    assert.equal(options.signal, signal)
    assert.deepEqual(options.headers, { Accept: 'application/pdf' })
    return new Response(bytes, { headers: { 'Content-Type': 'application/pdf' } })
  })
  const file = await downloadCorrectionPdf('student', requestId.toUpperCase(), 3, signal)
  assert.equal(await file.blob.text(), bytes)
  assert.equal(file.filename, `exam-correction-${requestId}-v3.pdf`)
})

test('keeps HTTP status on correction download errors and rejects non-PDF or oversized responses', async (t) => {
  let response
  t.mock.method(globalThis, 'fetch', async () => response)
  for (const status of [401, 403, 404]) {
    response = Response.json({ code: 'EXAM_CORRECTION_NOT_FOUND' }, { status })
    await assert.rejects(downloadCorrectionPdf('student', requestId, 1), { status })
  }
  for (response of [
    Response.json({ unexpected: true }),
    new Response('not a PDF file', { headers: { 'Content-Type': 'application/pdf' } }),
    new Response(new Uint8Array(5242881), { headers: { 'Content-Type': 'application/pdf' } }),
  ]) await assert.rejects(downloadCorrectionPdf('student', requestId, 1), TypeError)
  const controller = new AbortController()
  controller.abort()
  response = new Response('%PDF-1.7\nfixture', { headers: { 'Content-Type': 'application/pdf' } })
  await assert.rejects(downloadCorrectionPdf('student', requestId, 1, controller.signal), { name: 'AbortError' })
})

const announcement = { sequence: 2, announcedOn: '2027-03-01', recordedByName: 'ผู้ดูแลสมมติ', recordedAt: reviewedAt }
const history = [
  { ...announcement, note: 'แก้ตามประกาศ', evidenceBytes: 2048 },
  { ...announcement, sequence: 1, announcedOn: '2027-02-28', note: 'บันทึกแรก', evidenceBytes: 1024 },
]
const openWindow = { daysAllowed: 14, announcement, dueOn: '2027-03-15', status: 'open', completedOn: null }
const noReference = { daysAllowed: 14, announcement: null, dueOn: null, status: 'missing_reference', completedOn: null }
const windowPage = (window) => Response.json({ canSetItems: false, items, versions: [], nextBefore: null, window })

test('PLAN-14 reads the 14-day correction window and never invents a due date', async (t) => {
  let window
  t.mock.method(globalThis, 'fetch', async () => windowPage(window))
  const read = async (area = 'student') => (await getCorrections(area, requestId, null, new AbortController().signal)).window
  assert.equal(await read(), null)
  window = noReference
  assert.deepEqual(await read(), { ...noReference, history: null })
  window = { ...openWindow, announcement: { ...announcement, note: 'แก้ตามประกาศ' }, history }
  assert.deepEqual((await read('course-manager')).history, history)
  window = { ...openWindow, status: 'completed_late', completedOn: '2027-03-16' }
  assert.equal((await read()).status, 'completed_late')
  window = { ...noReference, completedOn: '2027-03-16' }
  assert.equal((await read()).dueOn, null)

  for (window of [
    { ...noReference, dueOn: '2027-03-15' },
    { ...openWindow, dueOn: null },
    { ...openWindow, announcement: null },
    { ...openWindow, status: 'completed_on_time' },
    { ...openWindow, completedOn: '2027-03-10' },
    { ...openWindow, status: 'late' },
    { ...openWindow, dueOn: '15/03/2570' },
    { ...openWindow, history: [history[1], history[0]] },
    { ...openWindow, history: [{ ...history[0], evidenceBytes: 8 }] },
  ]) await assert.rejects(read(), TypeError)
})

test('PLAN-14 records an announcement date with evidence and downloads that record', async (t) => {
  let posted
  let reply = () => new Response(null, { status: 204 })
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    if (path === '/api/v1/auth/csrf') return Response.json({ csrfToken: 'c'.repeat(43) })
    if (options.method === 'POST') { posted = { path, body: options.body }; return reply() }
    return new Response('%PDF-1.7\nfixture', { headers: { 'Content-Type': 'application/pdf' } })
  })
  const signal = new AbortController().signal
  const form = (date = '2027-03-01', note = ' ประกาศผล ') => {
    const body = new FormData()
    body.set('announcedOn', date)
    body.set('note', note)
    body.set('pdf', new File(['%PDF-1.7\nfixture'], 'notice.pdf', { type: 'application/pdf' }))
    return body
  }
  await saveExamAnnouncement(requestId, 1, form(), signal)
  assert.equal(posted.path, `/api/v1/course-manager/exam-corrections/${requestId}/announcements`)
  assert.deepEqual(['previous', 'announcedOn', 'note'].map((key) => posted.body.get(key)), ['1', '2027-03-01', 'ประกาศผล'])
  for (const invalid of [form(''), form('2570-03-01'), form('2027-03-01', ' ')]) {
    assert.throws(() => saveExamAnnouncement(requestId, 1, invalid, signal), { status: 400 })
  }
  reply = () => Response.json({ code: 'EXAM_ANNOUNCEMENT_IN_FUTURE' }, { status: 400 })
  await assert.rejects(saveExamAnnouncement(requestId, 1, form(), signal),
    (error) => correctionErrorMessage(error).includes('ต้องไม่อยู่หลังวันนี้'))
  const file = await downloadAnnouncementPdf(requestId, 2, signal)
  assert.equal(file.filename, `exam-announcement-${requestId}-2.pdf`)
  assert.equal(announcementPdfUrl(requestId, 2), `/api/v1/course-manager/exam-corrections/${requestId}/announcements/2/pdf`)
  assert.throws(() => announcementPdfUrl(requestId, 0), TypeError)
})
