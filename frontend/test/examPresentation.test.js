import test from 'node:test'
import assert from 'node:assert/strict'
import { examProgress, examStatusText, filterExamQueue, sortExamQueue } from '../src/components/exam-requests/examPresentation.ts'
import { examWorkspaceRole, focusLinks, workspaceDestination } from '../src/components/layout/focusNavigation.ts'

const item = (overrides = {}) => ({ requestId: 'a', projectId: 'p', groupLabel: 'CP-07', title: 'ระบบจองห้อง', courseCode: 'ENGSE212', versionNumber: 1, submittedAt: '2026-12-04T01:00:00Z', status: 'submitted', advisorReview: null, documentReview: null, eligibility: null, schedule: null, examResult: null, ...overrides })

test('progress preserves legacy completed decisions and the missing advisor step', () => {
  const legacy = item({ status: 'documents_complete', documentReview: { outcome: 'documents_complete' } })
  assert.equal(examProgress(legacy), 2)
  assert.match(examStatusText(legacy), /รอที่ปรึกษารับรอง/)
  assert.equal(examProgress(item({ status: 'eligible', eligibility: { outcome: 'eligible' } })), 4)
  assert.equal(examProgress(item({ schedule: { revision: 1 } })), 5)
  assert.equal(examProgress(item({ status: 'changes_requested', advisorReview: { outcome: 'certified' }, documentReview: { outcome: 'changes_requested' } })), 3)
})

test('loaded queue prioritizes work for the current role without mutating API order', () => {
  const completed = item({ requestId: 'done', status: 'eligible', examResult: { outcome: 'passed' }, submittedAt: '2026-12-04T06:00:00Z' })
  const waiting = item({ requestId: 'pending', status: 'advisor_certified', advisorReview: { outcome: 'certified' } })
  const source = [completed, waiting]
  assert.deepEqual(sortExamQueue(source, 'course-manager').map(x => x.requestId), ['pending', 'done'])
  assert.deepEqual(source.map(x => x.requestId), ['done', 'pending'])
  assert.deepEqual(filterExamQueue(source, 'engse212', true, 'course-manager').map(x => x.requestId), ['pending'])
  assert.equal(filterExamQueue(source, 'ไม่พบ', false, 'student').length, 0)
  const oldReturn = item({ requestId: 'old', status: 'changes_requested' })
  const latest = item({ requestId: 'new', versionNumber: 2 })
  assert.deepEqual(filterExamQueue([latest, oldReturn], '', true, 'student'), [])
})

test('workspace menus intersect role items with server-granted access', () => {
  const access = { roles: ['student', 'advisor', 'system_admin'], items: ['student-exam-request', 'advisor-exam-requests', 'document-history', 'mock-import-preview'] }
  assert.deepEqual(focusLinks(access, 'student').map(x => x.href), ['/student/exam-requests', '/documents'])
  assert.deepEqual(focusLinks(access, 'course_manager'), [])
  assert.equal(workspaceDestination(access, 'advisor'), '/advisor/exam-requests')
  assert.equal(workspaceDestination(access, 'system_admin'), '/admin/roles')
  assert.equal(examWorkspaceRole('/advisor/exam-requests'), 'advisor')
  assert.equal(examWorkspaceRole('/documents'), null)
})
