import assert from 'node:assert/strict'
import test from 'node:test'
import { listDocumentProjects, listProjectDocuments } from '../src/api/documentHubApi.ts'
import {
  cancelReportException, grantReportException, listAdvisorReportExceptions, setReportExceptionExpiry,
} from '../src/api/reportExceptionApi.ts'
import {
  describeLateness, describeReceipt, describeReceiving, findWindowConflicts, fromBangkokInput, reportWindowErrorMessage, toBangkokInput,
} from '../src/api/reportReceipt.ts'
import { listReportReviewQueue } from '../src/api/reportReviewApi.ts'
import { listReportWindows, saveReportWindow } from '../src/api/reportWindowApi.ts'
import { listStudentReportHistory } from '../src/api/studentReportApi.ts'

const projectId = '00000000-0000-4000-8000-000000001501'
const offeringId = '00000000-0000-4000-8000-000000001411'
const csrfToken = 'a'.repeat(43)
const exception = {
  decidedByName: 'ที่ปรึกษา', decidedAt: '2027-02-16T02:00:00+00:00', reason: 'เหตุจำเป็น', scope: 'หนึ่งฉบับ',
  expiresAt: '2027-02-20T02:00:00+00:00',
}
const source = { sourceState: 'set', sourceClosesAt: '2026-12-18T17:00:00+00:00', lateSeconds: 90000 }
const noSource = { sourceState: null, sourceClosesAt: null, lateSeconds: null }
const windowReceipt = { channel: 'window', windowRound: 2, opensAt: '2027-01-04T17:00:00+00:00', closesAt: '2027-01-19T17:00:00+00:00', exception: null, ...source }
const exceptionReceipt = { channel: 'exception', windowRound: null, opensAt: null, closesAt: null, exception, ...noSource }
const windows = [1, 2, 3].map((roundNumber) => ({
  roundNumber, revision: 1, opensAt: '2026-11-30T17:00:00+00:00', closesAt: '2026-12-18T17:00:00+00:00', state: 'closed', conflictsWith: [],
}))
const version = { versionNumber: 1, submittedAt: '2027-01-10T06:30:00Z', status: 'awaiting_advisor', advisorFeedback: null, progress: null }

test('keeps the stored receiving window per version and the current receiving state', async (t) => {
  let body = {
    projectId, roundNumber: 1, dueOn: null, nextCursor: null,
    versions: [{ ...version, versionNumber: 2, receipt: windowReceipt }, { ...version, receipt: null }],
    receiving: { windows, next: null },
  }
  t.mock.method(globalThis, 'fetch', async () => Response.json(body))
  const history = await listStudentReportHistory(projectId, 1, null)
  assert.deepEqual(history.versions.map((item) => item.receipt), [windowReceipt, null])
  assert.deepEqual(history.receiving, body.receiving)

  const next = { baseVersion: 1, decision: 'exception', windowRound: null, opensAt: null, closesAt: null, exception, sourceState: 'unset', priorException: null }
  body = { ...body, receiving: { windows, next } }
  assert.deepEqual((await listStudentReportHistory(projectId, 1, null)).receiving.next, next)

  for (const broken of [
    { versions: [{ ...version, receipt: { ...windowReceipt, windowRound: 4 } }] },
    { versions: [{ ...version, receipt: { ...windowReceipt, closesAt: 'soon' } }] },
    { versions: [{ ...version, receipt: { ...exceptionReceipt, exception: null } }] },
    { versions: [{ ...version, receipt: { ...windowReceipt, sourceState: 'unset' } }] },
    { versions: [{ ...version, receipt: { ...windowReceipt, lateSeconds: -1 } }] },
    { receiving: { windows: windows.map((item) => ({ ...item, conflictsWith: [item.roundNumber] })), next: null } },
    { receiving: { windows, next: { ...next, priorException: 'lost' } } },
    { receiving: { windows: windows.slice(1), next: null } },
    { receiving: { windows, next: { ...next, decision: 'maybe' } } },
  ]) {
    body = { projectId, roundNumber: 1, dueOn: null, nextCursor: null, versions: [], receiving: { windows, next: null }, ...broken }
    await assert.rejects(listStudentReportHistory(projectId, 1, null), TypeError, JSON.stringify(broken))
  }
  // รอบรับต้องไม่ก่อนรอบต้นทาง
  body = { projectId, roundNumber: 3, dueOn: null, nextCursor: null, versions: [{ ...version, receipt: windowReceipt }] }
  await assert.rejects(listStudentReportHistory(projectId, 3, null), TypeError)
})

