import { readFile } from 'node:fs/promises'
import { createMockIf03Pack } from '../../src/modules/exports/if03-mock-pack.js'
import { createMockIf03Receiver } from './mock-receiver.js'
import { startMockIf03Http, submitMockIf03Pack } from './mock-http.js'

const fixture = JSON.parse(await readFile(new URL('./evidence-fixture.json', import.meta.url), 'utf8'))
const pack = createMockIf03Pack(fixture)
const receiver = createMockIf03Receiver()
const server = await startMockIf03Http(receiver, { firstReceiptDelayMs: 2500 })
try {
  const firstAttempt = await submitMockIf03Pack(server.port, pack, { timeoutMs: 1000 })
  const retried = await submitMockIf03Pack(server.port, pack)
  console.log(JSON.stringify({ firstAttempt, retried, acceptedCount: receiver.acceptedCount }, null, 2))
  if (firstAttempt.reason !== 'timeout' || retried.state !== 'accepted' || !retried.replay ||
      receiver.acceptedCount !== 1) process.exitCode = 1
} finally {
  await server.close()
}
