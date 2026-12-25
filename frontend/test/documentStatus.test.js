import assert from 'node:assert/strict'
import test from 'node:test'
import { documentStatusLabel } from '../src/components/documents/documentStatus.ts'

const thesis = (status, outcome) => ({ type: 'thesis', status, binding: outcome ? { outcome, byRole: 'course_manager', at: null } : null })

test('thesis status shows the course manager decision once there is one', () => {
  assert.equal(documentStatusLabel(thesis('pending')), 'รอที่ปรึกษาตรวจ')
  assert.equal(documentStatusLabel(thesis('changes_required')), 'ที่ปรึกษาส่งกลับให้แก้ไข')
  assert.equal(documentStatusLabel(thesis('endorsed')), 'ที่ปรึกษารับรองแล้ว รอผู้ดูแลรายวิชาพิจารณา')
  assert.equal(documentStatusLabel(thesis('endorsed', 'approved')), 'อนุมัติเข้าเล่มแล้ว')
  assert.equal(documentStatusLabel(thesis('endorsed', 'changes_required')), 'ผู้ดูแลรายวิชาส่งกลับให้แก้ไข')
})

test('unknown outcomes never fall back to the older advisor status', () => {
  assert.equal(documentStatusLabel(thesis('endorsed', 'something_new')), 'ยังไม่มีข้อมูล')
  assert.equal(documentStatusLabel({ type: 'report', status: 'advisor_approved', binding: null }), 'ที่ปรึกษารับรองแล้ว')
  assert.equal(documentStatusLabel({ type: 'report', status: 'something_new', binding: null }), 'ยังไม่มีข้อมูล')
})