test('reads the same receipt in review queues and the document history', async (t) => {
  const row = { projectId, groupLabel: 'LATE', roundNumber: 1, versionNumber: 2, receipt: windowReceipt }
  const document = {
    key: 'report:1:0000000002', type: 'report', projectId, round: 1, version: 2, status: 'advisor_approved',
    occurredAt: '2027-01-10T06:30:00Z', review: null, files: [{ kind: 'original', bytes: 100 }], receipt: exceptionReceipt,
  }
  t.mock.method(globalThis, 'fetch', async (path) => Response.json(path.includes('/documents/')
    ? { documents: [document, { ...document, key: 'report:1:0000000001', version: 1, receipt: null }], nextCursor: null }
    : { reports: [row], nextCursor: null }))
  const queue = await listReportReviewQueue('advisor', null, () => ({}))
  assert.deepEqual(queue.reports[0].receipt, windowReceipt)
  const page = await listProjectDocuments('student', projectId, null, null, new AbortController().signal)
  assert.deepEqual(page.documents.map((item) => item.receipt), [exceptionReceipt, null])
  assert.equal(typeof listDocumentProjects, 'function')
})

test('describes stored windows without inventing history and explains why sending is closed', () => {
  assert.match(describeReceipt(null, 1), /ไม่มีข้อมูล/)
  assert.match(describeReceipt(undefined, 1), /ไม่มีข้อมูล/)
  assert.match(describeReceipt(windowReceipt, 1), /รอบต้นทาง 1.*ช่วงรับรอบ 2/)
  assert.match(describeReceipt(exceptionReceipt, 3), /รอบต้นทาง 3.*ข้อยกเว้น/)

  const next = (decision, extra = {}) => ({
    baseVersion: 0, decision, windowRound: null, opensAt: null, closesAt: null, exception: null,
    sourceState: 'set', priorException: null, ...extra,
  })
  const open = describeReceiving(next('window', { windowRound: 2, closesAt: windowReceipt.closesAt }), 1)
  assert.equal(open.accepting, true)
  assert.match(open.message, /ช่วงรับรอบ 2.*รายงานรอบ 1/)
  assert.equal(describeReceiving(next('exception', { exception }), 3).accepting, true)
  for (const [decision, pattern] of [['window_unset', /ยังไม่ได้กำหนด/], ['window_not_open', /เปิดรับ/],
    ['window_closed', /ปิดรับ/], ['exception_required', /ข้อยกเว้น/]]) {
    const state = describeReceiving(next(decision, { opensAt: windowReceipt.opensAt }), 1)
    assert.equal(state.accepting, false, decision)
    assert.match(state.message, pattern)
  }
  for (const code of ['REPORT_WINDOW_NOT_SET', 'REPORT_WINDOW_NOT_OPEN', 'REPORT_WINDOW_CLOSED', 'REPORT_EXCEPTION_REQUIRED']) {
    assert.ok(reportWindowErrorMessage(code), code)
  }
  assert.equal(reportWindowErrorMessage('REPORT_REQUEST_FAILED'), null)

  // ความล่าช้าคิดจากหลักฐานช่วงรอบต้นทางที่เก็บไว้เท่านั้น
  assert.match(describeLateness(windowReceipt, 1), /หลังช่วงรับรอบ 1 ปิด 1 วัน 1 ชั่วโมง/)
  assert.match(describeLateness({ ...windowReceipt, windowRound: 1, lateSeconds: 0 }, 1), /ภายในช่วงรับ/)
  assert.match(describeLateness({ ...windowReceipt, lateSeconds: 30 }, 1), /ไม่ถึง 1 นาที/)
  assert.match(describeLateness({ ...windowReceipt, ...noSource }, 1), /ไม่มีข้อมูล.*ไม่คำนวณ/)
  assert.match(describeLateness({ ...windowReceipt, ...noSource, sourceState: 'unset' }, 1), /ไม่เคยกำหนด.*ไม่คำนวณ/)
  assert.equal(describeLateness(null, 1), null)
  assert.match(describeReceiving(next('window', { windowRound: 3, sourceState: 'unset' }), 1).message, /ไม่มีข้อมูลช่วงรับ/)
  assert.match(describeReceiving(next('exception', { exception }), 3).message, /ใช้ได้ก่อน/)
  for (const [priorException, pattern] of [['expired', /หมดอายุ/], ['cancelled', /ยกเลิก/],
    ['needs_expiry', /ยังไม่มีวันหมดอายุ/], ['decider_inactive', /ไม่ได้เป็นที่ปรึกษา/]]) {
    assert.match(describeReceiving(next('exception_required', { priorException }), 3).message, pattern)
  }
})

