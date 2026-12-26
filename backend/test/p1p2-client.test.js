import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import test from 'node:test'
import { createP1p2Simulator } from '../examples/p1p2-simulator/simulator.mjs'
import { buildIf03Pack } from '../src/modules/exports/if03-pack.js'
import { createP1p2Client } from '../src/modules/exports/p1p2-client.js'

const apiKey = 'test-key-for-simulator'
const source = { academicYear: 2569, termCode: '2', projects: [{ projectId: 'p-1', projectRef: 'PRJ-1', latest: null, evidence: [{ milestone: 'report_1', evidenceId: 'e-1', version: 1 }] }] }
const packOf = () => { const { body, checksum, records } = buildIf03Pack(source); return { body, checksum, recordCount: records.length } }

async function simulate(t, options = {}) {
  const simulator = createP1p2Simulator({ apiKey, ...options })
  t.after(simulator.close)
  const origin = await simulator.listen()
  return { simulator, origin, client: createP1p2Client({ origin, apiKey }) }
}

test('NFR-06 IF03: accepted for review, then confirmed by a person at P1P2', async (t) => {
  const { simulator, client } = await simulate(t)
  const pack = packOf()
  const sent = await client.submit(pack)
  assert.deepEqual([sent.state, sent.errors], ['waiting', []])
  const check = { ...pack, importBatchId: sent.importBatchId }
  assert.equal((await client.check(check)).state, 'waiting')
  simulator.decide(sent.importBatchId, 'committed')
  assert.equal((await client.check(check)).state, 'accepted')
})

test('FR-16.04 a lost answer is unknown, and the same pack again returns the first receipt', async (t) => {
  const { simulator, origin, client } = await simulate(t)
  const pack = packOf()
  simulator.control.delayMs = 2000
  assert.deepEqual(await createP1p2Client({ origin, apiKey, timeoutMs: 300 }).submit(pack), { state: 'unknown', code: 'DESTINATION_TIMEOUT' })
  simulator.control.delayMs = 0
  const [[firstId]] = simulator.batches
  assert.equal((await client.submit(pack)).importBatchId, firstId)
  assert.equal(simulator.batches.size, 1)
})

test('refusals separate a bad pack from a bad connection', async (t) => {
  const { simulator, origin, client } = await simulate(t)
  const pack = packOf()
  assert.deepEqual(await createP1p2Client({ origin, apiKey: 'another-wrong-key' }).submit(pack), { state: 'failed', code: 'DESTINATION_401' })
  await client.submit(pack)
  const changed = { ...pack, body: pack.body.replace('"milestone_done": 1', '"milestone_done": 0') }
  assert.deepEqual(await client.submit(changed), { state: 'rejected', code: 'DESTINATION_409', importBatchId: null, errors: [] })
  const broken = await client.submit({ ...pack, body: pack.body.replace('"IF03"', '"IF99"') })
  assert.deepEqual([broken.state, broken.code, broken.errors[0].field], ['rejected', 'DESTINATION_422', 'interface_id'])
  for (const [status, state] of [[403, 'failed'], [404, 'failed'], [429, 'failed'], [500, 'unknown'], [503, 'unknown']]) {
    simulator.control.status = status
    assert.deepEqual(await client.submit(packOf()), { state, code: `DESTINATION_${status}` })
  }
  // การถามสถานะไม่สำเร็จไม่ใช่คำตัดสินของแพ็ก
  simulator.control.status = 409
  assert.equal((await client.check({ ...pack, importBatchId: 'x' })).state, 'unknown')
  simulator.close()
  assert.deepEqual(await client.submit(pack), { state: 'unknown', code: 'DESTINATION_UNREACHABLE' })
})

test('FR-16.06 a receipt for something else never shows success', async (t) => {
  const { simulator, client } = await simulate(t)
  simulator.control.change = (receipt) => ({ ...receipt, status: 'committed', checksum: 'f'.repeat(64) })
  assert.deepEqual(await client.submit(packOf()), { state: 'unknown', code: 'RECEIPT_MISMATCH' })
})

test('CFR-01.04 the key is not carried along a redirect, and a huge answer is not read', async (t) => {
  const seen = []
  let answer = (response) => response.writeHead(307, { Location: '/elsewhere' }).end()
  const server = createServer((request, response) => { seen.push(request.url); answer(response) }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.closeAllConnections(); server.close() })
  const client = createP1p2Client({ origin: `http://127.0.0.1:${server.address().port}`, apiKey })
  assert.deepEqual(await client.submit(packOf()), { state: 'failed', code: 'DESTINATION_307' })
  assert.deepEqual(seen, ['/api/v1/import-batches'])
  answer = (response) => response.writeHead(201, { 'Content-Type': 'application/json' }).end('"' + 'x'.repeat(300 * 1024) + '"')
  assert.deepEqual(await client.submit(packOf()), { state: 'unknown', code: 'RECEIPT_INVALID' })
})
