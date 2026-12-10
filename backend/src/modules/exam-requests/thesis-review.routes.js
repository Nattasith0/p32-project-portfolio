import { Router } from 'express'
import { createJsonBodyParser } from '../../middleware/json-body.middleware.js'
import { createRequireOrigin } from '../../middleware/origin.middleware.js'
import { createRequireCsrf } from '../auth/csrf.middleware.js'
import { createRequireRoles } from '../authorization/authorization.middleware.js'
import { isUuid, readText, sendError } from '../courses/course-http.js'
import { createPdfUpload } from '../project-requests/pdf-upload.js'
import { readReportCursor, sendReportPdf } from '../reports/report-http.js'
import { addThesisReceiptRoutes } from './thesis-receipt.routes.js'

const outcomes = new Set(['passed', 'changes_required', 'not_applicable'])

function invalid(request, response) {
  return sendError(request, response, 400, 'INVALID_THESIS_REVIEW', 'กรุณาตรวจข้อมูลเล่มและผลตรวจรายข้อ')
}

function missing(request, response) {
  return sendError(request, response, 404, 'THESIS_NOT_AVAILABLE', 'ไม่พบเล่มที่เข้าถึงได้หรือยังไม่ถึงขั้นตรวจเล่ม')
}

function conflict(request, response) {
  return sendError(request, response, 409, 'THESIS_VERSION_CONFLICT', 'สถานะหรือฉบับเปลี่ยนแล้ว กรุณาโหลดข้อมูลล่าสุด')
}

function readVersion(value) {
  return typeof value === 'string' && /^(0|[1-9]\d{0,9})$/.test(value) && Number(value) < 2147483647
    ? Number(value) : null
}

function validateRequest(request, response, next) {
  return isUuid(request.params.requestId) ? next() : invalid(request, response)
}

const upload = createPdfUpload({
  readFields(form) {
    const previous = readVersion(form.get('previous'))
    return previous === null ? null : { previous }
  },
  required: ['previous'],
  files: ['pdf'],
  invalid,
})

// คืน null เมื่อไม่ได้ส่งรุ่นเช็กลิสต์ และ undefined เมื่อรูปแบบผิดหรือมีคีย์อื่น
function readChecklistRevision(body) {
  const { items, checklistRevision, ...extra } = body ?? {}
  if (Object.keys(extra).length) return undefined
  if (checklistRevision === undefined) return null
  return readText(checklistRevision, 50) ?? undefined
}

function readChecks(body) {
  if (!Array.isArray(body?.items) || body.items.length < 1 || body.items.length > 20) return null
  const items = []
  for (const entry of body.items) {
    if (!entry || Object.keys(entry).some((key) => !['itemNumber', 'outcome', 'note'].includes(key)) ||
        !Number.isInteger(entry.itemNumber) || entry.itemNumber < 1 || entry.itemNumber > 20 ||
        !outcomes.has(entry.outcome)) return null
    const note = entry.note == null || entry.note === '' ? null : readText(entry.note, 500)
    if ((entry.outcome !== 'passed' || (entry.note != null && entry.note !== '')) && !note) return null
    items.push({ itemNumber: entry.itemNumber, outcome: entry.outcome, note })
  }
  return items
}

export function createThesisReviewRouter({ webOrigin, requireSession, authorizationService, sessionService, repository, role }) {
  const router = Router()
  router.use(requireSession, createRequireRoles({ authorizationService, allowedRoles: [role] }))
  const write = [createRequireOrigin({ webOrigin }), createRequireCsrf({ sessionService }), validateRequest]

  if (role !== 'student') {
    router.get('/', async (request, response) => {
      const after = readReportCursor(request.query)
      return after === undefined ? invalid(request, response) : response.json(await repository.list(request.auth.userId, role, after))
    })
  }

  if (role === 'advisor') {
    router.post('/:requestId/versions/:version/review', ...write, createJsonBodyParser(64 * 1024), async (request, response) => {
      const version = readVersion(request.params.version)
      const items = readChecks(request.body)
      const revision = readChecklistRevision(request.body)
      if (!version || !items || revision === undefined) return invalid(request, response)
      const result = await repository.review(request.auth.userId, request.params.requestId, version, items, revision)
      if (result === 'checklist_changed') {
        return sendError(request, response, 409, 'THESIS_CHECKLIST_CHANGED', 'รุ่นเช็กลิสต์เปลี่ยนแล้ว กรุณาโหลดข้อมูลล่าสุดก่อนบันทึกผล')
      }
      if (result === 'invalid') return invalid(request, response)
      if (result === 'not_found') return missing(request, response)
      if (result === 'conflict') return conflict(request, response)
      if (result !== 'saved') throw new TypeError('Unknown thesis review outcome')
      return response.status(204).end()
    })
  }

  if (role === 'course_manager') {
    router.post('/:requestId/versions/:version/binding-decision', ...write, createJsonBodyParser(), async (request, response) => {
      const version = readVersion(request.params.version)
      const { outcome, note: rawNote, ...extra } = request.body ?? {}
      const note = rawNote == null || rawNote === '' ? null : readText(rawNote, 2000)
      if (!version || Object.keys(extra).length || !['approved', 'changes_required'].includes(outcome) ||
          (!note && (outcome === 'changes_required' || (rawNote != null && rawNote !== '')))) {
        return sendError(request, response, 400, 'INVALID_THESIS_BINDING_DECISION', 'กรุณาตรวจผลพิจารณาและเหตุผล')
      }
      const result = await repository.recordBindingDecision(request.auth.userId, request.params.requestId, version, outcome, note)
      if (result === 'invalid') return invalid(request, response)
      if (result === 'not_found') return missing(request, response)
      if (result === 'conflict') return conflict(request, response)
      if (result !== 'saved') throw new TypeError('Unknown thesis binding decision outcome')
      return response.status(204).end()
    })
  }

  if (role === 'student') {
    router.post('/:requestId/versions', ...write, upload, async (request, response) => {
      const version = await repository.submit(request.auth.userId, request.params.requestId, request.body)
      if (version === null) return missing(request, response)
      if (version === 0) return conflict(request, response)
      return response.status(201).json({ version })
    })
  }

  // หลักฐานส่งเล่มเปิดเฉพาะนักศึกษาสมาชิกและผู้ดูแลรายวิชา ที่ปรึกษาไม่มีเส้นทาง
  if (role !== 'advisor') addThesisReceiptRoutes(router, { repository, role, write, readNumber: readVersion, validateRequest })

  router.get('/:requestId', validateRequest, async (request, response) => {
    const { before } = request.query
    const version = before === undefined ? null : readVersion(before)
    if (Object.keys(request.query).some((key) => key !== 'before') || (before !== undefined && !version)) return invalid(request, response)
    const data = await repository.get(request.auth.userId, role, request.params.requestId, version)
    return data === null ? missing(request, response) : response.json(data)
  })

  // สิทธิ์และฉบับที่เปิดได้ตามบทบาทตรวจซ้ำใน SQL ทุกครั้ง ชื่อไฟล์ใช้รหัสคำขอสอบและเลขฉบับ ไม่ใช้ชื่อบุคคล
  router.get('/:requestId/versions/:version/pdf', validateRequest, async (request, response) => {
    const version = readVersion(request.params.version)
    if (!version) return invalid(request, response)
    const requestId = request.params.requestId.toLowerCase()
    const pdf = await repository.getPdf(request.auth.userId, role, requestId, version)
    if (pdf === null) return missing(request, response)
    return sendReportPdf(response, `thesis-${requestId}-v${version}.pdf`, pdf)
  })

  return router
}
