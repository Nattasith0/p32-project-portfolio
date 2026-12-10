import assert from 'node:assert/strict'
import test from 'node:test'
import {
  downloadReceiptPdf, getThesisReceipts, receiptPdfUrl, reviewThesisReceipt, submitThesisReceipt,
} from '../src/api/thesisReceiptApi.ts'
import { ThesisError, thesisErrorMessage } from '../src/api/thesisReviewApi.ts'

const requestId = '00000000-0000-4000-8000-000000000071'
const at = '2026-12-02T06:00:00Z'
const approved = { version: 2, decidedAt: at, pdfBytes: 4096 }
const pending = { sequence: 2, thesisVersion: 2, submittedAt: at, submittedByName: 'นักศึกษาสมมติ', pdfBytes: 2048, status: 'pending', review: null }
const returned = {
  ...pending, sequence: 1, status: 'returned',
  review: { outcome: 'returned', reason: 'ไม่มีลายมือผู้รับ', reviewer: 'ผู้ดูแลสมมติ', reviewedAt: at },
}
const accepted = { ...pending, status: 'accepted', review: { outcome: 'accepted', reason: null, reviewer: 'ผู้ดูแลสมมติ', reviewedAt: at } }
const body = (submissions, extra = {}) => ({ approved: [approved], submissions, nextBefore: null, ...extra })
const signal = () => new AbortController().signal

test('PLAN-10 reads approved versions and every evidence revision with its result', async (t) => {
  let expected = `/api/v1/student/theses/${requestId}/receipts`
  let reply = body([pending, returned])
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.equal(path, expected)
    assert.equal(options.credentials, 'same-origin')
    assert.equal(options.cache, 'no-store')
    return Response.json(reply)
  })
  const data = await getThesisReceipts('student', requestId.toUpperCase(), null, signal())
  assert.deepEqual(data.approved, [approved])
  assert.deepEqual(data.submissions.map((item) => [item.sequence, item.thesisVersion, item.status, item.review?.reason ?? null]),
    [[2, 2, 'pending', null], [1, 2, 'returned', 'ไม่มีลายมือผู้รับ']])
  expected = `/api/v1/course-manager/theses/${requestId}/receipts?before=3`
  reply = body([accepted])
  assert.equal((await getThesisReceipts('course-manager', requestId, 3, signal())).submissions[0].status, 'accepted')
})

test('PLAN-10 rejects receipt data that contradicts the workflow', async (t) => {
  let reply
  t.mock.method(globalThis, 'fetch', async () => Response.json(reply))
  const many = Array.from({ length: 11 }, (_, index) => ({ ...returned, sequence: 20 - index }))
  for (reply of [
    body([{ ...pending, status: 'accepted' }]), body([{ ...pending, review: accepted.review }]),
    body([{ ...returned, review: { ...returned.review, reason: null } }]), body([{ ...returned, status: 'accepted' }]),
    body([{ ...pending, pdfBytes: 3 }]), body([{ ...pending, submittedByName: ' ' }]), body([{ ...pending, thesisVersion: 0 }]),
    body([returned, pending]), body(many), body([pending], { nextBefore: 2 }),
    body([pending], { approved: [{ ...approved, version: 0 }] }), { submissions: [], nextBefore: null },
  ]) await assert.rejects(getThesisReceipts('student', requestId, null, signal()), TypeError, JSON.stringify(reply).slice(0, 120))
  await assert.rejects(getThesisReceipts('student', 'bad', null, signal()), TypeError)
  await assert.rejects(getThesisReceipts('student', requestId, 0, signal()), TypeError)
})

