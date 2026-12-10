import assert from 'node:assert/strict'
import test from 'node:test'
import { loadWorkOverview, overviewOfferings, stagesFor, waitingTasks, WorkOverviewError } from '../src/api/workOverviewApi.ts'
import { focusLinks, navigationGroups } from '../src/components/layout/focusNavigation.ts'
import { getWorkspaceLinks } from '../src/components/layout/workspaceNavigation.ts'

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const project = (n, stages) => ({
  projectId: uuid(n), groupLabel: 'G' + n, courseCode: 'ENGSE212', academicYear: 2569, termCode: '2', stages,
})

test('reads every overview page with the current session', async (t) => {
  const urls = []
  const first = Array.from({ length: 20 }, (_, index) => project(index + 1, {}))
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    urls.push(url)
    assert.deepEqual([options.credentials, options.cache, options.redirect], ['same-origin', 'no-store', 'error'])
    return Response.json(urls.length === 1 ? { projects: first, nextCursor: uuid(20) } : { projects: [project(21, {})], nextCursor: null })
  })
  const projects = await loadWorkOverview('course-manager', new AbortController().signal)
  assert.equal(projects.length, 21)
  assert.deepEqual(urls, ['/api/v1/course-manager/work-overview', '/api/v1/course-manager/work-overview?after=' + uuid(20)])
})

test('rejects unknown stages, states, dates, cursors and failed responses without partial data', async (t) => {
  let response
  t.mock.method(globalThis, 'fetch', async () => response.clone())
  const load = () => loadWorkOverview('advisor', new AbortController().signal)
  for (const body of [
    { projects: [project(1, { other: { state: 'you' } })], nextCursor: null },
    { projects: [project(1, { report1: { state: 'urgent' } })], nextCursor: null },
    { projects: [project(1, { report1: { state: 'you', since: 'yesterday' } })], nextCursor: null },
    { projects: [project(1, { report1: { state: 'done', dueOn: '15/01/2027' } })], nextCursor: null },
    { projects: [project(1, { report1: { state: 'done', dueOn: '2027-02-30' } })], nextCursor: null },
    { projects: [project(1, {})], nextCursor: uuid(1) },
    { projects: 'none', nextCursor: null },
  ]) {
    response = Response.json(body)
    await assert.rejects(load(), TypeError, JSON.stringify(body))
  }
  response = Response.json({}, { status: 401 })
  await assert.rejects(load(), (error) => error instanceof WorkOverviewError && error.status === 401)
})

test('lists only the tasks waiting for this role, oldest first, linking to the existing page', () => {
  const tasks = waitingTasks('course-manager', [
    project(1, { report2: { state: 'you', since: '2026-12-09T03:00:00Z' }, report1: { state: 'done' } }),
    project(2, { receipt: { state: 'you', since: '2026-12-01T03:00:00Z' }, exam: { state: 'waiting' } }),
  ])
  assert.deepEqual(tasks.map((task) => [task.groupLabel, task.stage, task.href]), [
    ['G2', 'receipt', '/course-manager/theses'],
    ['G1', 'report2', '/course-manager/reports?round=2'],
  ])
  assert.equal(waitingTasks('advisor', [project(3, { correction: { state: 'you' } })])[0].href, '/advisor/exam-corrections')
})

test('places the all-groups page under the project tab only when the server offers it', () => {
  const links = getWorkspaceLinks({ roles: ['course_manager'], items: ['manager-overview'] })
  assert.deepEqual(links.map((link) => link.href), ['/course-manager/overview'])
  const [, group] = navigationGroups(links, '/course-manager/overview')
  assert.deepEqual([group.label, group.active, group.links[0].short], ['โครงงาน', true, 'ทุกกลุ่ม'])
})

test('orders terms newest first and opens the term that has work waiting', () => {
  const at = (n, year, term, state) => ({ ...project(n, { report1: { state } }), academicYear: year, termCode: term })
  const result = overviewOfferings([at(1, 2569, '2', 'you'), at(2, 2570, '1', 'none')])
  assert.deepEqual(result, { labels: ['ENGSE212 เทอม 1/2570', 'ENGSE212 เทอม 2/2569'], initial: 'ENGSE212 เทอม 2/2569' })
  assert.equal(overviewOfferings([at(1, 2569, '2', 'done'), at(2, 2570, '1', 'none')]).initial, 'ENGSE212 เทอม 1/2570')
  assert.deepEqual(overviewOfferings([]), { labels: [], initial: '' })
})

test('keeps the recorded due date of each stage', async (t) => {
  const stages = { report2: { state: 'none', dueOn: '2027-01-15' }, correction: { state: 'waiting', dueOn: '2026-12-05' } }
  t.mock.method(globalThis, 'fetch', async () => Response.json({ projects: [project(1, stages)], nextCursor: null }))
  const [loaded] = await loadWorkOverview('advisor', new AbortController().signal)
  assert.deepEqual(loaded.stages, stages)
})

test('gives the advisor the all-groups page without the two stages the advisor has no page for', () => {
  assert.deepEqual(stagesFor('advisor').map(([stage]) => stage),
    ['report1', 'report2', 'continuation', 'report3', 'examRequest', 'correction', 'thesis'])
  assert.equal(stagesFor('course-manager').length, 9)
  const links = getWorkspaceLinks({ roles: ['advisor'], items: ['advisor-overview'] })
  assert.deepEqual(links.map((link) => link.href), ['/advisor/overview'])
  const [, group] = navigationGroups(links, '/advisor/overview')
  assert.deepEqual([group.label, group.active, group.links[0].short], ['โครงงาน', true, 'ทุกกลุ่ม'])
  const access = { roles: ['advisor', 'course_manager'], items: ['advisor-overview', 'manager-overview'] }
  assert.deepEqual(focusLinks(access, 'advisor').map((link) => link.href), ['/advisor/overview'])
  assert.deepEqual(focusLinks(access, 'course_manager').map((link) => link.href), ['/course-manager/overview'])
})
