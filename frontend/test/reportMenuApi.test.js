import assert from 'node:assert/strict'
import test from 'node:test'
import { getWorkspaceAccess, WorkspaceAccessError } from '../src/api/reportMenuApi.ts'

test('reads menu permissions with the current session and never caches the response', async (t) => {
  const signal = new AbortController().signal
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/v1/report-menu')
    assert.equal(options.credentials, 'same-origin')
    assert.equal(options.cache, 'no-store')
    assert.equal(options.redirect, 'error')
    assert.equal(options.signal, signal)
    return Response.json({ roles: ['course_manager'], items: ['course-manager-review'] })
  })
  assert.deepEqual(await getWorkspaceAccess(signal), { roles: ['course_manager'], items: ['course-manager-review'] })
})

test('returns only supported actions and keeps each menu action once', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    roles: ['system_admin', 'course_manager', 'unknown', 'advisor', 'advisor'],
    items: ['course-manager-review', '/untrusted-url', 'advisor-review', 'advisor-review', 'mock-import-preview'],
  }))
  assert.deepEqual(await getWorkspaceAccess(), {
    roles: ['advisor', 'course_manager', 'system_admin'],
    items: ['advisor-review', 'course-manager-review', 'mock-import-preview'],
  })
})

test('fails without yielding links on an unavailable or malformed response', async (t) => {
  let response = Response.json({ code: 'AUTH_REQUIRED' }, { status: 401 })
  t.mock.method(globalThis, 'fetch', async () => response)
  await assert.rejects(getWorkspaceAccess(), Error)
  response = Response.json({ roles: ['student'], items: [null] })
  await assert.rejects(getWorkspaceAccess(), TypeError)
})

test('keeps the advisor exam certification menu', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ roles: ['advisor'], items: ['advisor-exam-requests'] }))
  assert.deepEqual((await getWorkspaceAccess()).items, ['advisor-exam-requests'])
})

test('reports an expired session separately so the page can offer a way back to login', async (t) => {
  let status = 401
  t.mock.method(globalThis, 'fetch', async () => Response.json({}, { status }))
  await assert.rejects(getWorkspaceAccess(), (error) => error instanceof WorkspaceAccessError && error.status === 401)
  status = 503
  await assert.rejects(getWorkspaceAccess(), (error) => error.status === 503)
})