test('PLAN-10 sends the chosen approved version and the revision the page showed', async (t) => {
  let posted
  let reply = () => Response.json({ sequence: 2 }, { status: 201 })
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    if (path === '/api/v1/auth/csrf') return Response.json({ csrfToken: 'c'.repeat(43) })
    posted = { path, body: options.body, headers: options.headers }
    return reply()
  })
  const form = new FormData()
  form.set('thesisVersion', '2')
  form.set('pdf', new File(['%PDF-1.7\nevidence'], 'evidence.pdf', { type: '' }))
  await submitThesisReceipt(requestId, 1, form, signal())
  assert.equal(posted.path, `/api/v1/student/theses/${requestId}/receipts`)
  assert.deepEqual([...posted.body.keys()].sort(), ['pdf', 'previous', 'thesisVersion'])
  assert.deepEqual([posted.body.get('thesisVersion'), posted.body.get('previous'), posted.body.get('pdf').type], ['2', '1', 'application/pdf'])
  assert.equal(posted.headers['X-CSRF-Token'], 'c'.repeat(43))

  // ไม่เลือกรุ่นหรือไฟล์ผิด ไม่ส่งคำขอ
  posted = null
  for (const [version, file] of [['', new File(['%PDF-1.7\nx'], 'a.pdf')], ['2', new File(['text file'], 'a.txt')], ['2', null]]) {
    const bad = new FormData()
    bad.set('thesisVersion', version)
    if (file) bad.set('pdf', file)
    assert.throws(() => submitThesisReceipt(requestId, 1, bad, signal()), ThesisError)
  }
  assert.equal(posted, null)

  reply = () => new Response(null, { status: 204 })
  const decision = (outcome, reason) => { const data = new FormData(); data.set('outcome', outcome); data.set('reason', reason); return data }
  await reviewThesisReceipt(requestId, 2, decision('accepted', '  '), signal())
  assert.equal(posted.path, `/api/v1/course-manager/theses/${requestId}/receipts/2/review`)
  assert.deepEqual(JSON.parse(posted.body), { outcome: 'accepted', reason: null })
  await reviewThesisReceipt(requestId, 2, decision('returned', ' แก้หลักฐาน '), signal())
  assert.deepEqual(JSON.parse(posted.body), { outcome: 'returned', reason: 'แก้หลักฐาน' })
  for (const [outcome, reason] of [['', 'x'], ['returned', ' '], ['accepted', 'ก'.repeat(2001)]]) {
    assert.throws(() => reviewThesisReceipt(requestId, 2, decision(outcome, reason), signal()), ThesisError)
  }

  for (const [code, text] of [['THESIS_RECEIPT_VERSION_NOT_APPROVED', 'อนุมัติเข้าเล่ม'], ['THESIS_RECEIPT_CONFLICT', 'สถานะหลักฐานส่งเล่มเปลี่ยนแล้ว']]) {
    reply = () => Response.json({ code }, { status: 409 })
    await assert.rejects(reviewThesisReceipt(requestId, 2, decision('accepted', ''), signal()),
      (error) => error.status === 409 && thesisErrorMessage(error).includes(text))
  }
  reply = () => Response.json({ code: 'UNAUTHENTICATED' }, { status: 401 })
  await assert.rejects(submitThesisReceipt(requestId, 1, form, signal()), (error) => thesisErrorMessage(error).startsWith('เซสชันหมดอายุ'))
})

test('PLAN-10 downloads the exact evidence revision', async (t) => {
  const bytes = '%PDF-1.7\nreceipt fixture\n%%EOF\n'
  let response = new Response(bytes, { headers: { 'Content-Type': 'application/pdf' } })
  t.mock.method(globalThis, 'fetch', async (path) => {
    assert.equal(path, `/api/v1/course-manager/theses/${requestId}/receipts/3/pdf`)
    return response
  })
  const file = await downloadReceiptPdf('course-manager', requestId.toUpperCase(), 3)
  assert.equal(await file.blob.text(), bytes)
  assert.equal(file.filename, `thesis-receipt-${requestId}-v3.pdf`)
  response = Response.json({}, { status: 404 })
  await assert.rejects(downloadReceiptPdf('course-manager', requestId, 3), { status: 404 })
  assert.throws(() => receiptPdfUrl('student', requestId, 0), TypeError)
})
