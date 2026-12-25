import test from 'node:test'
import assert from 'node:assert/strict'
import { currentTask, workStatuses } from '../src/components/layout/studentWorkStatus.ts'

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

const task = (index, patch = {}) => currentTask(index, { ...empty, ...patch }, 'p-1')

test('the home task names the action for the current report and quotes only recorded feedback', () => {
  const returned = { ...version('changes_requested', 2), advisorFeedback: 'เพิ่มผลทดสอบ' }
  const receiving = { windows: [], next: { decision: 'window', closesAt: '2027-02-22T16:59:00Z' } }
  assert.deepEqual(task(0, { reports: [{ value: { dueOn: '2027-02-20', versions: [returned], receiving } }] }), {
    title: 'แก้รายงานรอบ 1 แล้วส่งใหม่', action: 'เริ่มแก้ไข', quote: 'เพิ่มผลทดสอบ',
    due: { kind: 'closes', at: '2027-02-22T16:59:00Z' }, href: '/student/reports?round=1&project=p-1' })
  const first = task(3, { reports: [report(null), report(null), report('2027-05-01')] })
  assert.deepEqual([first.title, first.quote, first.due], ['ส่งรายงานรอบ 3', null, { kind: 'due', at: '2027-05-01' }])
  assert.equal(task(1, { reports: [report(null), report('2027-03-01', version('awaiting_advisor'))] }).title, 'รอที่ปรึกษาตรวจรายงานรอบ 2')
  assert.equal(task(1, { reports: [report(null), report('2027-03-01', version('awaiting_advisor'))] }).due, null, 'nothing left to hand in')
  const closed = { windows: [], next: { decision: 'window_closed', closesAt: '2027-02-22T16:59:00Z' } }
  assert.deepEqual(task(0, { reports: [{ value: { dueOn: null, versions: [], receiving: closed } }] }).due, null)
})

test('the home task follows continuation, exam, correction, thesis and receipt states', () => {
  assert.equal(task(2).title, 'ยื่นคำขอทำโครงงานต่อ')
  assert.equal(task(2, { continuation: { value: { requests: [{ status: 'submitted' }] } } }).title, 'รอผลคำขอทำโครงงานต่อ')
  assert.equal(task(2, { continuation: { value: { requests: [{ status: 'changes_requested' }] } } }).title, 'แก้คำขอทำโครงงานต่อแล้วยื่นใหม่')
  assert.equal(task(2, { continuation: { value: { requests: [{ status: 'withdrawal_recommended' }] } } }).title, 'ดูผลคำขอทำโครงงานต่อ')
  assert.equal(task(4).title, 'ยื่นคำขอสอบ')
  assert.equal(task(4, { exam: exam() }).title, 'คำขอสอบรอที่ปรึกษารับรอง')
  assert.equal(task(4, { exam: exam({ status: 'changes_requested' }) }).title, 'แก้คำขอสอบแล้วยื่นใหม่')
  assert.equal(task(4, { exam: exam({ status: 'ineligible', eligibility: { outcome: 'ineligible' } }) }).title, 'ดูผลพิจารณาสิทธิ์สอบ')
  assert.equal(task(5, { exam: exam({ status: 'eligible', schedule: null }) }).title, 'รอกำหนดสอบ')
  assert.equal(task(5, { exam: exam({ status: 'eligible', schedule: { revision: 1 } }) }).title, 'เตรียมสอบโครงงาน')
  assert.equal(task(5, { exam: passed('failed') }).title, 'ดูผลสอบโครงงาน')
  const revise = { exam: passed('passed_with_revisions') }
  assert.deepEqual(task(6, { ...revise, corrections: { value: { versions: [], window: { dueOn: '2027-06-01', status: 'open' } } } }).due, { kind: 'due', at: '2027-06-01' })
  assert.equal(task(6, { ...revise, corrections: { value: { versions: [{ status: 'pending' }], window: null } } }).title, 'รอที่ปรึกษาตรวจฉบับแก้หลังสอบ')
  assert.equal(task(7, { thesis: { value: { versions: [] } } }).title, 'ส่งเล่มให้ที่ปรึกษาตรวจ')
  assert.equal(task(7, { thesis: { value: { versions: [{ status: 'changes_required', bindingDecision: null }] } } }).title, 'แก้เล่มแล้วส่งใหม่')
  assert.equal(task(7, { thesis: { value: { versions: [{ status: 'endorsed', bindingDecision: null }] } } }).title, 'รอตรวจเล่ม')
  assert.equal(task(8, { receipts: { value: { approved: [1], submissions: [{ status: 'returned' }] } } }).title, 'แก้หลักฐานส่งเล่มแล้วส่งใหม่')
  assert.equal(task(8, { receipts: { value: { approved: [1], submissions: [] } } }).title, 'ส่งหลักฐานเข้าเล่มสมบูรณ์')
  assert.equal(task(8, { receipts: { value: { approved: [1], submissions: [{ status: 'pending' }] } } }).title, 'รอตรวจรับเล่ม')
})
