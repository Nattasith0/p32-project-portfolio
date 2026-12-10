import { createJsonBodyParser } from '../../middleware/json-body.middleware.js'
import { readText } from '../courses/course-http.js'
import { readWindowTime } from '../courses/report-window-time.js'
import { isReportUuid, readReportCursor, readReportRound, reportNotFound, sendReportError } from './report-http.js'

const FAILURES = new Map([
  ['not_available', [409, 'REPORT_EXCEPTION_NOT_AVAILABLE', 'บันทึกข้อยกเว้นได้หลังช่วงรับรอบ 3 ปิดแล้ว']],
  ['not_eligible', [409, 'REPORT_EXCEPTION_NOT_ELIGIBLE', 'รายการนี้ส่งไม่ได้ตามสถานะปัจจุบัน กรุณาโหลดข้อมูลล่าสุด']],
  ['already_granted', [409, 'REPORT_EXCEPTION_EXISTS', 'มีข้อยกเว้นของรายการนี้ที่ยังไม่ถูกใช้แล้ว']],
  ['expiry_in_past', [409, 'REPORT_EXCEPTION_EXPIRY_PAST', 'วันหมดอายุต้องยังมาไม่ถึง']],
  ['already_used', [409, 'REPORT_EXCEPTION_USED', 'ข้อยกเว้นนี้ถูกใช้ส่งรายงานแล้ว']],
  ['already_cancelled', [409, 'REPORT_EXCEPTION_CANCELLED', 'ข้อยกเว้นนี้ถูกยกเลิกแล้ว']],
  ['expired', [409, 'REPORT_EXCEPTION_EXPIRED', 'ข้อยกเว้นนี้หมดอายุแล้ว']],
  ['already_set', [409, 'REPORT_EXCEPTION_EXPIRY_SET', 'ข้อยกเว้นนี้กำหนดวันหมดอายุไว้แล้ว']],
  ['not_decider', [403, 'REPORT_EXCEPTION_NOT_DECIDER', 'ผู้พิจารณาเดิมเท่านั้นที่กำหนดวันหมดอายุได้']],
])

const ITEM_PATH = '/:projectId/report-rounds/:roundNumber/exceptions'

function invalid(request, response) {
  return sendReportError(request, response, 400, 'INVALID_REPORT_EXCEPTION',
    'ระบุฉบับ เหตุผล ขอบเขต และวันหมดอายุให้ครบถูกต้อง ข้อความช่องละไม่เกิน 2,000 ตัวอักษร')
}

function hasKeys(body, count) {
  return Boolean(body) && typeof body === 'object' && !Array.isArray(body) && Object.keys(body).length === count
}

function readException(body) {
  if (!hasKeys(body, 4)) return null
  const reason = readText(body.reason, 2000)
  const scope = readText(body.scope, 2000)
  const expiresAt = readWindowTime(body.expiresAt)
  const { baseVersion } = body
  if (!reason || !scope || !expiresAt || !Number.isInteger(baseVersion) || baseVersion < 0 || baseVersion >= 2147483647) return null
  return { baseVersion, reason, scope, expiresAt }
}

function readCancellation(body) {
  const reason = hasKeys(body, 1) ? readText(body.reason, 2000) : null
  return reason ? { reason } : null
}

function readExpiry(body) {
  const expiresAt = hasKeys(body, 1) ? readWindowTime(body.expiresAt) : null
  return expiresAt ? { expiresAt } : null
}

// ตรวจโครงงานและรอบในพาธ คืน null เมื่อส่งคำตอบผิดพลาดไปแล้ว
function readTarget(request, response) {
  const { projectId, roundNumber, exceptionId } = request.params
  if (!isReportUuid(projectId) || (exceptionId !== undefined && !isReportUuid(exceptionId))) {
    sendReportError(request, response, 400, 'INVALID_PROJECT_ID', 'รหัสโครงงานหรือข้อยกเว้นไม่ถูกต้อง')
    return null
  }
  if (readReportRound(roundNumber) === undefined) {
    sendReportError(request, response, 400, 'INVALID_REPORT_ROUND', 'กรุณาเลือกรอบรายงาน 1–3')
    return null
  }
  return {
    userId: request.auth.userId, projectId: projectId.toLowerCase(), roundNumber: Number(roundNumber),
    ...(exceptionId === undefined ? {} : { exceptionId: exceptionId.toLowerCase() }),
  }
}

// ข้อยกเว้นหลังปิดรับรอบ 3 ของที่ปรึกษา ความเป็นที่ปรึกษาของโครงงาน สถานะฉบับ และสถานะข้อยกเว้นตรวจใน SQL ทุกครั้ง
export function addAdvisorExceptionRoutes(router, { requireCsrf, advisorReportRepository }) {
  const parseJson = createJsonBodyParser()

  router.get('/exceptions', async (request, response) => {
    const afterProjectId = readReportCursor(request.query)
    if (afterProjectId === undefined) {
      return sendReportError(request, response, 400, 'INVALID_REPORT_CURSOR', 'ตัวชี้หน้าโครงงานไม่ถูกต้อง')
    }
    response.set('Cache-Control', 'no-store')
    return response.json(await advisorReportRepository.listExceptions({ userId: request.auth.userId, afterProjectId }))
  })

  function addAction(path, { read, run, done, status }) {
    router.post(path, requireCsrf, parseJson, async (request, response) => {
      const target = readTarget(request, response)
      if (!target) return undefined
      const input = read(request.body)
      if (!input) return invalid(request, response)

      const outcome = await run({ ...target, ...input })
      if (outcome === done) return response.status(status).json({ status: done })
      if (outcome === 'invalid') return invalid(request, response)
      if (outcome === 'not_found') return reportNotFound(request, response)
      const failure = FAILURES.get(outcome)
      if (!failure) throw new TypeError('Invalid report exception outcome')
      return sendReportError(request, response, ...failure)
    })
  }

  addAction(ITEM_PATH, { read: readException, run: advisorReportRepository.grantException, done: 'granted', status: 201 })
  addAction(`${ITEM_PATH}/:exceptionId/cancel`, {
    read: readCancellation, run: advisorReportRepository.cancelException, done: 'cancelled', status: 200,
  })
  addAction(`${ITEM_PATH}/:exceptionId/expiry`, {
    read: readExpiry, run: advisorReportRepository.setExceptionExpiry, done: 'saved', status: 200,
  })
}
