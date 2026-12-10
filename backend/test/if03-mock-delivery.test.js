import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createMockIf03Pack } from '../src/modules/exports/if03-mock-pack.js'
import { startMockIf03Http, submitMockIf03Pack } from '../examples/if03-export/mock-http.js'
import { createMockIf03Receiver, maxPackBytes } from '../examples/if03-export/mock-receiver.js'

const fixture = JSON.parse(await readFile(new URL('../examples/if03-export/evidence-fixture.json', import.meta.url), 'utf8'))
const pack = createMockIf03Pack(fixture)

test('a file and simultaneous HTTP repeats receive the same receipt', async (t) => {
  const receiver = createMockIf03Receiver()
  const server = await startMockIf03Http(receiver)
  t.after(() => server.close())
  const first = receiver.receive(JSON.stringify(pack, null, 2))
  assert.equal(first.status, 201)
  const repeats = await Promise.all([submitMockIf03Pack(server.port, pack), submitMockIf03Pack(server.port, pack)])
  for (const repeat of repeats) assert.deepEqual(repeat, { state: 'accepted', replay: true, receipt: first.body })
  assert.equal(receiver.acceptedCount, 1)

  const next = createMockIf03Pack({ ...fixture, version: 2 })
  const concurrent = await Promise.all([submitMockIf03Pack(server.port, next), submitMockIf03Pack(server.port, next)])
  assert.ok(concurrent.every(({ state }) => state === 'accepted'))
  assert.deepEqual(concurrent.map(({ replay }) => replay).sort(), [false, true])
  assert.deepEqual(concurrent[0].receipt, concurrent[1].receipt)
  assert.equal(receiver.acceptedCount, 2)
})

test('retry after a lost HTTP response yields the original receipt without recording the pack twice', async (t) => {
  const receiver = createMockIf03Receiver()
  const server = await startMockIf03Http(receiver, { firstReceiptDelayMs: 5000 })
  t.after(() => server.close())
  assert.deepEqual(await submitMockIf03Pack(server.port, pack), { state: 'unknown', reason: 'timeout' })
  assert.equal(receiver.acceptedCount, 1)
  const replay = receiver.receive(JSON.stringify(pack))
  assert.equal(replay.status, 200)
  assert.deepEqual(await submitMockIf03Pack(server.port, pack), { state: 'accepted', replay: true, receipt: replay.body })
  assert.equal(receiver.acceptedCount, 1)
})

test('changed content under the same batch ID conflicts and the next version gets a new receipt', async (t) => {
  const receiver = createMockIf03Receiver()
  const server = await startMockIf03Http(receiver)
  t.after(() => server.close())
  const first = await submitMockIf03Pack(server.port, pack)
  assert.equal(first.state, 'accepted')
  assert.equal(first.replay, false)
  const changed = createMockIf03Pack({ ...fixture, evidenceRows: [] })
  assert.deepEqual(await submitMockIf03Pack(server.port, changed), { state: 'rejected', status: 409 })
  assert.equal(receiver.acceptedCount, 1)
  const next = await submitMockIf03Pack(server.port, createMockIf03Pack({ ...fixture, version: 2 }))
  assert.equal(next.state, 'accepted')
  assert.equal(next.replay, false)
  assert.notEqual(next.receipt.receiptId, first.receipt.receiptId)
  assert.equal(receiver.acceptedCount, 2)
})

test('malformed, tampered and oversized packages leave the receiver empty', async (t) => {
  const receiver = createMockIf03Receiver()
  const server = await startMockIf03Http(receiver)
  t.after(() => server.close())
  assert.equal(receiver.receive('{').status, 400)
  assert.equal(receiver.receive(JSON.stringify({ ...pack, fileUrl: 'private.pdf' })).status, 400)
  assert.equal(receiver.receive(JSON.stringify({ ...pack, contentDigest: '0'.repeat(64) })).status, 400)
  const tampered = { ...pack, summary: { ...pack.summary, evidenceCount: 99 } }
  assert.deepEqual(await submitMockIf03Pack(server.port, tampered), { state: 'rejected', status: 400 })
  assert.deepEqual(await submitMockIf03Pack(server.port, { content: 'a'.repeat(maxPackBytes) }), { state: 'rejected', status: 413 })
  assert.equal(receiver.acceptedCount, 0)
})

test('an unverified receipt or unavailable receiver leaves delivery status unknown', async () => {
  const server = await startMockIf03Http({
    receive() { return { status: 201, body: { batchId: 'wrong-batch' } } },
  })
  try {
    assert.deepEqual(await submitMockIf03Pack(server.port, pack), { state: 'unknown', reason: 'invalid-receipt' })
  } finally {
    await server.close()
  }
  assert.deepEqual(await submitMockIf03Pack(server.port, pack), { state: 'unknown', reason: 'connection' })
})
