import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { createJsonBodyParser } from '../../middleware/json-body.middleware.js'
import { isUuid, sendError } from '../courses/course-http.js'
import { digestJson } from '../imports/import-digest.js'
import { describeImportIssue, readImportPack } from '../imports/import-pack.js'
import { hashPartnerKey, isPartnerKey } from './partner-key.js'

// เอกสารกลางกำหนดไม่เกิน 10 MB
export const MAX_RECEIVED_BYTES = 10 * 1024 * 1024
const MAX_ERRORS = 100

const FAILURES = {
  unauthenticated: [401, 'INVALID_API_KEY', 'API key ไม่ถูกต้อง หมดอายุ หรือถูกเพิกถอน'],
  forbidden: [403, 'SCOPE_REQUIRED', 'API key นี้ไม่มีสิทธิ์กับ interface_id หรือ source_system ในแพ็ก'],
  not_found: [404, 'IMPORT_BATCH_NOT_FOUND', 'ไม่พบแพ็กนี้ในรายการที่ระบบของคุณส่ง'],
  conflict: [409, 'BATCH_CONFLICT', 'batch_id นี้เคยรับแล้วแต่เนื้อหาต่างกัน ให้ออกแพ็กใหม่ด้วยรหัสใหม่'],
  full: [429, 'TOO_MANY_WAITING', 'มีแพ็กรอตรวจครบ 100 ชุดแล้ว ให้รอผู้ดูแลตรวจก่อนส่งเพิ่ม'],
  busy: [503, 'IMPORT_BUSY', 'กำลังนำเข้าแพ็กอื่นอยู่ ให้ส่งแพ็กเดิมอีกครั้ง'],
}
const fail = (request, response, outcome) => {
  if (!Object.hasOwn(FAILURES, outcome)) throw new TypeError('Unknown partner outcome')
  return sendError(request, response, ...FAILURES[outcome])
}

const refusePack = (request, response, errors) => response.status(422).json({
  code: 'VALIDATION_ERROR', message: 'แพ็กไม่ผ่านการตรวจ ยังไม่ถูกบันทึก', request_id: request.requestId, errors: errors.slice(0, MAX_ERRORS),
})

// CFR-01.02–01.04 รับแพ็กจากระบบเพื่อนตามร่าง API กลาง ใช้กุญแจเท่านั้น ไม่ใช้ session ของผู้ใช้
export function createImportBatchRouter({ repository }) {
  const router = Router()

  router.use((_request, response, next) => { response.set('Cache-Control', 'no-store'); next() })
  // นับเฉพาะครั้งที่กุญแจไม่ผ่าน การส่งปกติไม่ถูกจำกัด
  router.use(rateLimit({
    windowMs: 5 * 60 * 1000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false,
    skipSuccessfulRequests: true, requestWasSuccessful: (_request, response) => response.statusCode !== 401,
    handler: (request, response) => sendError(request, response, 429, 'TOO_MANY_ATTEMPTS', 'ใช้ API key ไม่ถูกต้องหลายครั้ง กรุณารอแล้วลองใหม่'),
  }))
  // ตรวจกุญแจก่อนอ่านเนื้อหา คนที่ไม่มีกุญแจจึงส่งไฟล์ใหญ่มาให้ระบบอ่านไม่ได้
  router.use(async (request, response, next) => {
    const key = request.get('X-API-Key')
    const partner = isPartnerKey(key) ? await repository.authenticate(hashPartnerKey(key)) : null
    if (!partner) return fail(request, response, 'unauthenticated')
    request.partner = partner
    return next()
  })

  router.post('/', createJsonBodyParser(MAX_RECEIVED_BYTES), async (request, response) => {
    const pack = request.body
    const { system, interfaces, keyId } = request.partner
    if (['IF01', 'IF02'].includes(pack?.interface_id) && (!interfaces.includes(pack.interface_id) || pack.source_system !== system)) {
      return fail(request, response, 'forbidden')
    }
    // interface_id ที่ไม่รู้จักให้ตัวตรวจซองเป็นผู้แจ้ง
    const read = readImportPack(pack, interfaces.includes(pack?.interface_id) ? pack.interface_id : interfaces[0])
    if (read.problem) return refusePack(request, response, [{ row: 0, field: /^[a-z_]+/.exec(read.problem)?.[0] ?? '', message: read.problem }])
    const errors = read.rows.flatMap((row, index) => row.issues.map((code) => ({ row: index + 1, ...describeImportIssue(code) })))
    if (errors.length > 0) return refusePack(request, response, errors)

    let result
    try {
      result = await repository.receive(keyId, read, digestJson(pack))
    } catch (error) {
      if (error?.code !== '55P03') throw error
      return fail(request, response, 'busy')
    }
    if (result.outcome !== 'created' && result.outcome !== 'known') return fail(request, response, result.outcome)
    return response.status(result.outcome === 'created' ? 201 : 200).json(result.receipt)
  })

  router.get('/:receivedId', async (request, response) => {
    const { receivedId } = request.params
    const receipt = isUuid(receivedId) ? await repository.receipt(request.partner.keyId, receivedId) : null
    return receipt ? response.json(receipt) : fail(request, response, 'not_found')
  })

  return router
}
