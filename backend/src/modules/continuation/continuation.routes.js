import { Router } from 'express'
import { createRequireOrigin } from '../../middleware/origin.middleware.js'
import { createRequireCsrf } from '../auth/csrf.middleware.js'
import { createRequireRoles } from '../authorization/authorization.middleware.js'
import { isUuid, readText, sendError } from '../courses/course-http.js'
import { readReportCursor, sendReportPdf } from '../reports/report-http.js'
import { createPdfUpload } from '../project-requests/pdf-upload.js'
import { addAdvisorAssessmentRoutes, addAssessmentFileRoute } from './continuation-assessment.routes.js'

const decisions = new Set(['approved', 'changes_requested', 'withdrawal_recommended'])

function invalid(request, response) {
  return sendError(request, response, 400, 'INVALID_CONTINUATION_REQUEST', 'กรุณาตรวจข้อมูลและไฟล์ PDF ของคำขอ')
}

function writeFailure(request, response, result) {
  if (result === 'not_found') {
    return sendError(request, response, 404, 'CONTINUATION_NOT_FOUND', 'ไม่พบคำขอหรือโครงงานที่เข้าถึงได้')
  }
  if (result === 'conflict') {
    return sendError(request, response, 409, 'CONTINUATION_CHANGED', 'สถานะคำขอเปลี่ยนแล้ว กรุณาโหลดข้อมูลล่าสุด')
  }
  throw new TypeError('Unknown continuation request outcome')
}

const parseSubmission = createPdfUpload({
  readFields(form) {
    const title = readText(form.get('title'), 200)
    const previousRequestId = form.get('previousRequestId')
    return title && (previousRequestId === null || isUuid(previousRequestId))
      ? { title, previousRequestId } : null
  },
  required: ['title'],
  optional: ['previousRequestId'],
  files: ['pdf'],
  invalid,
})

const parseDecision = createPdfUpload({
  readFields(form) {
    const note = readText(form.get('note'), 2000)
    const outcome = form.get('outcome')
    return note && decisions.has(outcome) ? { outcome, note } : null
  },
  required: ['outcome', 'note'],
  files: ['pdf'],
  invalid,
})

function validateId(parameter) {
  return (request, response, next) => isUuid(request.params[parameter]) ? next() : invalid(request, response)
}

export function createContinuationRouter({
  webOrigin, requireSession, authorizationService, sessionService, continuationRepository, role,
}) {
  const router = Router()
  const requireRole = createRequireRoles({ authorizationService, allowedRoles: [role] })
  const requireOrigin = createRequireOrigin({ webOrigin })
  const requireCsrf = createRequireCsrf({ sessionService })
  const projectTarget = validateId('projectId')
  const requestTarget = validateId('requestId')
  router.use(requireSession, requireRole)

  // ที่ปรึกษาใช้คิวประเมินและแบบคำขอของตนเอง ไม่ใช้เส้นทางผลพิจารณาหรือหลักฐานของผู้ดูแล
  if (role === 'advisor') {
    addAdvisorAssessmentRoutes(router, { write: [requireOrigin, requireCsrf], repository: continuationRepository })
    addAssessmentFileRoute(router, { role, repository: continuationRepository })
    return router
  }

  async function list(request, response) {
    const after = readReportCursor(request.query)
    if (after === undefined) return invalid(request, response)
    const page = await continuationRepository.list(request.auth.userId, role, request.params.projectId ?? null, after)
    return page === null ? writeFailure(request, response, 'not_found') : response.json(page)
  }

  if (role === 'student') {
    router.get('/projects/:projectId', projectTarget, list)
    router.post('/projects/:projectId', requireOrigin, requireCsrf, projectTarget, parseSubmission, async (request, response) => {
      const { title, previousRequestId, pdf } = request.body
      const saved = await continuationRepository.submit(request.auth.userId, request.params.projectId, previousRequestId, title, pdf)
      if (saved.result !== 'saved') return writeFailure(request, response, saved.result)
      return response.status(201).json({ requestId: saved.saved_id, versionNumber: saved.saved_version })
    })
  } else {
    router.get('/', list)
    router.post('/:requestId/decision', requireOrigin, requireCsrf, requestTarget, parseDecision, async (request, response) => {
      const { outcome, note, pdf } = request.body
      const result = await continuationRepository.record(request.auth.userId, request.params.requestId, outcome, note, pdf)
      return result === 'saved' ? response.status(204).end() : writeFailure(request, response, result)
    })
    addAssessmentFileRoute(router, { role, repository: continuationRepository })
  }

  // เปิดได้ทุกฉบับในขอบเขต สิทธิ์ตรวจซ้ำใน SQL ทุกครั้ง ชื่อไฟล์ใช้รหัสโครงงาน ฉบับ และชนิดไฟล์ ไม่ใช้ชื่อบุคคล
  router.get('/:requestId/:file', requestTarget, async (request, response) => {
    const { requestId, file } = request.params
    if (file !== 'form' && file !== 'evidence') return invalid(request, response)
    const found = await continuationRepository.getFile(request.auth.userId, role, requestId, file)
    if (found === null) return writeFailure(request, response, 'not_found')
    return sendReportPdf(response, `continuation-${found.projectId}-v${found.versionNumber}-${file}.pdf`, found.pdf)
  })

  return router
}
