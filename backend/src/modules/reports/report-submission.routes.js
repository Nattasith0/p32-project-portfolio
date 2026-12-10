import { Router } from 'express'
import { createRequireOrigin } from '../../middleware/origin.middleware.js'
import { createRequireCsrf } from '../auth/csrf.middleware.js'
import { createRequireRoles } from '../authorization/authorization.middleware.js'

import {
  VERSIONS_PATH, VERSION_PATH, isReportUuid, readReportCursor, readReportRound,
  reportNotFound, reportTarget, sendReportError, sendReportPdf, validateReportTarget,
} from './report-http.js'
import { parseStudentReport } from './report-progress.js'

const VERSION_PATTERN = /^[1-9][0-9]{0,9}$/

const FAILURE_RESPONSES = new Map([
  ['invalid_progress', [400, 'INVALID_REPORT_PROGRESS', 'ข้อมูลสำคัญของรายงานไม่ถูกต้อง']],
  ['forbidden', [403, 'FORBIDDEN', 'คุณไม่มีสิทธิ์ดำเนินการนี้']],
  ['advisor_unavailable', [409, 'REPORT_ADVISOR_UNAVAILABLE', 'โครงงานยังไม่มีที่ปรึกษาที่สามารถตรวจรายงานได้']],
  ['already_submitted', [409, 'REPORT_ALREADY_SUBMITTED', 'ส่งรายงานรุ่นแรกของรอบนี้แล้ว']],
  ['invalid_document', [400, 'INVALID_REPORT_PDF', 'กรุณาส่งไฟล์ PDF ที่ถูกต้อง']],
  ['not_found', [404, 'REPORT_NOT_FOUND', 'ไม่พบรายงานที่เปิดได้']],
  ['not_revisable', [409, 'REPORT_NOT_REVISABLE', 'ส่งฉบับแก้ไขได้เฉพาะรุ่นล่าสุดที่ที่ปรึกษาส่งกลับ']],
  ['window_unset', [409, 'REPORT_WINDOW_NOT_SET', 'ยังไม่พร้อมรับ รายวิชายังไม่ได้กำหนดเวลาเปิดและปิดของช่วงรับ']],
  ['window_not_open', [409, 'REPORT_WINDOW_NOT_OPEN', 'ยังไม่ถึงเวลาเปิดรับของรอบนี้']],
  ['window_closed', [409, 'REPORT_WINDOW_CLOSED', 'ปิดรับแล้ว และยังไม่มีช่วงรับของรอบถัดไปที่เปิดอยู่']],
  ['exception_required', [409, 'REPORT_EXCEPTION_REQUIRED', 'ปิดรับทั่วไปหลังรอบ 3 แล้ว ต้องมีข้อยกเว้นจากที่ปรึกษาสำหรับฉบับนี้']],
])

function validateProject(request, response, next) {
  const { projectId, roundNumber } = request.params
  if (!isReportUuid(projectId)) {
    return sendReportError(request, response, 400, 'INVALID_PROJECT_ID', 'รหัสโครงงานไม่ถูกต้อง')
  }

  if (readReportRound(roundNumber) === undefined) {
    return sendReportError(request, response, 400, 'INVALID_REPORT_ROUND', 'กรุณาเลือกรอบรายงาน 1–3')
  }
  return next()
}

function validatePreviousVersion(request, response, next) {
  const { previousVersion } = request.params
  if (!VERSION_PATTERN.test(previousVersion) || Number(previousVersion) >= 2147483647) {
    return sendReportError(request, response, 400, 'INVALID_REPORT_TARGET', 'รุ่นรายงานไม่ถูกต้อง')
  }

  return next()
}

function reportIdentity(request) {
  return {
    userId: request.auth.userId,
    projectId: request.params.projectId.toLowerCase(),
    roundNumber: Number(request.params.roundNumber),
  }
}

