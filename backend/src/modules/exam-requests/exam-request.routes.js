import { Router } from 'express'
import { createJsonBodyParser } from '../../middleware/json-body.middleware.js'
import { createRequireOrigin } from '../../middleware/origin.middleware.js'
import { createRequireCsrf } from '../auth/csrf.middleware.js'
import { createRequireRoles } from '../authorization/authorization.middleware.js'
import { isUuid, readText, sendError } from '../courses/course-http.js'
import { readReportCursor, sendReportPdf } from '../reports/report-http.js'
import { createPdfUpload } from '../project-requests/pdf-upload.js'
import { addSigningRoutes } from '../signature/signing.routes.js'

const files = ['form', 'manuscript', 'supporting']
const downloadKinds = {
  student: [...files, 'certification', 'evidence'],
  advisor: [...files, 'certification'],
  course_manager: [...files, 'certification', 'evidence'],
}
const similarityOutcomes = new Set(['acceptable', 'revision_required'])
const PERCENT_PATTERN = /^(?:100(?:\.0{1,2})?|[1-9]?\d(?:\.\d{1,2})?)$/
const COUNT_PATTERN = /^(?:0|[1-9]\d{0,5})$/
const SEQUENCE_PATTERN = /^[1-9]\d{0,5}$/
const documentOutcomes = new Set(['documents_complete', 'changes_requested'])
const eligibilityOutcomes = new Set(['eligible', 'ineligible'])

function invalid(request, response) {
  return sendError(request, response, 400, 'INVALID_EXAM_REQUEST', 'กรุณากรอกชื่อโครงงานและแนบ PDF ให้ครบสามประเภท')
}

function notFound(request, response) {
  return sendError(request, response, 404, 'EXAM_REQUEST_NOT_FOUND', 'ไม่พบโครงงานหรือเอกสารที่เข้าถึงได้')
}

function validateProject(request, response, next) {
  return isUuid(request.params.projectId) ? next() : invalid(request, response)
}

function invalidReview(request, response) {
  return sendError(request, response, 400, 'INVALID_EXAM_REVIEW', 'กรุณาตรวจข้อมูลผลพิจารณาและหลักฐาน')
}

function validateRequest(request, response, next) {
  return isUuid(request.params.requestId) ? next() : invalidReview(request, response)
}

function invalidCertification(request, response) {
  return sendError(request, response, 400, 'INVALID_EXAM_CERTIFICATION',
    'กรุณายืนยันและแนบ PDF ที่ลงนามเมื่อรับรอง หรือกรอกข้อเสนอแนะเมื่อส่งกลับ (ไม่เกิน 2,000 ตัวอักษร)')
}

function invalidSimilarity(request, response) {
  return sendError(request, response, 400, 'INVALID_EXAM_SIMILARITY', 'กรุณาตรวจผลตรวจความซ้ำ ผู้พิจารณา รายละเอียด และไฟล์หลักฐาน')
}

// หมายเหตุตอนรับรองเว้นว่างได้ ส่วนค่าอื่นต้องเป็นข้อความที่ถูกต้องไม่เกินเพดาน
function readOptionalText(value, limit) {
  return typeof value === 'string' && value.trim() === '' ? '' : readText(value, limit)
}

// FR-07.04: การรับรองต้องยืนยันว่าไฟล์ลงนามตรงกับคำขอฉบับที่ตรวจ ส่วนวิธีเซ็นไม่ถูกบังคับ
const parseCertification = createPdfUpload({
  readFields(form) {
    const note = readOptionalText(form.get('note'), 2000)
    return form.get('confirmed') === 'true' && note !== null ? { note } : null
  },
  required: ['confirmed', 'note'],
  files: ['signed'],
  invalid: invalidCertification,
})

const parseSimilarity = createPdfUpload({
  readFields(form) {
    const previous = form.get('previous')
    const percent = form.get('similarityPercent')
    const outcome = form.get('outcome')
    const considerer = readText(form.get('considerer'), 200)
    const note = readText(form.get('note'), 2000)
    return COUNT_PATTERN.test(previous) && PERCENT_PATTERN.test(percent) && similarityOutcomes.has(outcome) && considerer && note
      ? { previous: Number(previous), similarityPercent: percent, outcome, considerer, note }
      : null
  },
  required: ['previous', 'similarityPercent', 'outcome', 'considerer', 'note'],
  files: ['report'],
  invalid: invalidSimilarity,
})

