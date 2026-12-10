import { Router } from 'express'
import { createJsonBodyParser } from '../../middleware/json-body.middleware.js'
import { createRequireOrigin } from '../../middleware/origin.middleware.js'
import { createRequireCsrf } from '../auth/csrf.middleware.js'
import { createRequireRoles } from '../authorization/authorization.middleware.js'
import { isUuid, readText, sendError } from '../courses/course-http.js'
import { readCalendarDate } from '../project-requests/calendar-date.js'
import { createPdfUpload } from '../project-requests/pdf-upload.js'
import { readReportCursor, sendReportPdf } from '../reports/report-http.js'

function invalid(request, response) {
  return sendError(request, response, 400, 'INVALID_EXAM_CORRECTION', 'กรุณาตรวจรายการแก้ไขและข้อมูลที่ส่ง')
}

function missing(request, response) {
  return sendError(request, response, 404, 'EXAM_CORRECTION_NOT_FOUND', 'ไม่พบรายการแก้ไขที่เข้าถึงได้')
}

function finish(request, response, result) {
  if (result === 'invalid') return invalid(request, response)
  if (result === 'not_found') return missing(request, response)
  if (result === 'conflict') {
    return sendError(request, response, 409, 'EXAM_CORRECTION_CONFLICT', 'สถานะหรือฉบับเปลี่ยนแล้ว กรุณาโหลดข้อมูลล่าสุด')
  }
  if (result !== 'saved') throw new TypeError('Unknown exam correction outcome')
  return response.status(204).end()
}

function readVersion(value) {
  return typeof value === 'string' && /^(0|[1-9]\d{0,9})$/.test(value) && Number(value) < 2147483647
    ? Number(value) : null
}

function validateRequest(request, response, next) {
  return isUuid(request.params.requestId) ? next() : invalid(request, response)
}

const parseVersion = createPdfUpload({
  readFields(form) {
    const previous = readVersion(form.get('previous'))
    const note = readText(form.get('note'), 2000)
    return previous !== null && note ? { previous, note } : null
  },
  required: ['previous', 'note'],
  files: ['pdf'],
  invalid,
})

function invalidAnnouncement(request, response) {
  return sendError(request, response, 400, 'INVALID_EXAM_ANNOUNCEMENT',
    'กรุณาระบุวันประกาศผลตามเอกสาร (ปี ค.ศ.) หมายเหตุ และหลักฐาน PDF')
}

const parseAnnouncement = createPdfUpload({
  readFields(form) {
    const previous = readVersion(form.get('previous'))
    const announcedOn = readCalendarDate(form.get('announcedOn'))
    const note = readText(form.get('note'), 2000)
    return previous !== null && announcedOn && note ? { previous, announcedOn, note } : null
  },
  required: ['previous', 'announcedOn', 'note'],
  files: ['pdf'],
  invalid: invalidAnnouncement,
})

function readChecks(body) {
  if (!Array.isArray(body?.items) || Object.keys(body).length !== 1 || body.items.length < 1 || body.items.length > 20) return null
  const checks = []
  for (const item of body.items) {
    if (!item || Object.keys(item).some((key) => !['itemNumber', 'outcome', 'note'].includes(key)) ||
        !Number.isInteger(item.itemNumber) || item.itemNumber < 1 || item.itemNumber > 20 ||
        !['accepted', 'changes_required'].includes(item.outcome)) return null
    const note = item.note == null || item.note === '' ? null : readText(item.note, 500)
    if ((item.outcome === 'changes_required' || (item.note != null && item.note !== '')) && !note) return null
    checks.push({ itemNumber: item.itemNumber, outcome: item.outcome, note })
  }
  return checks
}

