// ตัวจำลองฝั่งรับของ P1P2 สำหรับทดลอง IF03 ในเครื่อง ตามร่าง openapi_common_v1 ของเอกสารกลาง
// ไม่ติดต่อระบบจริงและไม่เก็บลงดิสก์ ตรวจแพ็กด้วยโค้ดของตัวเอง ไม่ใช้โค้ดฝั่งส่ง เพื่อให้พบรูปแบบที่ไม่ตรงกัน
import { createHash, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { setTimeout as delay } from 'node:timers/promises'

const ENVELOPE = ['attachments', 'batch_id', 'exported_at', 'interface_id', 'period', 'records', 'schema_version', 'source_system', 'target_system']
const MAX_BYTES = 10 * 1024 * 1024
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys)
  return isObject(value) ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, sortKeys(value[key])])) : value
}
const checksumOf = (value) => createHash('sha256').update(JSON.stringify(sortKeys(value))).digest('hex')

function envelopeProblem(pack) {
  if (!isObject(pack) || Object.keys(pack).sort().join() !== ENVELOPE.join()) return 'envelope'
  if (pack.schema_version !== '1.0') return 'schema_version'
  if (pack.interface_id !== 'IF03') return 'interface_id'
  if (pack.source_system !== 'P32' || pack.target_system !== 'P1P2') return 'source_system'
  if (typeof pack.batch_id !== 'string' || !pack.batch_id) return 'batch_id'
  if (typeof pack.exported_at !== 'string' || !/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(pack.exported_at)) return 'exported_at'
  if (!/^AY\d{4}$/.test(pack.period?.academic_year_id) || typeof pack.period.term_id !== 'string') return 'period'
  if (!Array.isArray(pack.records) || pack.records.length < 1 || pack.records.length > 5000) return 'records'
  return Array.isArray(pack.attachments) ? null : 'attachments'
}

function recordProblem(record) {
  if (!isObject(record) || Object.keys(record).sort().join() !== 'data,source_record_id,source_record_version') return 'record'
  if (typeof record.source_record_id !== 'string' || !Number.isInteger(record.source_record_version) || record.source_record_version < 1) return 'source_record_id'
  const { approved_project_id: project, milestone_total: total, milestone_done: done, evidence } = record.data ?? {}
  if (typeof project !== 'string' || !project) return 'approved_project_id'
  if (!Number.isInteger(total) || !Number.isInteger(done) || done < 0 || done > total) return 'milestone_done'
  if (!Array.isArray(evidence) || evidence.some((item) => item?.source_system !== 'P32' || !['progress', 'output'].includes(item.type) ||
    typeof item.evidence_id !== 'string' || !Number.isInteger(item.evidence_version))) return 'evidence'
  return null
}

