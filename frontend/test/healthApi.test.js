import test from 'node:test'
import assert from 'node:assert/strict'
import { getApiHealth } from '../src/api/healthApi.ts'

const health = { status: 'ok', system: 'P32', message: 'ระบบ P32 พร้อมรับคำขอ' }

test('checks current API health without reusing a cached success', async (t) => {
    const controller = new AbortController()
    t.mock.method(globalThis, 'fetch', async (url, options) => {
        assert.equal(url, '/api/health')
        assert.equal(options.signal, controller.signal)
        assert.equal(options.cache, 'no-store')
        assert.equal(options.redirect, 'error')
        assert.deepEqual(options.headers, { Accept: 'application/json' })
        return Response.json(health)
    })

    assert.deepEqual(await getApiHealth(controller.signal), health)
})

test('rejects unavailable or invalid health responses', async (t) => {
    let response
    t.mock.method(globalThis, 'fetch', async () => response)

    response = new Response('', { status: 503 })
    await assert.rejects(getApiHealth(), /Health request failed/)

    for (const body of [null, {}, [], { ...health, status: 'error' },
        { ...health, system: 'OTHER' }, { ...health, message: null }]) {
        response = Response.json(body)
        await assert.rejects(getApiHealth(), /Invalid health response/)
    }
})
