import test from 'node:test'
import assert from 'node:assert/strict'
import { workStatuses } from '../src/components/layout/studentWorkStatus.ts'

const version = (status, versionNumber = 1) => ({ status, versionNumber })
const report = (dueOn, ...versions) => ({ value: { dueOn, versions } })
const exam = (patch = {}) => ({ value: { status: 'submitted', advisorReview: null, documentReview: null, eligibility: null, examResult: null, ...patch } })
const passed = (outcome) => exam({ status: 'eligible', advisorReview: { outcome: 'certified' }, eligibility: { outcome: 'eligible' }, examResult: { outcome } })
const empty = {
  reports: [report(null), report(null), report(null)], continuation: { value: { requests: [] } }, exam: { value: null },
}
const rows = (patch) => Object.fromEntries(workStatuses({ ...empty, ...patch }, 'p-1').map((row) => [row.key, row]))

test('a new project lists every work type as not submitted or not reached, with no invented due date', () => {
  const all = workStatuses(empty, 'p-1')
  assert.deepEqual(all.map((row) => row.key),
    ['report1', 'report2', 'report3', 'continuation', 'exam', 'correction', 'thesis', 'receipt'])
  assert.deepEqual(all.map((row) => row.text), ['ยังไม่ได้ส่ง', 'ยังไม่ได้ส่ง', 'ยังไม่ได้ส่ง', 'ยังไม่ได้ยื่น', 'ยังไม่ได้ยื่น',
    'ยังไม่ถึงขั้นนี้', 'ยังไม่ถึงขั้นนี้', 'ยังไม่ถึงขั้นนี้'])
  assert.deepEqual(all.map((row) => row.dueOn), [null, null, null, null, null, null, null, null])
})

test('reports show the latest version, the recorded due date and a link to that round', () => {
  const result = rows({ reports: [report('2026-12-01', version('advisor_approved', 2)), report('2027-01-15', version('changes_requested')), report(null, version('awaiting_advisor'))] })
  assert.equal(result.report1.text, 'ที่ปรึกษารับรองแล้ว · รุ่น 2')
  assert.equal(result.report1.tone, 'ok')
  assert.equal(result.report2.text, 'ที่ปรึกษาส่งกลับให้แก้ไข · รุ่น 1')
  assert.equal(result.report2.tone, 'bad')
  assert.equal(result.report2.dueOn, '2027-01-15')
  assert.equal(result.report2.href, '/student/reports?round=2&project=p-1')
  assert.equal(result.report3.tone, 'wait')
})

test('a returned continuation or exam request is visible', () => {
  const result = rows({ continuation: { value: { requests: [{ status: 'changes_requested' }] } }, exam: exam({ status: 'changes_requested', advisorReview: { outcome: 'changes_requested' } }) })
  assert.equal(result.continuation.text, 'ส่งกลับให้แก้ไข')
  assert.equal(result.continuation.tone, 'bad')
  assert.equal(result.exam.text, 'ส่งกลับให้แก้ไข')
  assert.equal(result.exam.tone, 'bad')
  assert.equal(rows({ exam: exam() }).exam.text, 'รอที่ปรึกษารับรอง')
  assert.equal(rows({ exam: passed('failed') }).exam.text, 'ผลสอบ: ไม่ผ่าน')
})

test('corrections after the exam carry their recorded due date and say when it has passed', () => {
  const corrections = (status, dueOn, ...versions) => ({ value: { versions, window: { status, dueOn } } })
  const open = rows({ exam: passed('passed_with_revisions'), corrections: corrections('open', '2026-12-24') })
  assert.equal(open.correction.text, 'ยังไม่ได้ส่งฉบับแก้')
  assert.equal(open.correction.dueOn, '2026-12-24')
  assert.equal(open.thesis.text, 'ยังไม่ถึงขั้นนี้', 'the thesis opens only after corrections are accepted')
  const late = rows({ exam: passed('passed_with_revisions'), corrections: corrections('overdue', '2026-12-01', version('changes_required', 2)) })
  assert.equal(late.correction.text, 'ส่งกลับให้แก้ไข · เกินกำหนด')
  assert.equal(late.correction.tone, 'bad')
  assert.equal(rows({ exam: passed('passed'), corrections: undefined }).correction.text, 'ไม่ต้องแก้ไข')
})

test('thesis and receipt follow the latest records', () => {
  const thesis = (...versions) => ({ value: { versions } })
  const receipts = (approved, ...submissions) => ({ value: { approved, submissions } })
  const done = { exam: passed('passed') }
  assert.equal(rows({ ...done, thesis: thesis(), receipts: receipts([]) }).thesis.text, 'ยังไม่ได้ส่ง')
  assert.equal(rows({ ...done, thesis: thesis({ status: 'changes_required', bindingDecision: null }) }).thesis.text, 'ที่ปรึกษาส่งกลับให้แก้ไข')
  assert.equal(rows({ ...done, thesis: thesis({ status: 'endorsed', bindingDecision: null }) }).thesis.text, 'รอผู้ดูแลอนุมัติเข้าเล่ม')
  assert.equal(rows({ ...done, thesis: thesis({ status: 'endorsed', bindingDecision: { outcome: 'changes_required' } }) }).thesis.text, 'ผู้ดูแลส่งกลับให้แก้ไข')
  const approved = rows({ ...done, thesis: thesis({ status: 'endorsed', bindingDecision: { outcome: 'approved' } }), receipts: receipts([{ version: 1 }], { status: 'returned' }) })
  assert.equal(approved.thesis.text, 'อนุมัติเข้าเล่มแล้ว')
  assert.equal(approved.receipt.text, 'ส่งกลับให้แก้ไข')
  assert.equal(rows({ ...done, thesis: thesis(), receipts: receipts([{ version: 1 }]) }).receipt.text, 'ยังไม่ได้ส่งหลักฐาน')
})

test('a part that failed to load is reported as unknown, never as not submitted', () => {
  const failed = rows({ reports: [null, report(null), report(null)], continuation: null, exam: null })
  for (const key of ['report1', 'continuation', 'exam', 'correction', 'thesis', 'receipt']) {
    assert.equal(failed[key].text, 'โหลดสถานะไม่สำเร็จ', key)
  }
  const partial = rows({ exam: passed('passed_with_revisions'), corrections: null, thesis: null, receipts: null })
  assert.equal(partial.correction.text, 'โหลดสถานะไม่สำเร็จ')
  assert.equal(partial.thesis.text, 'โหลดสถานะไม่สำเร็จ')
  assert.equal(partial.receipt.text, 'โหลดสถานะไม่สำเร็จ')
})
