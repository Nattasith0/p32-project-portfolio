import { raw } from 'express'
import { sendPrivateFile } from '../project-requests/private-file.js'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const VERSION_PATTERN = /^[1-9][0-9]{0,9}$/
const PDF_HEADER = /^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/

export const VERSIONS_PATH = '/:projectId/report-rounds/:roundNumber/versions'
export const VERSION_PATH = `${VERSIONS_PATH}/:versionNumber`

export function isReportUuid(value) {
  return typeof value === 'string' && value.length === 36 && UUID_PATTERN.test(value)
}

export function sendReportError(request, response, status, code, message) {
  return response.status(status).json({ code, message, request_id: request.requestId })
}

export function readReportRound(value) {
  if (value === '1' || value === '2' || value === '3') return Number(value)
  return undefined
}

export function readReportQueueQuery(query) {
  if (Object.keys(query).some((key) => key !== 'after' && key !== 'round')) return undefined
  const afterProjectId = readReportCursor({ after: query.after })
  const roundNumber = readReportRound(query.round === undefined ? '1' : query.round)
  return afterProjectId === undefined || roundNumber === undefined ? undefined : { afterProjectId, roundNumber }
}

export function validateReportTarget(request, response, next) {
  const { projectId, roundNumber, versionNumber } = request.params
  if (!isReportUuid(projectId) || readReportRound(roundNumber) === undefined ||
      !VERSION_PATTERN.test(versionNumber) || Number(versionNumber) > 2147483647) {
    return sendReportError(request, response, 400, 'INVALID_REPORT_TARGET', 'รหัสโครงงาน รอบ หรือรุ่นรายงานไม่ถูกต้อง')
  }
  return next()
}

export function reportTarget(request) {
  return {
    userId: request.auth.userId,
    projectId: request.params.projectId.toLowerCase(),
    roundNumber: Number(request.params.roundNumber),
    versionNumber: Number(request.params.versionNumber),
  }
}

export function reportNotFound(request, response) {
  return sendReportError(request, response, 404, 'REPORT_NOT_FOUND', 'ไม่พบรายงานที่เปิดได้')
}

export function readReportCursor(query) {
  const { after } = query
  if (Object.keys(query).some((key) => key !== 'after') || (after !== undefined && !isReportUuid(after))) {
    return undefined
  }
  return after?.toLowerCase() ?? null
}

export function sendReportPdf(response, filename, pdf) {
  return sendPrivateFile(response, { filename, contentType: 'application/pdf', bytes: pdf })
}

export const MAX_REPORT_PDF_BYTES = 5 * 1024 * 1024
const parsePdf = raw({ type: 'application/pdf', limit: MAX_REPORT_PDF_BYTES, inflate: false })

export function isReportPdf(pdf) {
  return Buffer.isBuffer(pdf) && PDF_HEADER.test(pdf.toString('latin1', 0, 9))
}

export function parseReportPdf(request, response, next) {
  if (!request.is('application/pdf')) {
    return sendReportError(request, response, 415, 'UNSUPPORTED_MEDIA_TYPE', 'กรุณาส่งไฟล์ PDF')
  }

  return parsePdf(request, response, (error) => {
    if (error) return next(error)

    const pdf = request.body
    if (!isReportPdf(pdf)) {
      return sendReportError(request, response, 400, 'INVALID_REPORT_PDF', 'กรุณาส่งไฟล์ PDF ที่ถูกต้อง')
    }

    return next()
  })
}
