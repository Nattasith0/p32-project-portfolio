import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { createMockIf03Pack } from '../../src/modules/exports/if03-mock-pack.js'

export const maxPackBytes = 256 * 1024

function readPack(json) {
  if (Buffer.byteLength(json) > maxPackBytes) throw new RangeError('IF03 pack is too large')
  const pack = JSON.parse(json)
  const rows = pack.projects.flatMap(({ projectId, evidence }) => evidence.map((record) => ({
    ...record,
    ...pack.scope,
    projectId,
    approvedForIf03: true,
  })))
  const canonical = createMockIf03Pack({
    ...pack.scope,
    ownerRef: pack.ownerRef,
    version: pack.version,
    evidenceRows: rows,
  })
  if (!isDeepStrictEqual(canonical, pack)) throw new TypeError('Invalid IF03 mock pack')
  return canonical
}

export function createMockIf03Receiver() {
  const receipts = new Map()
  return {
    receive(json) {
      let pack
      try {
        pack = readPack(json)
      } catch {
        return { status: 400, body: { code: 'INVALID_IF03_MOCK_PACK' } }
      }

      const { batchId, contentDigest } = pack
      const previous = receipts.get(batchId)
      if (previous) {
        if (previous.contentDigest !== contentDigest) return { status: 409, body: { code: 'IF03_BATCH_CONFLICT' } }
        return { status: 200, body: { ...previous } }
      }

      const receipt = { receiptId: randomUUID(), batchId, contentDigest }
      receipts.set(batchId, receipt)
      return { status: 201, body: { ...receipt } }
    },
    get acceptedCount() { return receipts.size },
  }
}
