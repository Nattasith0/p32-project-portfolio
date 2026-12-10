import assert from 'node:assert/strict'
import test from 'node:test'
import { reloadThroughNextPage } from '../src/api/requestPages.ts'

const items = (prefix, from, count) => Array.from({ length: count }, (_, index) => ({ requestId: `${prefix}-${from + index}` }))

// จำลองรายการฝั่ง server ที่แบ่งหน้าด้วย cursor ตามสัญญาเดิม
function server(all) {
  const calls = []
  return {
    calls,
    load: async (after) => {
      calls.push(after)
      const start = after === null ? 0 : all.findIndex((item) => item.requestId === after) + 1
      const requests = all.slice(start, start + 20)
      return { requests, nextCursor: all.length > start + 20 ? requests.at(-1).requestId : null }
    },
  }
}

test('requests every shown page again plus the next page from the first cursor', async () => {
  const all = items('a', 1, 50)
  for (const [shown, count, calls] of [[20, 40, [null, 'a-20']], [40, 50, [null, 'a-20', 'a-40']]]) {
    const source = server(all)
    const result = await reloadThroughNextPage(shown, source.load)
    assert.deepEqual(result.requests, all.slice(0, count))
    assert.equal(result.nextCursor, count < 50 ? all[count - 1].requestId : null)
    assert.deepEqual(source.calls, calls)
  }
})

test('replaces the list with what the server still allows, including a shorter or empty one', async () => {
  const source = server(items('kept', 1, 7))
  assert.deepEqual(await reloadThroughNextPage(40, source.load), { requests: items('kept', 1, 7), nextCursor: null })
  assert.deepEqual(source.calls, [null])
  assert.deepEqual(await reloadThroughNextPage(20, server([]).load), { requests: [], nextCursor: null })
})

test('asks for a restart when a later page turns empty while reading', async () => {
  const first = items('a', 1, 20)
  const result = await reloadThroughNextPage(20, async (after) => after === null
    ? { requests: first, nextCursor: 'a-20' } : { requests: [], nextCursor: null })
  assert.equal(result, null)
})

test('passes a failure from any page to the caller without a partial result', async () => {
  const failure = new Error('lost')
  await assert.rejects(reloadThroughNextPage(20, async (after) => {
    if (after !== null) throw failure
    return { requests: items('a', 1, 20), nextCursor: 'a-20' }
  }), failure)
})
