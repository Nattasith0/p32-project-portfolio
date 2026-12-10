import { Router } from 'express'
import { createJsonBodyParser } from '../../middleware/json-body.middleware.js'
import { createRequireOrigin } from '../../middleware/origin.middleware.js'
import { createRequireCsrf } from '../auth/csrf.middleware.js'
import { createRequireRoles } from '../authorization/authorization.middleware.js'
import { isUuid, sendError } from './course-http.js'
import { readWindowTime } from './report-window-time.js'

const FAILURES = new Map([
  ['invalid_order', [400, 'REPORT_WINDOW_ORDER', 'เวลาปิดต้องอยู่หลังเวลาเปิด']],
  ['conflict', [409, 'REPORT_WINDOW_CHANGED', 'ช่วงรับเปลี่ยนแปลงแล้ว กรุณาโหลดข้อมูลล่าสุด']],
  ['already_closed', [409, 'REPORT_WINDOW_ALREADY_CLOSED', 'ช่วงรับนี้ปิดแล้ว จึงแก้เวลาไม่ได้']],
  ['sequence_conflict', [409, 'REPORT_WINDOW_SEQUENCE', 'ช่วงรับต้องเรียงรอบ 1 → 2 → 3 และไม่ซ้อนกัน รอบถัดไปเปิดได้ตั้งแต่เวลาปิดของรอบก่อน']],
  ['close_in_past', [409, 'REPORT_WINDOW_CLOSE_IN_PAST', 'เวลาปิดต้องยังมาไม่ถึง']],
])

function invalid(request, response) {
  return sendError(request, response, 400, 'INVALID_REPORT_WINDOW', 'กรุณาระบุรอบ 1–3 และวันเวลาเปิดและปิดให้ครบถูกต้อง')
}

function notFound(request, response) {
  return sendError(request, response, 404, 'COURSE_REPORT_WINDOW_NOT_FOUND', 'ไม่พบรายวิชาที่เข้าถึงได้')
}

function readInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== 3) return null
  const opensAt = readWindowTime(body.opensAt)
  const closesAt = readWindowTime(body.closesAt)
  const { revision } = body
  if (!opensAt || !closesAt || !Number.isInteger(revision) || revision < 0 || revision >= 2147483647) return null
  return { opensAt, closesAt, revision }
}

export function createReportWindowRouter({
  webOrigin, requireSession, authorizationService, sessionService, reportWindowRepository,
}) {
  const router = Router({ mergeParams: true })
  const requireManager = createRequireRoles({ authorizationService, allowedRoles: ['course_manager'] })

  router.use(requireSession)
  router.get('/', async (request, response) => {
    if (!isUuid(request.params.offeringId)) return invalid(request, response)
    const page = await reportWindowRepository.list(request.auth.userId, request.params.offeringId)
    if (page === null) return notFound(request, response)
    response.set('Cache-Control', 'no-store')
    return response.json(page)
  })

  router.put('/:roundNumber', createRequireOrigin({ webOrigin }), requireManager, createRequireCsrf({ sessionService }),
    createJsonBodyParser(), async (request, response) => {
      const { offeringId, roundNumber } = request.params
      const input = readInput(request.body)
      if (!isUuid(offeringId) || !['1', '2', '3'].includes(roundNumber) || !input) return invalid(request, response)

      const result = await reportWindowRepository.write({
        actorId: request.auth.userId, offeringId, roundNumber: Number(roundNumber), ...input,
      })
      if (result.outcome === 'saved') return response.json({ roundNumber: Number(roundNumber), revision: result.revision })
      if (result.outcome === 'invalid') return invalid(request, response)
      if (result.outcome === 'not_found') return notFound(request, response)
      const failure = FAILURES.get(result.outcome)
      if (!failure) throw new TypeError('Invalid report window outcome')
      return sendError(request, response, ...failure)
    })

  return router
}