test('finds windows that overlap or break the order of rounds 1 to 3', () => {
  const set = [
    { roundNumber: 1, opensAt: '2027-01-01T00:00:00+07:00', closesAt: '2027-01-10T00:00:00+07:00' },
    { roundNumber: 2, opensAt: null, closesAt: null },
    { roundNumber: 3, opensAt: '2027-03-01T00:00:00+07:00', closesAt: '2027-03-10T00:00:00+07:00' },
  ]
  assert.deepEqual(findWindowConflicts(set, 2, '2027-01-10T00:00:00+07:00', '2027-03-01T00:00:00+07:00'), [])
  assert.deepEqual(findWindowConflicts(set, 2, '2027-01-09T23:59:59+07:00', '2027-03-01T00:00:01+07:00'), [1, 3])
  assert.deepEqual(findWindowConflicts(set, 1, '2027-04-01T00:00:00+07:00', '2027-04-02T00:00:00+07:00'), [3])
})

test('converts window inputs as Thai time regardless of the browser time zone', () => {
  assert.equal(toBangkokInput('2026-11-30T17:00:00+00:00'), '2026-12-01T00:00')
  assert.equal(toBangkokInput('2026-12-01T10:30:45+07:00'), '2026-12-01T10:30:45')
  assert.equal(toBangkokInput(null), '')
  assert.equal(fromBangkokInput('2026-12-01T00:00'), '2026-12-01T00:00:00+07:00')
  assert.equal(fromBangkokInput('2026-12-01T10:30:45'), '2026-12-01T10:30:45+07:00')
  for (const value of ['', '2026-12-01', '2026-02-30T00:00', '2026-12-01T24:00', '1999-12-31T00:00', null]) {
    assert.equal(fromBangkokInput(value), null, String(value))
  }
})

test('reads and saves the three report windows with CSRF and the shown revision', async (t) => {
  let page = { canManage: true, rounds: windows.map((item) => ({ ...item })) }
  const calls = []
  t.mock.method(globalThis, 'fetch', async (path, options = {}) => {
    calls.push([path, options.method ?? 'GET'])
    if (path === '/api/v1/auth/csrf') return Response.json({ csrfToken })
    if (options.method === 'PUT') {
      assert.equal(options.headers['X-CSRF-Token'], csrfToken)
      assert.deepEqual(JSON.parse(options.body), { opensAt: '2027-01-05T00:00:00+07:00', closesAt: '2027-01-20T00:00:00+07:00', revision: 1 })
      return calls.length > 3 ? Response.json({ code: 'REPORT_WINDOW_CHANGED' }, { status: 409 }) : Response.json({ roundNumber: 2, revision: 2 })
    }
    return Response.json(page)
  })
  assert.deepEqual(await listReportWindows(offeringId), page)
  const input = { opensAt: '2027-01-05T00:00:00+07:00', closesAt: '2027-01-20T00:00:00+07:00', revision: 1 }
  assert.equal(await saveReportWindow(offeringId, 2, input), 2)
  await assert.rejects(saveReportWindow(offeringId, 2, input), { status: 409, code: 'REPORT_WINDOW_CHANGED' })
  assert.equal(calls[2][0], `/api/v1/courses/${offeringId}/report-windows/2`)
  page = { canManage: true, rounds: [windows[1], windows[0], windows[2]] }
  await assert.rejects(listReportWindows(offeringId), TypeError)
})

