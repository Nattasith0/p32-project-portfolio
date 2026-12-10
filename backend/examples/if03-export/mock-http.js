import { createServer } from 'node:http'
import { setTimeout as delay } from 'node:timers/promises'
import { maxPackBytes } from './mock-receiver.js'

const path = '/mock/if03'
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

function reply(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(body))
}

export async function startMockIf03Http(receiver, { firstReceiptDelayMs = 0 } = {}) {
  let delayedFirstReceipt = false
  const server = createServer(async (req, res) => {
    try {
      if (req.url !== path || req.method !== 'POST') return reply(res, 404, { code: 'NOT_FOUND' })
      if (req.headers['content-type'] !== 'application/json') return reply(res, 415, { code: 'EXPECTED_JSON' })

      let bytes = 0
      const chunks = []
      for await (const chunk of req.iterator({ destroyOnReturn: false })) {
        bytes += chunk.length
        if (bytes > maxPackBytes) {
          res.setHeader('Connection', 'close')
          return reply(res, 413, { code: 'IF03_PACK_TOO_LARGE' })
        }
        chunks.push(chunk)
      }

      const { status, body } = receiver.receive(Buffer.concat(chunks).toString('utf8'))
      if (status === 201 && !delayedFirstReceipt && firstReceiptDelayMs > 0) {
        delayedFirstReceipt = true
        const wait = new AbortController()
        const cancel = () => wait.abort()
        res.once('close', cancel)
        try {
          await delay(firstReceiptDelayMs, undefined, { signal: wait.signal })
        } catch (error) {
          if (error.name === 'AbortError') return
          throw error
        } finally {
          res.off('close', cancel)
        }
      }
      if (!res.destroyed) reply(res, status, body)
    } catch {
      if (!res.destroyed && !res.headersSent) reply(res, 500, { code: 'MOCK_RECEIVER_ERROR' })
    }
  })

  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject)
      resolve()
    })
  })
  const { port } = server.address()
  return {
    port,
    close() {
      return new Promise((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve())
        server.closeAllConnections()
      })
    },
  }
}

export async function submitMockIf03Pack(port, pack, { timeoutMs = 1000 } = {}) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new TypeError('Invalid IF03 mock port')
  const signal = AbortSignal.timeout(timeoutMs)
  try {
    const response = await fetch('http://127.0.0.1:' + port + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(pack), redirect: 'error', signal,
    })
    if (!response.ok) {
      await response.body?.cancel()
      if (response.status >= 500) return { state: 'unknown', reason: 'receiver-error' }
      return { state: 'rejected', status: response.status }
    }
    if (response.status !== 200 && response.status !== 201) {
      await response.body?.cancel()
      return { state: 'unknown', reason: 'invalid-receipt' }
    }
    let receipt
    try {
      receipt = await response.json()
    } catch {
      return { state: 'unknown', reason: signal.aborted ? 'timeout' : 'invalid-receipt' }
    }
    if (receipt?.batchId !== pack.batchId || receipt.contentDigest !== pack.contentDigest ||
        typeof receipt.receiptId !== 'string' || !uuid.test(receipt.receiptId)) {
      return { state: 'unknown', reason: 'invalid-receipt' }
    }
    return {
      state: 'accepted',
      replay: response.status === 200,
      receipt: { receiptId: receipt.receiptId, batchId: receipt.batchId, contentDigest: receipt.contentDigest },
    }
  } catch {
    return { state: 'unknown', reason: signal.aborted ? 'timeout' : 'connection' }
  }
}