export function createP1p2Simulator({ apiKey, scopes = ['imports:preview:IF03'] }) {
  const batches = new Map()
  // ทดสอบกรณีขัดข้อง: status ให้ตอบรหัสนี้โดยไม่บันทึก, delayMs หน่วงหลังบันทึกแล้ว, change แก้ใบรับก่อนตอบ
  const control = { status: null, delayMs: 0, change: null }

  const receiptOf = ({ id, checksum, status, pack, errors, committedAt }) => ({
    import_batch_id: id, status, accepted_count: pack.records.length - errors.length, rejected_count: errors.length, checksum, committed_at: committedAt, errors,
  })

  function submit(pack) {
    const problem = envelopeProblem(pack)
    if (problem) return [422, { code: 'VALIDATION_ERROR', message: 'Invalid envelope', request_id: randomUUID(), errors: [{ row: 0, field: problem, message: 'รูปแบบไม่ถูกต้อง' }] }]
    const checksum = checksumOf(pack)
    const known = [...batches.values()].find((batch) => batch.pack.batch_id === pack.batch_id)
    if (known) {
      return known.checksum === checksum ? [200, receiptOf(known)]
        : [409, { code: 'BATCH_CONFLICT', message: 'Same identity with different payload', request_id: randomUUID() }]
    }
    const committed = [...batches.values()].filter((batch) => batch.status === 'committed').flatMap((batch) => batch.pack.records)
    const errors = pack.records.flatMap((record, index) => {
      const field = recordProblem(record)
      if (field) return [{ row: index + 1, field, message: 'ข้อมูลไม่ถูกต้อง' }]
      const same = committed.find((item) => item.source_record_id === record.source_record_id && item.source_record_version === record.source_record_version)
      return same && checksumOf(same) !== checksumOf(record) ? [{ row: index + 1, field: 'source_record_version', message: 'รุ่นเดิมแต่ข้อมูลต่างกัน' }] : []
    })
    const batch = { id: randomUUID(), checksum, pack, errors, status: 'preview', committedAt: null, receivedAt: new Date().toISOString() }
    batches.set(batch.id, batch)
    return [201, receiptOf(batch)]
  }

  // การตัดสินของคนฝั่ง P1P2
  function decide(id, status) {
    const batch = batches.get(id)
    if (!batch || batch.status !== 'preview' || (status === 'committed' && batch.errors.length > 0)) return false
    batch.status = status
    if (status === 'committed') batch.committedAt = new Date().toISOString()
    return true
  }

  const server = createServer(async (request, response) => {
    const send = (status, value) => response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(value))
    const refuse = (status, code) => send(status, { code, message: code, request_id: randomUUID() })
    try {
      const { pathname } = new URL(request.url, 'http://simulator')
      const chunks = []
      let size = 0
      for await (const chunk of request) {
        size += chunk.length
        if (size > MAX_BYTES) return refuse(413, 'TOO_LARGE')
        chunks.push(chunk)
      }
      const readBody = () => JSON.parse(Buffer.concat(chunks).toString('utf8'))

      if (pathname.startsWith('/api/v1/import-batches')) {
        if (request.headers['x-api-key'] !== apiKey) return refuse(401, 'INVALID_API_KEY')
        if (!scopes.includes('imports:preview:IF03')) return refuse(403, 'SCOPE_REQUIRED')
        if (control.status) return refuse(control.status, 'SIMULATED')
        let answer
        if (request.method === 'POST' && pathname === '/api/v1/import-batches') answer = submit(readBody())
        else {
          const batch = request.method === 'GET' ? batches.get(decodeURIComponent(pathname.slice('/api/v1/import-batches/'.length))) : null
          if (!batch) return refuse(404, 'NOT_FOUND')
          answer = [200, receiptOf(batch)]
        }
        if (control.delayMs) await delay(control.delayMs)
        return send(answer[0], control.change && answer[0] < 300 ? control.change(answer[1]) : answer[1])
      }

      if (request.method === 'GET' && pathname === '/') {
        const page = await readFile(new URL('./inbox.html', import.meta.url))
        return response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }).end(page)
      }
      if (request.method === 'GET' && pathname === '/inbox') {
        return send(200, { down: control.status !== null, batches: [...batches.values()].reverse().map(({ receivedAt, pack, ...batch }) => ({ receivedAt, pack, receipt: receiptOf({ ...batch, pack }) })) })
      }
      if (request.method === 'POST' && pathname === '/inbox/decide') {
        const { id, status } = readBody()
        return send(['committed', 'rejected'].includes(status) && decide(id, status) ? 200 : 400, {})
      }
      if (request.method === 'POST' && pathname === '/inbox/down') {
        control.status = readBody().down === true ? 503 : null
        return send(200, {})
      }
      return send(404, {})
    } catch {
      return send(400, {})
    }
  })

  return {
    control, decide, batches,
    async listen(port = 0) {
      server.listen(port, '127.0.0.1')
      await once(server, 'listening')
      server.unref()
      return `http://127.0.0.1:${server.address().port}`
    },
    close: () => { server.closeAllConnections(); server.close() },
  }
}