test('reads advisor exceptions with their history and records, cancels and dates them', async (t) => {
  const exceptionId = '00000000-0000-4000-8000-000000009001'
  const record = {
    ...exception, exceptionId, baseVersion: 0, state: 'used', expirySetByName: 'ที่ปรึกษา', expirySetAt: exception.decidedAt,
    cancelledByName: null, cancelledAt: null, cancelReason: null, usedVersion: 1, usedAt: '2027-02-16T03:00:00+00:00',
    usedByName: 'นักศึกษา', canCancel: false, canSetExpiry: false,
  }
  const legacy = {
    ...record, expiresAt: null, expirySetByName: null, expirySetAt: null, state: 'needs_expiry', usedVersion: null,
    usedAt: null, usedByName: null, canCancel: true, canSetExpiry: true,
  }
  const rounds = [1, 2, 3].map((roundNumber) => ({ roundNumber, versionNumber: null, status: null, eligibleBaseVersion: 0, exceptions: [] }))
  rounds[2] = { roundNumber: 3, versionNumber: 1, status: 'changes_requested', eligibleBaseVersion: 1, exceptions: [record, legacy] }
  const project = { projectId, groupLabel: 'LATE', courseCode: 'PLAN12', academicYear: 2569, termCode: '2', roundThreeClosed: true, rounds }
  let body = { projects: [project], nextCursor: null }
  const base = `/api/v1/advisor/reports/${projectId}/report-rounds/3/exceptions`
  const posts = []
  let failure = null
  t.mock.method(globalThis, 'fetch', async (path, options = {}) => {
    if (path === '/api/v1/auth/csrf') return Response.json({ csrfToken })
    if (options.method === 'POST') {
      assert.equal(options.headers['X-CSRF-Token'], csrfToken)
      posts.push([path, JSON.parse(options.body)])
      if (failure) return Response.json({ code: failure }, { status: 409 })
      if (path === base) return Response.json({ status: 'granted' }, { status: 201 })
      return Response.json({ status: path.endsWith('/cancel') ? 'cancelled' : 'saved' })
    }
    assert.equal(path, '/api/v1/advisor/reports/exceptions')
    return Response.json(body)
  })
  assert.deepEqual(await listAdvisorReportExceptions(null), body)
  const expiresAt = '2027-03-01T00:00:00+07:00'
  await grantReportException(projectId, 3, { baseVersion: 1, reason: ' เหตุ ', scope: 'ขอบเขต ', expiresAt })
  await cancelReportException(projectId, 3, exceptionId, ' เลิกใช้ ')
  await setReportExceptionExpiry(projectId, 3, exceptionId, expiresAt)
  assert.deepEqual(posts, [
    [base, { baseVersion: 1, reason: 'เหตุ', scope: 'ขอบเขต', expiresAt }],
    [`${base}/${exceptionId}/cancel`, { reason: 'เลิกใช้' }],
    [`${base}/${exceptionId}/expiry`, { expiresAt }],
  ])
  failure = 'REPORT_EXCEPTION_USED'
  await assert.rejects(cancelReportException(projectId, 3, exceptionId, 'ช้า'), { status: 409, code: 'REPORT_EXCEPTION_USED' })
  await assert.rejects(grantReportException(projectId, 3, { baseVersion: 1, reason: ' ', scope: 'ขอบเขต', expiresAt }), TypeError)
  await assert.rejects(grantReportException(projectId, 3, { baseVersion: 1, reason: 'เหตุ', scope: 'ขอบเขต', expiresAt: '2027-03-01T00:00' }), TypeError)
  await assert.rejects(cancelReportException(projectId, 3, 'other', 'เหตุ'), TypeError)
  await assert.rejects(setReportExceptionExpiry(projectId, 3, exceptionId, ''), TypeError)
  for (const broken of [
    { ...project, rounds: rounds.slice(0, 2) },
    { ...project, rounds: [rounds[0], rounds[1], { ...rounds[2], exceptions: [{ ...record, state: 'maybe' }] }] },
    { ...project, rounds: [rounds[0], rounds[1], { ...rounds[2], exceptions: [{ ...record, exceptionId: 'x' }] }] },
  ]) {
    body = { projects: [broken], nextCursor: null }
    await assert.rejects(listAdvisorReportExceptions(null), TypeError)
  }
})