export function createExamCorrectionRouter({ webOrigin, requireSession, authorizationService, sessionService, repository, role }) {
  const router = Router()
  const allowedRoles = role === 'examiner' ? ['examiner', 'advisor'] : [role]
  router.use(requireSession, createRequireRoles({ authorizationService, allowedRoles }))
  const write = [createRequireOrigin({ webOrigin }), createRequireCsrf({ sessionService }), validateRequest]
  const parseJson = createJsonBodyParser(64 * 1024)

  if (role === 'advisor') {
    router.get('/', async (request, response) => {
      const after = readReportCursor(request.query)
      if (after === undefined) return invalid(request, response)
      return response.json(await repository.listAdvisor(request.auth.userId, after))
    })
    router.post('/:requestId/versions/:version/review', ...write, parseJson, async (request, response) => {
      const version = readVersion(request.params.version)
      const items = readChecks(request.body)
      if (!version || !items) return invalid(request, response)
      return finish(request, response, await repository.review(request.auth.userId, request.params.requestId, version, items))
    })
  }

  if (role === 'course_manager' || role === 'examiner') {
    router.post('/:requestId/items', ...write, parseJson, async (request, response) => {
      const body = request.body
      if (!Array.isArray(body?.items) || Object.keys(body).length !== 1 || body.items.length < 1 || body.items.length > 20) {
        return invalid(request, response)
      }
      const items = body.items.map((item) => readText(item, 500))
      if (items.some((item) => !item)) return invalid(request, response)
      return finish(request, response, await repository.setItems(request.auth.userId, role, request.params.requestId, items))
    })
  }

  if (role === 'course_manager') {
    router.post('/:requestId/announcements', ...write, parseAnnouncement, async (request, response) => {
      const result = await repository.announce(request.auth.userId, request.params.requestId, request.body)
      if (result === 'invalid') return invalidAnnouncement(request, response)
      if (result === 'future') {
        return sendError(request, response, 400, 'EXAM_ANNOUNCEMENT_IN_FUTURE', 'วันประกาศผลต้องไม่อยู่หลังวันนี้ตามเวลาไทย')
      }
      return finish(request, response, result)
    })
    router.get('/:requestId/announcements/:sequence/pdf', validateRequest, async (request, response) => {
      const sequence = readVersion(request.params.sequence)
      if (!sequence) return invalid(request, response)
      const requestId = request.params.requestId.toLowerCase()
      const pdf = await repository.getAnnouncementPdf(request.auth.userId, requestId, sequence)
      if (pdf === null) return missing(request, response)
      return sendReportPdf(response, `exam-announcement-${requestId}-${sequence}.pdf`, pdf)
    })
  }

  if (role === 'student') {
    router.post('/:requestId/versions', ...write, parseVersion, async (request, response) => {
      const version = await repository.submit(request.auth.userId, request.params.requestId, request.body)
      if (version === null) return missing(request, response)
      if (version === 0) return finish(request, response, 'conflict')
      return response.status(201).json({ version })
    })
  }

  router.get('/:requestId', validateRequest, async (request, response) => {
    const { before } = request.query
    const version = before === undefined ? null : readVersion(before)
    if (Object.keys(request.query).some((key) => key !== 'before') || (before !== undefined && !version)) return invalid(request, response)
    const data = await repository.get(request.auth.userId, role, request.params.requestId, version)
    return data === null ? missing(request, response) : response.json(data)
  })

  // สิทธิ์ตรวจซ้ำใน SQL ทุกครั้ง ชื่อไฟล์ใช้รหัสคำขอสอบและเลขฉบับที่ SQL ยืนยันแล้ว ไม่ใช้ชื่อบุคคล
  router.get('/:requestId/versions/:version/pdf', validateRequest, async (request, response) => {
    const version = readVersion(request.params.version)
    if (!version) return invalid(request, response)
    const requestId = request.params.requestId.toLowerCase()
    const pdf = await repository.getPdf(request.auth.userId, role, requestId, version)
    if (pdf === null) return missing(request, response)
    return sendReportPdf(response, `exam-correction-${requestId}-v${version}.pdf`, pdf)
  })

  return router
}
