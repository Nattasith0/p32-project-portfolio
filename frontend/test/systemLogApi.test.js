import assert from 'node:assert/strict'
import test from 'node:test'
import { loadSystemLogs, SystemLogError } from '../src/api/systemLogApi.ts'
import { focusLinks, workspacePageTitle } from '../src/components/layout/focusNavigation.ts'

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const base = { at: '2026-12-10T03:00:00.123456+00:00', key: '00000000000000000001', requestId: uuid(1), username: null, displayName: null }
const rows = {
  errors: { ...base, method: 'POST', path: '/api/v1/projects/:id', status: 500, errorCode: null, source: 'modules/x.js:1' },
  logins: { ...base, outcome: 'invalid_credentials' },
  roles: { ...base, key: uuid(5), username: 'a', displayName: 'A', action: 'assign', roleCode: 'advisor', reason: 'เหตุผล', actorUsername: 'b', actorDisplayName: 'B' },
}

test('sends only the filled filters with the current session', async (t) => {
  const urls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    urls.push(url)
    assert.deepEqual([options.credentials, options.cache, options.redirect], ['same-origin', 'no-store', 'error'])
    return Response.json({ items: [rows.errors], nextCursor: null })
  })
  const signal = new AbortController().signal
  await loadSystemLogs({ kind: 'errors', from: '', to: '', account: '  ', requestId: '' }, null, signal)
  await loadSystemLogs({ kind: 'errors', from: '2026-12-01', to: '2026-12-10', account: ' stu ', requestId: uuid(1) }, base.at + '~' + base.key, signal)
  assert.deepEqual(urls, [
    '/api/v1/admin/logs?kind=errors',
    '/api/v1/admin/logs?kind=errors&from=2026-12-01&to=2026-12-10&account=stu&requestId=' + uuid(1) +
      '&cursor=2026-12-10T03%3A00%3A00.123456%2B00%3A00%7E00000000000000000001',
  ])
})

test('reads each kind and rejects malformed rows or failed responses', async (t) => {
  let response
  t.mock.method(globalThis, 'fetch', async () => response.clone())
  const load = (kind) => loadSystemLogs({ kind, from: '', to: '', account: '', requestId: '' }, null, new AbortController().signal)
  for (const [kind, row] of Object.entries(rows)) {
    response = Response.json({ items: [row], nextCursor: 'next' })
    assert.deepEqual(await load(kind), { items: [row], nextCursor: 'next' })
  }
  for (const [kind, body] of [
    ['errors', { items: [{ ...rows.errors, status: '500' }], nextCursor: null }],
    ['logins', { items: [{ ...rows.logins, outcome: 'other' }], nextCursor: null }],
    ['roles', { items: [{ ...rows.roles, action: 'delete' }], nextCursor: null }],
    ['errors', { items: 'x', nextCursor: null }],
  ]) {
    response = Response.json(body)
    await assert.rejects(load(kind), TypeError)
  }
  response = new Response('{}', { status: 403 })
  await assert.rejects(load('errors'), (error) => error instanceof SystemLogError && error.status === 403)
})

test('the log page is offered to system admins only', () => {
  assert.ok(focusLinks({ roles: ['system_admin'], items: [] }, 'system_admin').some((link) => link.href === '/admin/logs'))
  for (const role of ['student', 'advisor', 'course_manager', 'examiner', 'portfolio_viewer']) {
    assert.equal(focusLinks({ roles: [role], items: [] }, role).some((link) => link.href === '/admin/logs'), false)
  }
  assert.equal(workspacePageTitle('/admin/logs'), 'บันทึกตรวจสอบระบบ')
})
