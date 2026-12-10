import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import express from 'express'
import { requestContext } from '../src/middleware/request-context.middleware.js'
import { createApiErrorHandler } from '../src/middleware/api-error.middleware.js'
import { createErrorRecorder, createLoginRecorder, describeError, normalizePath } from '../src/modules/logs/system-log.recorder.js'
import { createSystemLogRouter } from '../src/modules/logs/system-log.routes.js'

const USER = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const PROJECT = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const ORIGIN = 'http://localhost:5173'

async function listen(t, app) {
    const server = app.listen(0, '127.0.0.1')
    await once(server, 'listening')
    t.after(() => new Promise((resolve) => server.close(resolve)))
    return `http://127.0.0.1:${server.address().port}`
}

function errorApp({ repository, logs = [] }) {
    const app = express()
    app.use(requestContext)
    app.use(createErrorRecorder({ repository, logger: { error: (...args) => logs.push(args) } }))
    app.post('/api/v1/projects/:projectId/rounds/:round', (request) => {
        request.auth = { userId: USER }
        throw Object.assign(new Error('PRIVATE_MESSAGE'), { code: '23505' })
    })
    app.get('/ok', (request, response) => response.status(404).json({}))
    app.get('/busy', (request, response) => response.status(503).json({}))
    app.use(createApiErrorHandler({ logger: { error() {} } }))
    return app
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 30))

test('a 5xx response is recorded without query, ids, message or body', async (t) => {
    const records = []
    const base = await listen(t, errorApp({ repository: { async recordError(entry) { records.push(entry) } } }))

    const response = await fetch(`${base}/api/v1/projects/${PROJECT}/rounds/2?token=PRIVATE_QUERY`, { method: 'POST' })
    await settle()

    assert.equal(response.status, 500)
    const [entry] = records
    assert.deepEqual(entry, {
        requestId: response.headers.get('x-request-id'),
        method: 'POST',
        path: '/api/v1/projects/:id/rounds/:n',
        status: 500,
        errorCode: '23505',
        source: null,
        userId: USER,
    })
    assert.equal(JSON.stringify(records).includes('PRIVATE'), false)
})

test('4xx is not recorded and a 5xx sent without a thrown error is', async (t) => {
    const records = []
    const base = await listen(t, errorApp({ repository: { async recordError(entry) { records.push(entry) } } }))
    await fetch(`${base}/ok`)
    await fetch(`${base}/busy`)
    await settle()
    assert.deepEqual(records.map((row) => [row.status, row.path, row.errorCode, row.userId]), [[503, '/busy', null, null]])
})

test('a failed log write never changes the response and leaves a console trace', async (t) => {
    const logs = []
    const base = await listen(t, errorApp({ repository: { async recordError() { throw new Error('PRIVATE_DB') } }, logs }))
    const response = await fetch(`${base}/busy`)
    await settle()
    assert.equal(response.status, 503)
    assert.deepEqual(logs, [['P32 system log write failed', { request_id: response.headers.get('x-request-id') }]])
})

test('path and error descriptions keep only safe values', () => {
    assert.equal(normalizePath('/api/v1/courses/' + PROJECT + '/documents/12?x=1'), '/api/v1/courses/:id/documents/:n')
    assert.equal(normalizePath('/api/Some%20Name/a@b.com'), '/api/:value/:value')
    assert.equal(normalizePath('/' + 'abc/'.repeat(200)).length <= 300, true)
    assert.deepEqual(describeError(new TypeError('PRIVATE')).errorCode, 'TypeError')
    assert.deepEqual(describeError(undefined), { errorCode: null, source: null })
    const inside = Object.assign(new Error('x'), { stack: 'Error: x\n    at run (file:///D:/app/backend/src/modules/reports/a.repository.js:42:7)' })
    assert.equal(describeError(inside).source, 'modules/reports/a.repository.js:42')
})

test('login recorder swallows write failures', async () => {
    const logs = []
    const recorder = createLoginRecorder({
        repository: { async recordLogin() { throw new Error('down') } },
        logger: { error: (...args) => logs.push(args) },
    })
    await recorder({ username: 'someone', outcome: 'success', requestId: PROJECT })
    assert.deepEqual(logs, [['P32 system log write failed', { request_id: PROJECT }]])
})

async function logApi(t, { allowed = true, result = { items: [], nextCursor: null } } = {}) {
    const calls = []
    const app = express()
    app.use(requestContext)
    app.use('/api/v1/admin/logs', createSystemLogRouter({
        webOrigin: ORIGIN,
        requireSession: (request, response, next) => { request.auth = { userId: USER }; next() },
        authorizationService: { async hasAnyRole({ allowedRoles }) { assert.deepEqual([...allowedRoles], ['system_admin']); return allowed } },
        repository: { async list(actor, filters) { calls.push([actor, filters]); return result } },
    }))
    app.use(createApiErrorHandler({ logger: { error() {} } }))
    const base = await listen(t, app)
    return { calls, get: (query) => fetch(`${base}/api/v1/admin/logs${query}`, { headers: { Origin: ORIGIN } }) }
}

test('the log API passes validated filters for a system admin only', async (t) => {
    const api = await logApi(t)
    const response = await api.get(`?kind=errors&from=2026-12-01&to=2026-12-10&account=stu&requestId=${PROJECT}`)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.deepEqual(await response.json(), { items: [], nextCursor: null })
    assert.deepEqual(api.calls, [[USER, { kind: 'errors', from: '2026-12-01', to: '2026-12-10', account: 'stu', requestId: PROJECT, before: null }]])

    const denied = await logApi(t, { allowed: false })
    assert.equal((await denied.get('?kind=errors')).status, 403)
    assert.equal(denied.calls.length, 0)
})

test('the log API rejects unknown or malformed filters', async (t) => {
    const api = await logApi(t)
    for (const query of [
        '', '?kind=grades', '?kind=errors&kind=roles', '?kind=errors&from=2026-13-01', '?kind=errors&from=2026-12-02&to=2026-12-01',
        '?kind=errors&requestId=1', '?kind=errors&account=' + 'a'.repeat(129), '?kind=errors&cursor=nope', '?kind=errors&extra=1',
    ]) assert.equal((await api.get(query)).status, 400, query)
    assert.equal(api.calls.length, 0)
})

test('a null result from the database is treated as forbidden', async (t) => {
    const api = await logApi(t, { result: null })
    assert.equal((await api.get('?kind=roles')).status, 403)
})
