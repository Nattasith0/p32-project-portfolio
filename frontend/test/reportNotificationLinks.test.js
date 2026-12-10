import test from 'node:test'
import assert from 'node:assert/strict'
import { notificationHref } from '../src/components/reports/reportDisplay.ts'

test('each notification opens the round it is about, and the student link also picks the project', () => {
  const item = { projectId: 'p-1', roundNumber: 2 }
  assert.equal(notificationHref({ ...item, kind: 'submitted' }), '/advisor/reports?round=2')
  assert.equal(notificationHref({ ...item, kind: 'advisor_approved' }), '/course-manager/reports?round=2')
  assert.equal(notificationHref({ ...item, kind: 'changes_requested' }), '/student/reports?round=2&project=p-1')
})