function readAdvisorQuery(query) {
  const { view = 'pending', ...rest } = query
  const after = readReportCursor(rest)
  return (view === 'pending' || view === 'all') && after !== undefined ? { pendingOnly: view === 'pending', after } : null
}

const parseDecision = createPdfUpload({
  readFields(form) {
    const outcome = form.get('outcome')
    const note = readText(form.get('note'), 2000)
    const authority = readText(form.get('authority'), 200)
    return eligibilityOutcomes.has(outcome) && note && authority ? { outcome, note, authority } : null
  },
  required: ['outcome', 'note', 'authority'],
  files: ['evidence'],
  invalid: invalidReview,
})

const parseSubmission = createPdfUpload({
  readFields(form) {
    const title = readText(form.get('title'), 200)
    return title === null ? null : { title }
  },
  required: ['title'],
  files,
  invalid,
})

export function createExamRequestRouter({
  webOrigin, requireSession, authorizationService, sessionService, examRequestRepository, role, authService, limitPasswordAttempts,
}) {
  const router = Router()
  const requireRole = createRequireRoles({ authorizationService, allowedRoles: [role] })
  const requireOrigin = createRequireOrigin({ webOrigin })
  const requireCsrf = createRequireCsrf({ sessionService })
  router.use(requireSession, requireRole)

  function finishReview(request, response, result) {
    if (result === 'not_found') return notFound(request, response)
    if (result === 'reused_document') {
      return sendError(request, response, 409, 'SIGNED_DOCUMENT_ALREADY_USED', 'PDF นี้ใช้รับรองคำขอฉบับอื่นของโครงงานแล้ว')
    }
    if (result === 'similarity_required') {
      return sendError(request, response, 409, 'EXAM_SIMILARITY_REQUIRED',
        'ต้องบันทึกผลและหลักฐานตรวจความซ้ำจากภายนอกของร่างเล่มฉบับนี้ก่อนบันทึกมีสิทธิ์สอบ')
    }
    if (result === 'conflict') {
      return sendError(request, response, 409, 'EXAM_REVIEW_CONFLICT', 'สถานะคำขอเปลี่ยนแล้ว กรุณาโหลดข้อมูลล่าสุด')
    }
    if (result !== 'saved') throw new TypeError('Unknown exam review outcome')
    return response.status(204).end()
  }

  async function list(request, response) {
    const cursor = readReportCursor(request.query)
    if (cursor === undefined) return invalid(request, response)
    const page = await examRequestRepository.list(request.auth.userId, role, request.params.projectId ?? null, cursor)
    return page === null ? notFound(request, response) : response.json(page)
  }

  if (role === 'advisor') {
    router.get('/', async (request, response) => {
      const query = readAdvisorQuery(request.query)
      if (query === null) return invalid(request, response)
      return response.json(await examRequestRepository.listForAdvisor(request.auth.userId, query.pendingOnly, query.after))
    })
    router.post('/:requestId/certification', requireOrigin, requireCsrf, validateRequest, parseCertification,
      async (request, response) => {
        const result = await examRequestRepository.recordAdvisorReview(
          request.auth.userId, request.params.requestId, { outcome: 'certified', ...request.body },
        )
        return finishReview(request, response, result)
      })
    // CFR-07: ทางเลือกแทนการแนบ PDF ที่เซ็นเอง ลงใน ENG.P.03 ซึ่งเป็นไฟล์แบบขอสอบของคำขอ
    addSigningRoutes(router, {
      path: '/:requestId', form: 'ENG.P.03', validateTarget: validateRequest, requireMutation: [requireOrigin, requireCsrf],
      authService, limitPasswordAttempts,
      readTarget: (request) => ({ userId: request.auth.userId, requestId: request.params.requestId }),
      getMaterial: examRequestRepository.getSigningMaterial, approve: examRequestRepository.certifyWithSignature,
      failures: {
        not_found: [404, 'EXAM_REQUEST_NOT_FOUND', 'ไม่พบโครงงานหรือเอกสารที่เข้าถึงได้'],
        not_pending: [409, 'EXAM_REVIEW_CONFLICT', 'สถานะคำขอเปลี่ยนแล้ว กรุณาโหลดข้อมูลล่าสุด'],
      },
    })
    router.post('/:requestId/return', requireOrigin, requireCsrf, validateRequest, createJsonBodyParser(),
      async (request, response) => {
        const { note: rawNote, ...extra } = request.body ?? {}
        const note = readText(rawNote, 2000)
        if (note === null || Object.keys(extra).length) return invalidCertification(request, response)
        const result = await examRequestRepository.recordAdvisorReview(
          request.auth.userId, request.params.requestId, { outcome: 'changes_requested', note },
        )
        return finishReview(request, response, result)
      })
  } else if (role === 'student') {
    router.get('/projects/:projectId', validateProject, list)
    router.post('/projects/:projectId', requireOrigin, requireCsrf,
      validateProject, parseSubmission, async (request, response) => {
        const saved = await examRequestRepository.submit(request.auth.userId, request.params.projectId, request.body)
        if (saved.outcome === 'not_found') return notFound(request, response)
        if (saved.outcome === 'conflict') {
          return sendError(request, response, 409, 'EXAM_REQUEST_EXISTS', 'โครงงานนี้ยื่นคำขอสอบแล้ว กรุณาโหลดข้อมูลล่าสุด')
        }
        if (saved.outcome !== 'saved') throw new TypeError('Unknown exam request outcome')
        return response.status(201).json({ requestId: saved.saved_id, versionNumber: 1 })
      })
    router.post('/projects/:projectId/revisions/:requestId', requireOrigin, requireCsrf, validateProject,
      validateRequest, parseSubmission, async (request, response) => {
        const saved = await examRequestRepository.revise(
          request.auth.userId, request.params.projectId, request.params.requestId, request.body,
        )
        if (saved.outcome !== 'saved') return finishReview(request, response, saved.outcome)
        return response.status(201).json({ requestId: saved.saved_id, versionNumber: saved.saved_version })
      })
  } else {
    router.get('/', list)
    router.post('/:requestId/document-review', requireOrigin, requireCsrf, validateRequest, createJsonBodyParser(),
      async (request, response) => {
        const { outcome, note: rawNote, ...extra } = request.body ?? {}
        const note = readText(rawNote, 2000)
        if (!documentOutcomes.has(outcome) || note === null || Object.keys(extra).length) return invalidReview(request, response)
        const result = await examRequestRepository.recordDocuments(request.auth.userId, request.params.requestId, { outcome, note })
        return finishReview(request, response, result)
      })
    router.post('/:requestId/eligibility', requireOrigin, requireCsrf, validateRequest, parseDecision,
      async (request, response) => {
        const result = await examRequestRepository.recordEligibility(request.auth.userId, request.params.requestId, request.body)
        return finishReview(request, response, result)
      })
    router.post('/:requestId/similarity-checks', requireOrigin, requireCsrf, validateRequest, parseSimilarity,
      async (request, response) => {
        const result = await examRequestRepository.recordSimilarity(request.auth.userId, request.params.requestId, request.body)
        return finishReview(request, response, result)
      })
    router.get('/:requestId/similarity-checks/:sequence', async (request, response) => {
      const { requestId, sequence } = request.params
      if (!isUuid(requestId) || !SEQUENCE_PATTERN.test(sequence)) return invalid(request, response)
      const found = await examRequestRepository.getSimilarityReport(request.auth.userId, role, requestId, Number(sequence))
      if (found === null) return notFound(request, response)
      return sendReportPdf(response, `exam-request-${found.projectId}-v${found.versionNumber}-similarity-${Number(sequence)}.pdf`, found.pdf)
    })
  }

  // เปิดได้ทุกฉบับในขอบเขต สิทธิ์ตรวจซ้ำใน SQL ทุกครั้ง ชื่อไฟล์ใช้รหัสโครงงาน ฉบับ และชนิดไฟล์ ไม่ใช้ชื่อบุคคล
  router.get('/:requestId/:file', async (request, response) => {
    const { requestId, file } = request.params
    if (!isUuid(requestId) || !downloadKinds[role].includes(file)) return invalid(request, response)
    const found = await examRequestRepository.getFile(request.auth.userId, role, requestId, file)
    if (found === null) return notFound(request, response)
    return sendReportPdf(response, `exam-request-${found.projectId}-v${found.versionNumber}-${file}.pdf`, found.pdf)
  })

  return router
}
