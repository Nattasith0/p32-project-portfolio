import { readPartnerErrors, verifyReceipt } from './if03-receipt.js'

const MAX_ANSWER_BYTES = 256 * 1024
// แพ็กถูกปฏิเสธเพราะเนื้อหา ส่งซ้ำก็ได้ผลเดิม ส่วน 4xx อื่นเป็นเรื่องการตั้งค่าหรือสิทธิ์ แก้แล้วส่งแพ็กเดิมได้
const REFUSED_PACK = new Set([409, 413, 422])

async function readJson(response) {
  const chunks = []
  let size = 0
  for await (const chunk of response.body ?? []) {
    size += chunk.length
    if (size > MAX_ANSWER_BYTES) return null
    chunks.push(chunk)
  }
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))) } catch { return null }
}

// ส่งครั้งเดียวต่อการกด ไม่ลองเองซ้ำ ผู้ดูแลเห็นผล "ไม่ทราบผล" แล้วส่งแพ็กเดิมซ้ำได้ (FR-16.04)
export function createP1p2Client({ origin, apiKey, timeoutMs = 10000 }) {
  async function call(path, init) {
    try {
      const response = await fetch(origin + path, {
        // ไม่ตามการเปลี่ยนเส้นทาง กุญแจจึงไม่หลุดไปโฮสต์อื่น
        ...init, redirect: 'manual', signal: AbortSignal.timeout(timeoutMs),
        headers: { ...init.headers, Accept: 'application/json', 'X-API-Key': apiKey },
      })
      return { status: response.status, body: await readJson(response) }
    } catch (error) {
      return { code: error?.name === 'TimeoutError' ? 'DESTINATION_TIMEOUT' : 'DESTINATION_UNREACHABLE' }
    }
  }

  return {
    async submit({ body, checksum, recordCount }) {
      const answer = await call('/api/v1/import-batches', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body })
      if (answer.code) return { state: 'unknown', code: answer.code }
      const { status } = answer
      if (status === 200 || status === 201) return verifyReceipt(answer.body, { checksum, recordCount })
      const code = `DESTINATION_${status}`
      if (REFUSED_PACK.has(status)) return { state: 'rejected', code, importBatchId: null, errors: readPartnerErrors(answer.body?.errors) }
      // 2xx อื่นและ 5xx อาจบันทึกไปแล้ว จึงถือว่าไม่ทราบผล
      return { state: status < 300 || status >= 500 ? 'unknown' : 'failed', code }
    },
    async check({ checksum, recordCount, importBatchId }) {
      const answer = await call(`/api/v1/import-batches/${encodeURIComponent(importBatchId)}`, { method: 'GET' })
      if (answer.code) return { state: 'unknown', code: answer.code }
      if (answer.status !== 200) return { state: 'unknown', code: `DESTINATION_${answer.status}` }
      return verifyReceipt(answer.body, { checksum, recordCount, importBatchId })
    },
  }
}
