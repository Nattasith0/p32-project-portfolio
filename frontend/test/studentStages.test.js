import test from 'node:test'
import assert from 'node:assert/strict'
import { currentStage, daysUntil, examStages, stageStates, STAGES } from '../src/components/layout/studentStages.ts'

test('the route follows the agreed course order', () => {
  assert.deepEqual([...STAGES],
    ['รายงานรอบ 1', 'รายงานรอบ 2', 'ขอทำโครงงานต่อ', 'รายงานรอบ 3', 'ขอสอบ', 'สอบ', 'แก้ไขหลังสอบ', 'ตรวจและเข้าเล่ม', 'ส่งเล่มสมบูรณ์'])
})

test('the first unfinished stage is the current one, and unknown data never becomes a claim', () => {
  assert.deepEqual(stageStates([true, false, true]), ['done', 'now', 'done'])
  assert.deepEqual(stageStates([true, null, false]), ['done', 'unknown', 'todo'])
  assert.equal(currentStage([true, true, false]), 2)
  assert.equal(currentStage([true, null, false]), null, 'a stage that failed to load must not move the pointer past it')
  assert.equal(currentStage([true, true]), null)
})

test('exam records decide exam stages; a failed exam is not a passed one', () => {
  assert.deepEqual(examStages(null), [false, false, false])
  assert.deepEqual(examStages({ eligibility: null, examResult: null }), [false, false, false])
  assert.deepEqual(examStages({ eligibility: { outcome: 'ineligible' }, examResult: null }), [false, false, false])
  assert.deepEqual(examStages({ eligibility: { outcome: 'eligible' }, examResult: { outcome: 'failed' } }), [true, false, false])
  assert.deepEqual(examStages({ eligibility: { outcome: 'eligible' }, examResult: { outcome: 'passed_with_revisions' } }), [true, true, false])
  assert.deepEqual(examStages({ eligibility: { outcome: 'eligible' }, examResult: { outcome: 'passed' } }), [true, true, true])
})

test('days left are counted by Thai calendar day', () => {
  const lateEvening = new Date('2026-12-10T16:59:00Z') // 23:59 ของ 10 ธ.ค. เวลาไทย
  assert.equal(daysUntil('2026-12-18', lateEvening), 8)
  assert.equal(daysUntil('2026-12-18', new Date('2026-12-10T17:01:00Z')), 7)
  assert.equal(daysUntil('2026-12-10', lateEvening), 0)
  assert.equal(daysUntil('2026-12-09', lateEvening), -1)
})
