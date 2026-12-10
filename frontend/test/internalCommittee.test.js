import assert from 'node:assert/strict'
import test from 'node:test'
import { readExamSchedule, saveExamSchedule, ExamScheduleError } from '../src/api/examScheduleApi.ts'

const id = '00000000-0000-4000-8000-000000000051'
const people = (n) => [
  { role: 'chair', name: 'ประธาน' },
  ...Array.from({ length: n }, (_, index) => ({ role: 'member', name: 'กรรมการ ' + index })),
  { role: 'advisor', name: 'ที่ปรึกษา' },
].map((person) => ({ ...person, affiliation: 'internal_program' }))
const schedule = (committee) => ({ revision: 1, examDate: '2027-02-01', startTime: '09:00', room: 'ห้องสอบ', committee })
const form = () => {
  const data = new FormData()
  data.set('appointment', new File(['%PDF-1.7\nfixture\n%%EOF\n'], 'evidence.pdf', { type: 'application/pdf' }))
  return data
}

test('reads legacy schedules without falsely classifying old members as internal', () => {
  const legacy = people(1).map(({ affiliation, ...person }) => person)
  assert.ok(readExamSchedule(schedule(legacy)).committee.every(({ affiliation }) => affiliation === null))
  assert.ok(readExamSchedule(schedule(people(2))).committee.every(({ affiliation }) => affiliation === 'internal_program'))
  assert.throws(() => readExamSchedule(schedule(people(2).map((person) => ({ ...person, affiliation: 'external_program' })))), TypeError)
})

test('refuses to save an incomplete or unconfirmed internal committee before making requests', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => assert.fail('Invalid committee must not reach the server'))
  for (const committee of [people(1), people(9), people(2).map(({ affiliation, ...person }) => person),
    people(2).map((person, index) => index === 1 ? { ...person, role: 'advisor' } : person),
    people(2).map((person, index) => index === 1 ? { ...person, affiliation: null } : person)]) {
    await assert.rejects(saveExamSchedule(id, form(), 0, committee, new AbortController().signal), (error) =>
      error instanceof ExamScheduleError && error.code === 'INVALID_EXAM_COMMITTEE')
  }
})

test('sends the selected number of members with explicit affiliations and the existing CSRF contract', async (t) => {
  let expected
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === '/api/v1/auth/csrf') return Response.json({ csrfToken: 'x'.repeat(43) })
    assert.equal(url, '/api/v1/course-manager/exam-schedules/' + id)
    assert.equal(options.method, 'POST')
    assert.equal(options.credentials, 'same-origin')
    assert.equal(options.headers['X-CSRF-Token'], 'x'.repeat(43))
    assert.deepEqual(JSON.parse(options.body.get('committee')), expected)
    assert.equal(options.body.get('revision'), '0')
    return new Response(null, { status: 204 })
  })
  for (const count of [2, 3, 8]) {
    expected = people(count)
    await saveExamSchedule(id, form(), 0, expected, new AbortController().signal)
  }
})
