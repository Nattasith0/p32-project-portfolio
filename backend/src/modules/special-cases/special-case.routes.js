import { Router } from 'express'
import { createJsonBodyParser } from '../../middleware/json-body.middleware.js'
import { createRequireOrigin } from '../../middleware/origin.middleware.js'
import { createRequireCsrf } from '../auth/csrf.middleware.js'
import { createRequireRoles } from '../authorization/authorization.middleware.js'
import { isUuid, readText, sendError } from '../courses/course-http.js'
import { readCalendarDate } from '../project-requests/calendar-date.js'
import { createPdfUpload } from '../project-requests/pdf-upload.js'
import { readReportCursor, sendReportPdf } from '../reports/report-http.js'

const kinds = new Set(['withdrawal', 'incomplete', 'member_change', 'topic_change', 'other'])
const outcomes = new Set(['approved', 'declined', 'withdrawn'])

function invalid(request, response) {
  return sendError(request, response, 400, 'INVALID_SPECIAL_CASE', 'กรุณาตรวจข้อมูลและเอกสารกรณีพิเศษ')
}

function invalidDecision(request, response) {
  return sendError(request, response, 400, 'INVALID_SPECIAL_CASE', 'กรุณาระบุผลพิจารณา ผู้มีอำนาจ รายละเอียด และแนบหลักฐาน PDF')
}

// FR-14.04: บอกข้อมูลคำร้อง I ที่ต้องแก้ ระบบไม่เติมหรือคำนวณวันให้เอง
const periodMessages = {
  missing_period: 'ผลอนุมัติคำร้อง I ต้องระบุวันเริ่มและวันครบกำหนดตามเอกสารอนุมัติ',
  missing_start: 'กรุณาระบุวันเริ่มตามเอกสารอนุมัติคำร้อง I',
  missing_due: 'กรุณาระบุวันครบกำหนดตามเอกสารอนุมัติคำร้อง I',
  due_before_start: 'วันครบกำหนดต้องไม่อยู่ก่อนวันเริ่ม',
  invalid_period: 'วันเริ่มและวันครบกำหนดต้องเป็นวันที่จริงรูปแบบปี ค.ศ.',
  period_not_allowed: 'วันเริ่มและวันครบกำหนดใช้กับผลอนุมัติคำร้อง I เท่านั้น',
}

function invalidPeriod(request, response, outcome) {
  return sendError(request, response, 400, 'SPECIAL_CASE_PERIOD_INVALID', periodMessages[outcome])
}

function missing(request, response) {
  return sendError(request, response, 404, 'SPECIAL_CASE_NOT_FOUND', 'ไม่พบกรณีพิเศษหรือโครงงานที่คุณมีสิทธิ์เข้าถึง')
}

function finish(request, response, outcome) {
  if (outcome === 'invalid') return invalid(request, response)
  if (Object.hasOwn(periodMessages, outcome)) return invalidPeriod(request, response, outcome)
  if (outcome === 'not_found') return missing(request, response)
  if (outcome === 'conflict') return sendError(request, response, 409, 'SPECIAL_CASE_CONFLICT', 'บันทึกรายการนี้แล้ว กรุณาโหลดข้อมูลล่าสุด')
  if (outcome !== 'saved') throw new TypeError('Unknown special case outcome')
  return response.status(204).end()
}

function target(name) {
  return (request, response, next) => isUuid(request.params[name]) ? next() : invalid(request, response)
}

const parseCase = createPdfUpload({
  readFields(form) {
    const caseId = form.get('caseId')
    const kind = form.get('kind')
    const reason = readText(form.get('reason'), 2000)
    return isUuid(caseId) && kinds.has(kind) && reason ? { caseId, kind, reason } : null
  },
  required: ['caseId', 'kind', 'reason'],
  files: ['pdf'],
  invalid,
})

const parseDecision = createPdfUpload({
  readFields(form) {
    const outcome = form.get('outcome')
    const authority = readText(form.get('authority'), 200)
    const note = readText(form.get('note'), 2000)
    // ช่องว่างถือว่าไม่ได้ระบุ ส่วนค่าที่อ่านเป็นวันที่ไม่ได้แจ้งแยกหลังตรวจไฟล์
    const [start, due] = ['startDate', 'dueDate'].map((name) => form.get(name) || null)
    const [startDate, dueDate] = [start, due].map((value) => value === null ? null : readCalendarDate(value))
    const badDate = (start !== null && !startDate) || (due !== null && !dueDate)
    return outcomes.has(outcome) && authority && note ? { outcome, authority, note, startDate, dueDate, badDate } : null
  },
  required: ['outcome', 'authority', 'note'],
  optional: ['startDate', 'dueDate'],
  files: ['pdf'],
  invalid: invalidDecision,
})

export function createSpecialCaseRouter({ webOrigin, requireSession, authorizationService, sessionService, repository }) {
  const router = Router()
  const guard = (allowedRoles) => createRequireRoles({ authorizationService, allowedRoles })
  const write = [createRequireOrigin({ webOrigin }), createRequireCsrf({ sessionService })]
  const project = target('projectId')
  const item = target('caseId')

  router.use(requireSession, guard(['course_manager', 'advisor', 'examiner']))
  router.get('/projects', async (request, response) => {
    const after = readReportCursor(request.query)
    return after === undefined ? invalid(request, response) : response.json(await repository.listProjects(request.auth.userId, after))
  })
  router.get('/projects/:projectId', project, async (request, response) => {
    const after = readReportCursor(request.query)
    if (after === undefined) return invalid(request, response)
    const result = await repository.list(request.auth.userId, request.params.projectId, after)
    return result === null ? missing(request, response) : response.json(result)
  })
  router.put('/projects/:projectId/recorder', ...write, guard(['course_manager']), project, createJsonBodyParser(), async (request, response) => {
    const { username, ...extra } = request.body ?? {}
    const name = username === null ? null : readText(username, 100)?.toLowerCase()
    if (name === undefined || name === '' || Object.keys(extra).length) return invalid(request, response)
    return finish(request, response, await repository.setRecorder(request.auth.userId, request.params.projectId, name))
  })
  router.post('/projects/:projectId', ...write, project, parseCase, async (request, response) => {
    const result = await repository.create(request.auth.userId, request.params.projectId, request.body)
    if (result !== 'saved' && result !== 'replayed') return finish(request, response, result)
    return response.status(result === 'saved' ? 201 : 200).json({ caseId: request.body.caseId })
  })
  router.post('/:caseId/decision', ...write, item, parseDecision, async (request, response) => {
    if (request.body.badDate) return invalidPeriod(request, response, 'invalid_period')
    return finish(request, response, await repository.decide(request.auth.userId, request.params.caseId, request.body))
  })
  router.get('/:caseId/pdf/:kind', item, async (request, response) => {
    const { caseId, kind } = request.params
    if (kind !== 'case' && kind !== 'decision') return invalid(request, response)
    const pdf = await repository.getPdf(request.auth.userId, caseId, kind === 'decision')
    return pdf === null ? missing(request, response) : sendReportPdf(response, `special-case-${kind}.pdf`, pdf)
  })
  return router
}
