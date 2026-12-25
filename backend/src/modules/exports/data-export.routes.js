import { Router } from 'express'
import { createJsonBodyParser } from '../../middleware/json-body.middleware.js'
import { createRequireOrigin } from '../../middleware/origin.middleware.js'
import { createRequireCsrf } from '../auth/csrf.middleware.js'
import { createRequireRoles } from '../authorization/authorization.middleware.js'
import { isUuid, sendError } from '../courses/course-http.js'
import { buildIf03Pack, MILESTONES } from './if03-pack.js'
import { verifyReceipt } from './if03-receipt.js'

const FAILURES = {
  invalid: [400, 'INVALID_EXPORT_REQUEST', 'ข้อมูลคำขอส่งออกไม่ถูกต้อง'],
  forbidden: [403, 'FORBIDDEN', 'คุณไม่มีสิทธิ์ดำเนินการนี้'],
  not_found: [404, 'EXPORT_NOT_FOUND', 'ไม่พบแพ็กที่คุณมีสิทธิ์จัดการ'],
  empty: [409, 'EXPORT_EMPTY', 'ยังไม่มีโครงงานที่ส่งได้ โครงงานต้องมีรหัสจาก P3.1 ก่อน'],
  changed: [409, 'EXPORT_CHANGED', 'ข้อมูลเปลี่ยนไปหลังแสดงตัวอย่าง กรุณาตรวจตัวอย่างอีกครั้ง'],
  unchanged: [409, 'EXPORT_UNCHANGED', 'ข้อมูลเหมือนแพ็กล่าสุดทุกโครงงาน ให้ใช้แพ็กเดิม'],
  busy: [409, 'EXPORT_BUSY', 'แพ็กนี้กำลังส่งอยู่ กรุณารอผลสักครู่'],
  closed: [409, 'EXPORT_CLOSED', 'แพ็กนี้มีผลสุดท้ายแล้ว'],
  not_connected: [409, 'EXPORT_NOT_CONNECTED', 'ยังไม่ได้ตั้งค่าการเชื่อมต่อ P1P2 ให้ดาวน์โหลดไฟล์แล้วส่งแทน'],
}

const RECEIPT_PROBLEMS = {
  RECEIPT_INVALID: 'ไฟล์ใบรับผลไม่ครบตามรูปแบบกลาง',
  RECEIPT_WITHOUT_CHECKSUM: 'ใบรับผลไม่มี checksum จึงยืนยันไม่ได้ว่าเป็นของแพ็กนี้ ให้ขอใบใหม่จาก P1P2',
  RECEIPT_MISMATCH: 'ใบรับผลนี้ไม่ใช่ของแพ็กนี้',
}

const fail = (request, response, outcome) => {
  if (!Object.hasOwn(FAILURES, outcome)) throw new TypeError('Unknown export outcome')
  return sendError(request, response, ...FAILURES[outcome])
}

// FR-16.01–16.06: ผู้ดูแลรายวิชาเตรียมแพ็ก IF03 ของรายวิชาที่ดูแล แล้วส่งให้ P1P2 สิทธิ์และขอบเขตตัดสินในฐานข้อมูล
export function createDataExportRouter({ webOrigin, requireSession, authorizationService, sessionService, repository, partner = null }) {
  const router = Router()
  const write = [createRequireOrigin({ webOrigin }), createRequireCsrf({ sessionService })]

  router.use(requireSession, createRequireRoles({ authorizationService, allowedRoles: ['course_manager'] }))
  router.use((_request, response, next) => { response.set('Cache-Control', 'no-store'); next() })
  router.param('exportId', (request, response, next, value) => isUuid(value) ? next() : fail(request, response, 'not_found'))

  router.get('/', async (request, response) =>
    response.json({ ...await repository.overview(request.auth.userId), destination: partner?.mode ?? 'off' }))

  router.get('/preview', async (request, response) => {
    const { courseOfferingId, ...rest } = request.query
    if (!isUuid(courseOfferingId) || Object.keys(rest).length > 0) return fail(request, response, 'invalid')
    const source = await repository.source(request.auth.userId, courseOfferingId)
    if (source.outcome !== 'ready') return fail(request, response, source.outcome)
    return response.json({
      fingerprint: source.fingerprint, milestones: MILESTONES,
      projects: source.projects.map(({ projectId, groupLabel, projectRef, evidence }) => ({
        projectId, groupLabel, projectRef, evidence: evidence.map(({ milestone, version }) => ({ milestone, version })),
      })),
    })
  })

  router.post('/', ...write, createJsonBodyParser(), async (request, response) => {
    const { courseOfferingId, fingerprint } = request.body ?? {}
    if (!isUuid(courseOfferingId) || typeof fingerprint !== 'string' || !/^[0-9a-f]{64}$/.test(fingerprint)) return fail(request, response, 'invalid')
    const source = await repository.source(request.auth.userId, courseOfferingId)
    if (source.outcome !== 'ready') return fail(request, response, source.outcome)
    if (source.fingerprint !== fingerprint) return fail(request, response, 'changed')
    const pack = buildIf03Pack(source)
    if (pack.records.length === 0) return fail(request, response, 'empty')
    const { outcome, exportId } = await repository.save(request.auth.userId, courseOfferingId, fingerprint, pack)
    return outcome === 'saved' ? response.status(201).json({ exportId }) : fail(request, response, outcome)
  })

  router.get('/:exportId/pack', async (request, response) => {
    const found = await repository.read(request.auth.userId, request.params.exportId)
    if (!found) return fail(request, response, 'not_found')
    response.attachment(`${found.batchId}.json`)
    return response.type('application/json').send(found.pack)
  })

  // มีใบรับผลแล้วถามสถานะล่าสุด ยังไม่มีให้ส่งแพ็กเดิมซ้ำ
  router.post('/:exportId/deliver', ...write, async (request, response) => {
    if (!partner) return fail(request, response, 'not_connected')
    const started = await repository.start(request.auth.userId, request.params.exportId, 'api')
    if (started.outcome !== 'started') return fail(request, response, started.outcome)
    const { attemptId, pack: body, checksum, recordCount, importBatchId } = started
    const result = importBatchId === null
      ? await partner.client.submit({ body, checksum, recordCount })
      : await partner.client.check({ checksum, recordCount, importBatchId })
    return response.json({ state: await repository.record(attemptId, result), code: result.code ?? null })
  })

  // ส่งเป็นไฟล์เอง แล้วนำใบรับผลที่ P1P2 ออกให้มาบันทึก ใช้กติกาตรวจเดียวกับ API
  router.post('/:exportId/receipt', ...write, createJsonBodyParser(256 * 1024), async (request, response) => {
    const found = await repository.read(request.auth.userId, request.params.exportId)
    if (!found) return fail(request, response, 'not_found')
    const result = verifyReceipt(request.body?.receipt, found)
    if (result.state === 'unknown') return sendError(request, response, 422, result.code, RECEIPT_PROBLEMS[result.code])
    const started = await repository.start(request.auth.userId, request.params.exportId, 'file')
    if (started.outcome !== 'started') return fail(request, response, started.outcome)
    return response.json({ state: await repository.record(started.attemptId, result), code: null })
  })

  return router
}
