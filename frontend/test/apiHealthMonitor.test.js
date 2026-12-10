import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import {
    startApiHealthMonitor, HEALTH_POLL_INTERVAL_MS, HEALTH_REQUEST_TIMEOUT_MS,
} from '../src/components/system/apiHealthMonitor.ts'

const health = { status: 'ok', system: 'P32', message: 'ระบบ P32 พร้อมรับคำขอ' }

test('updates ready → unavailable → recovered without remounting', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    let available = true
    let requests = 0
    t.mock.method(globalThis, 'fetch', async () => {
        requests += 1
        if (!available) throw new TypeError('Fixture API is unavailable')
        return Response.json(health)
    })
    const states = []
    const stop = startApiHealthMonitor(state => states.push(state))
    t.after(stop)
    await setImmediate()
    assert.deepEqual(states.map(state => state.status), ['success'])

    available = false
    t.mock.timers.tick(HEALTH_POLL_INTERVAL_MS)
    await setImmediate()
    assert.deepEqual(states.map(state => state.status), ['success', 'error'])

    available = true
    t.mock.timers.tick(HEALTH_POLL_INTERVAL_MS)
    await setImmediate()
    assert.deepEqual(states.map(state => state.status), ['success', 'error', 'success'])
    assert.equal(requests, 3)

    stop()
    t.mock.timers.tick(HEALTH_POLL_INTERVAL_MS * 2)
    await setImmediate()
    assert.equal(requests, 3, 'unmounted monitor must not poll again')
})

test('times out stalled requests, does not overlap checks and retries afterward', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    let requests = 0
    let firstSignal
    t.mock.method(globalThis, 'fetch', async (_url, { signal }) => {
        requests += 1
        if (requests > 1) return Response.json(health)
        firstSignal = signal
        return new Promise((_resolve, reject) => {
            signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true })
        })
    })
    const states = []
    const stop = startApiHealthMonitor(state => states.push(state))
    t.after(stop)

    t.mock.timers.tick(HEALTH_REQUEST_TIMEOUT_MS - 1)
    await setImmediate()
    assert.equal(requests, 1)
    assert.equal(states.length, 0)

    t.mock.timers.tick(1)
    await setImmediate()
    assert.equal(firstSignal.aborted, true)
    assert.deepEqual(states.map(state => state.status), ['error'])

    t.mock.timers.tick(HEALTH_POLL_INTERVAL_MS)
    await setImmediate()
    assert.equal(requests, 2)
    assert.deepEqual(states.map(state => state.status), ['error', 'success'])
})

test('cleanup aborts the in-flight request and ignores its late result', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    let pendingSignal
    let finish
    let requests = 0
    t.mock.method(globalThis, 'fetch', (_url, { signal }) => {
        requests += 1
        pendingSignal = signal
        return new Promise(resolve => { finish = resolve })
    })
    const states = []
    const stop = startApiHealthMonitor(state => states.push(state))
    stop()
    assert.equal(pendingSignal.aborted, true)

    finish(Response.json(health))
    await setImmediate()
    t.mock.timers.tick(HEALTH_POLL_INTERVAL_MS * 2)
    await setImmediate()
    assert.deepEqual(states, [])
    assert.equal(requests, 1)
})