function createSubmissionHandler(submit) {
  return async (request, response) => {
    const identity = reportIdentity(request)
    const previousVersion = request.params.previousVersion === undefined ? 0 : Number(request.params.previousVersion)
    const result = await submit({
      ...identity, pdf: request.body, previousVersion,
      ...(request.reportProgress && { progress: request.reportProgress }),
    })

    if (result === 'submitted') {
      return response.status(201).json({
        projectId: identity.projectId,
        roundNumber: identity.roundNumber,
        versionNumber: previousVersion + 1,
        status: 'awaiting_advisor',
      })
    }

    const failure = FAILURE_RESPONSES.get(result)
    if (!failure) throw new TypeError('Invalid report submission outcome')
    return sendReportError(request, response, ...failure)
  }
}

export function createReportSubmissionRouter({
  webOrigin, requireSession, authorizationService, sessionService, reportSubmissionRepository,
}) {
  const {
    submitFirstReport, listProjects, getLatestReport, listHistory, getVersionPdf, submitRevision,
  } = reportSubmissionRepository ?? {}
  if ([submitFirstReport, listProjects, getLatestReport, listHistory, getVersionPdf, submitRevision]
    .some((operation) => typeof operation !== 'function')) {
    throw new TypeError('A report submission repository is required')
  }

  const router = Router()
  const requireOrigin = createRequireOrigin({ webOrigin })
  const requireStudent = createRequireRoles({ authorizationService, allowedRoles: ['student'] })
  const requireCsrf = createRequireCsrf({ sessionService })

  router.get('/', requireSession, requireStudent, async (request, response) => {
    const afterProjectId = readReportCursor(request.query)
    if (afterProjectId === undefined) {
      return sendReportError(request, response, 400, 'INVALID_REPORT_CURSOR', 'ตัวชี้หน้าโครงงานไม่ถูกต้อง')
    }
    return response.json(await listProjects({ userId: request.auth.userId, afterProjectId }))
  })

  router.get(
    `${VERSIONS_PATH}/latest`,
    requireSession, requireStudent, validateProject,
    async (request, response) => {
      const report = await getLatestReport(reportIdentity(request))
      if (report === null) return sendReportError(request, response, ...FAILURE_RESPONSES.get('not_found'))
      return response.json(report)
    },
  )

  router.get(
    `${VERSIONS_PATH}/history`,
    requireSession, requireStudent, validateProject,
    async (request, response) => {
      const { before } = request.query
      if (Object.keys(request.query).some((key) => key !== 'before') ||
          (before !== undefined && (typeof before !== 'string' || !VERSION_PATTERN.test(before) || Number(before) > 2147483647))) {
        return sendReportError(request, response, 400, 'INVALID_REPORT_CURSOR', 'ตัวชี้หน้าประวัติรายงานไม่ถูกต้อง')
      }

      const history = await listHistory({ ...reportIdentity(request), beforeVersion: before === undefined ? null : Number(before) })
      if (history === null) return sendReportError(request, response, ...FAILURE_RESPONSES.get('not_found'))
      return response.json(history)
    },
  )

  // เปิด PDF รายรุ่นของกลุ่มตนเอง รวมฉบับเก่าและรอบที่ปิดแล้ว สิทธิ์สมาชิกตรวจซ้ำใน SQL ทุกครั้ง
  // ชื่อไฟล์ใช้รหัสโครงงาน รอบ รุ่น และชนิดไฟล์ ไม่ใช้ชื่อบุคคลหรือชื่อกลุ่ม
  for (const [suffix, kind] of [['pdf', 'original'], ['signed-pdf', 'signed']]) {
    router.get(
      `${VERSION_PATH}/${suffix}`,
      requireSession, requireStudent, validateReportTarget,
      async (request, response) => {
        const target = reportTarget(request)
        const pdf = await getVersionPdf({ ...target, kind })
        if (pdf === null) return reportNotFound(request, response)
        const filename = `report-${target.projectId}-round-${target.roundNumber}-v${target.versionNumber}-${kind}.pdf`
        return sendReportPdf(response, filename, pdf)
      },
    )
  }

  router.post(
    VERSIONS_PATH,
    requireOrigin, requireSession, requireStudent, requireCsrf, validateProject, parseStudentReport,
    createSubmissionHandler(submitFirstReport),
  )

  router.post(
    `${VERSIONS_PATH}/:previousVersion/revisions`,
    requireOrigin, requireSession, requireStudent, requireCsrf,
    validateProject, validatePreviousVersion, parseStudentReport,
    createSubmissionHandler(submitRevision),
  )

  return router
}
