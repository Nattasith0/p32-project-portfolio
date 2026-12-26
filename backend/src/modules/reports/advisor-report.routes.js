import { Router } from 'express'
import { createJsonBodyParser } from '../../middleware/json-body.middleware.js'
import { createRequireOrigin } from '../../middleware/origin.middleware.js'
import { createRequireCsrf } from '../auth/csrf.middleware.js'
import { createRequireRoles } from '../authorization/authorization.middleware.js'

import {
  VERSION_PATH, parseReportPdf, readReportQueueQuery, reportNotFound, reportTarget,
  sendReportError, sendReportPdf, validateReportTarget,
} from './report-http.js'
import { addAdvisorExceptionRoutes } from './advisor-exception.routes.js'
import { addSigningRoutes } from '../signature/signing.routes.js'

const APPROVAL_FAILURES = new Map([
  ['reused_document', [409, 'SIGNED_REPORT_ALREADY_USED', 'PDF นี้ใช้รับรองรายงานฉบับอื่นของโครงงานแล้ว']],
  ['not_pending', [409, 'REPORT_NOT_PENDING', 'รายงานรุ่นนี้ไม่อยู่ในคิวตรวจแล้ว']],
  ['unchanged_document', [400, 'SIGNED_REPORT_MATCHES_ORIGINAL', 'กรุณาแนบ PDF ฉบับที่ลงลายเซ็นแล้ว']],
  ['invalid_document', [400, 'INVALID_REPORT_PDF', 'กรุณาส่งไฟล์ PDF ที่ถูกต้อง']],
])

function requireSignatureConfirmation(request, response, next) {
  if (request.headers['x-p32-signed-pdf-confirmed'] !== 'true') {
    return sendReportError(request, response, 400, 'SIGNED_REPORT_CONFIRMATION_REQUIRED', 'กรุณายืนยันว่าลงลายเซ็นใน PDF ฉบับนี้แล้ว')
  }
  return next()
}

export function createAdvisorReportRouter({
  webOrigin, requireSession, authorizationService, sessionService, authService, limitPasswordAttempts, advisorReportRepository,
}) {
  const router = Router()
  const requireOrigin = createRequireOrigin({ webOrigin })
  const requireAdvisor = createRequireRoles({ authorizationService, allowedRoles: ['advisor'] })
  const requireCsrf = createRequireCsrf({ sessionService })
  const parseJson = createJsonBodyParser()
  router.use(requireOrigin, requireSession, requireAdvisor)

  addAdvisorExceptionRoutes(router, { requireCsrf, advisorReportRepository })
  addSigningRoutes(router, {
    path: VERSION_PATH, form: 'ENG.P.01', validateTarget: validateReportTarget, requireMutation: [requireCsrf],
    authService, limitPasswordAttempts, readTarget: reportTarget,
    getMaterial: advisorReportRepository.getSigningMaterial, approve: advisorReportRepository.approveWithSignature,
    failures: {
      not_found: [404, 'REPORT_NOT_FOUND', 'ไม่พบรายงานที่เปิดได้'],
      not_pending: APPROVAL_FAILURES.get('not_pending'),
    },
  })

  router.get('/', async (request, response) => {
    const query = readReportQueueQuery(request.query)
    if (query === undefined) {
      return sendReportError(request, response, 400, 'INVALID_REPORT_CURSOR', 'รอบรายงานหรือตัวชี้หน้าไม่ถูกต้อง')
    }
    const queue = await advisorReportRepository.listPending({
      userId: request.auth.userId,
      ...query,
    })
    return response.json(queue)
  })

  router.get(`${VERSION_PATH}/pdf`, validateReportTarget, async (request, response) => {
    const pdf = await advisorReportRepository.getPdf(reportTarget(request))
    if (pdf === null) return reportNotFound(request, response)

    return sendReportPdf(response, 'report.pdf', pdf)
  })

  router.post(
    `${VERSION_PATH}/request-changes`,
    requireCsrf,
    validateReportTarget,
    parseJson,
    async (request, response) => {
      const body = request.body
      const feedback = typeof body?.feedback === 'string' ? body.feedback.trim() : ''
      if (!feedback || !feedback.isWellFormed() || feedback.includes('\0') ||
          [...feedback].length > 2000 || Object.keys(body).length !== 1) {
        return sendReportError(request, response, 400, 'INVALID_REPORT_FEEDBACK', 'กรุณากรอกข้อเสนอแนะ 1–2,000 ตัวอักษร')
      }

      const outcome = await advisorReportRepository.returnForChanges({ ...reportTarget(request), feedback })
      if (outcome === 'returned') return response.status(204).end()
      if (outcome === 'not_found') return reportNotFound(request, response)
      if (outcome === 'not_pending') {
        return sendReportError(request, response, 409, 'REPORT_NOT_PENDING', 'รายงานรุ่นนี้ไม่อยู่ในคิวตรวจแล้ว')
      }
      if (outcome === 'invalid_feedback') {
        return sendReportError(request, response, 400, 'INVALID_REPORT_FEEDBACK', 'กรุณากรอกข้อเสนอแนะ 1–2,000 ตัวอักษร')
      }
      throw new TypeError('Invalid advisor report outcome')
    },
  )


  router.post(
    `${VERSION_PATH}/signed-approval`,
    requireCsrf,
    validateReportTarget,
    requireSignatureConfirmation,
    parseReportPdf,
    async (request, response) => {
      const outcome = await advisorReportRepository.approveWithPdf({
        ...reportTarget(request),
        pdf: request.body,
      })
      if (outcome === 'approved') return response.status(204).end()
      if (outcome === 'not_found') return reportNotFound(request, response)
      const failure = APPROVAL_FAILURES.get(outcome)
      if (failure) return sendReportError(request, response, ...failure)
      throw new TypeError('Invalid signed report approval outcome')
    },
  )

  return router
}
