import { Router } from 'express'
import { createJsonBodyParser } from '../../middleware/json-body.middleware.js'
import { createRequireOrigin } from '../../middleware/origin.middleware.js'
import { createRequireCsrf } from '../auth/csrf.middleware.js'
import { createRequireRoles } from '../authorization/authorization.middleware.js'
import { sendPrivateFile } from '../project-requests/private-file.js'
import { writeSubmissionStatusWorkbook } from './report-submission-status.xlsx.js'
import { printReportPolicy, renderReportProgressSummary } from './report-progress-summary.js'
import { writeReportProgressPdf } from './report-progress-summary.pdf.js'
import {
  VERSION_PATH, isReportUuid, readReportQueueQuery, readReportRound, reportNotFound, reportTarget,
  sendReportError, sendReportPdf, validateReportTarget,
} from './report-http.js'

function readExportScope(request) {
  const { offeringId, round } = request.query
  const roundNumber = readReportRound(round)
  if (Object.keys(request.query).length !== 2 || !isReportUuid(offeringId) || roundNumber === undefined) return null
  return { userId: request.auth.userId, offeringId, roundNumber }
}

function exportNotFound(request, response) {
  return sendReportError(request, response, 404, 'REPORT_EXPORT_NOT_FOUND', 'ไม่พบรายวิชาที่คุณรับผิดชอบ')
}

function invalidExport(request, response) {
  return sendReportError(request, response, 400, 'INVALID_REPORT_EXPORT', 'กรุณาเลือกรายวิชาและรอบรายงาน 1–3')
}

export function createCourseManagerReportRouter({
  webOrigin, requireSession, authorizationService, sessionService, courseManagerReportRepository,
}) {
  const router = Router()
  const requireOrigin = createRequireOrigin({ webOrigin })
  const requireCsrf = createRequireCsrf({ sessionService })
  const parseJson = createJsonBodyParser()
  const requireCourseManager = createRequireRoles({ authorizationService, allowedRoles: ['course_manager'] })
  router.use(requireSession, requireCourseManager)

  router.get('/', async (request, response) => {
    const query = readReportQueueQuery(request.query)
    if (query === undefined) {
      return sendReportError(request, response, 400, 'INVALID_REPORT_CURSOR', 'รอบรายงานหรือตัวชี้หน้าไม่ถูกต้อง')
    }
    const queue = await courseManagerReportRepository.listSigned({
      userId: request.auth.userId,
      ...query,
    })
    return response.json(queue)
  })

  router.get('/submission-status.xlsx', async (request, response) => {
    const scope = readExportScope(request)
    if (!scope) return invalidExport(request, response)
    const report = await courseManagerReportRepository.readSubmissionStatus(scope)
    if (report === null) return exportNotFound(request, response)

    const { roundNumber } = scope
    const workbook = await writeSubmissionStatusWorkbook(report, roundNumber)
    return sendPrivateFile(response, {
      filename: 'report-submission-status-round-' + roundNumber + '.xlsx',
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      bytes: workbook,
    })
  })

  function progressSummary(printable) {
    return async (request, response) => {
      const scope = readExportScope(request)
      if (!scope) return invalidExport(request, response)
      const report = await courseManagerReportRepository.readProgressSummary(scope)
      if (report === null) return exportNotFound(request, response)

      const html = await renderReportProgressSummary(report, scope.roundNumber, printable)
      if (printable) {
        response.set({
          'Content-Security-Policy': printReportPolicy,
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'no-referrer',
        })
        return response.type('html').send(html)
      }
      const pdf = await writeReportProgressPdf(html)
      if (!pdf) {
        response.set('Retry-After', '5')
        return sendReportError(request, response, 503, 'REPORT_PDF_BUSY', 'กำลังสร้าง PDF กรุณาลองอีกครั้ง')
      }
      return sendReportPdf(response, 'report-progress-summary-round-' + scope.roundNumber + '.pdf', pdf)
    }
  }

  router.get('/progress-summary.pdf', progressSummary(false))
  router.get('/progress-summary/print', progressSummary(true))

  router.get(`${VERSION_PATH}/pdf`, validateReportTarget, async (request, response) => {
    const pdf = await courseManagerReportRepository.getSignedPdf(reportTarget(request))
    if (pdf === null) return reportNotFound(request, response)
    return sendReportPdf(response, 'signed-report.pdf', pdf)
  })

  router.post(
    `${VERSION_PATH}/review`,
    requireOrigin,
    requireCsrf,
    validateReportTarget,
    parseJson,
    async (request, response) => {
      const body = request.body
      const fields = Object.keys(body ?? {})
      const hasFeedback = Object.hasOwn(body ?? {}, 'feedback')
      const feedback = hasFeedback && typeof body.feedback === 'string' ? body.feedback.trim() : null
      if (!body || Array.isArray(body) || fields.some((field) => field !== 'feedback') ||
          (hasFeedback && (!feedback || !feedback.isWellFormed() ||
            feedback.includes('\0') || [...feedback].length > 2000))) {
        return sendReportError(request, response, 400, 'INVALID_REPORT_FEEDBACK', 'หากระบุข้อเสนอแนะ กรุณากรอก 1–2,000 ตัวอักษร')
      }

      const outcome = await courseManagerReportRepository.recordReview({ ...reportTarget(request), feedback })
      if (outcome === 'reviewed') return response.status(204).end()
      if (outcome === 'not_found') return reportNotFound(request, response)
      if (outcome === 'already_reviewed') {
        return sendReportError(request, response, 409, 'REPORT_ALREADY_REVIEWED', 'บันทึกการตรวจรายงานรุ่นนี้แล้ว')
      }
      if (outcome === 'invalid_feedback') {
        return sendReportError(request, response, 400, 'INVALID_REPORT_FEEDBACK', 'หากระบุข้อเสนอแนะ กรุณากรอก 1–2,000 ตัวอักษร')
      }
      throw new TypeError('Invalid course manager review outcome')
    },
  )

  return router
}
