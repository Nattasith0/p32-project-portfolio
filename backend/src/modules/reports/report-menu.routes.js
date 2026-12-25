import { Router } from 'express'
import { ROLE_CODES } from '../authorization/authorization.service.js'

const REPORT_MENU_ITEMS = new Map([
  ['student', 'student-report'],
  ['advisor', 'advisor-review'],
  ['course_manager', 'course-manager-review'],
])

export function createReportMenuRouter({
  requireSession, authorizationService, enabledRoles, courseContentEnabled = false, mockImportEnabled = false, dataImportEnabled = false, dataExportEnabled = false, continuationEnabled = false, examRequestsEnabled = false, examCorrectionsEnabled = false, thesisReviewsEnabled = false, portfolioEnabled = false, portfolioViewerEnabled = false, profileEnabled = false, documentHubEnabled = false, workOverviewEnabled = false, hasSpecialCaseProjects,
}) {
  const router = Router()
  const availableRoles = new Set(enabledRoles)
  if ([...availableRoles].some((role) => !REPORT_MENU_ITEMS.has(role)) ||
      typeof authorizationService?.getMatchingRoles !== 'function') {
    throw new TypeError('Report menu roles and authorization service are required')
  }

  router.get('/', requireSession, async (request, response) => {
    const roles = await authorizationService.getMatchingRoles({
      userId: request.auth.userId,
      allowedRoles: ROLE_CODES,
    })
    const items = roles.filter((role) => availableRoles.has(role)).map((role) => REPORT_MENU_ITEMS.get(role))
    if (courseContentEnabled && roles.some((role) => REPORT_MENU_ITEMS.has(role))) {
      items.push('course-announcements')
    }
    // ผู้ดูแลระบบเทคนิคอย่างเดียวไม่มีเมนูนี้ เพราะไม่ได้รับสิทธิ์อ่านเอกสารรายวิชา
    if (documentHubEnabled && roles.some((role) => ['student', 'advisor', 'course_manager', 'examiner'].includes(role))) {
      items.push('document-history')
    }
    if (workOverviewEnabled && roles.includes('advisor')) items.push('advisor-overview')
    if (workOverviewEnabled && roles.includes('course_manager')) items.push('manager-overview')
    if (continuationEnabled && roles.includes('student')) items.push('student-continuation')
    if (continuationEnabled && roles.includes('advisor')) items.push('advisor-continuation')
    if (continuationEnabled && roles.includes('course_manager')) items.push('manager-continuation')
    if (examRequestsEnabled && roles.includes('student')) items.push('student-exam-request')
    if (examRequestsEnabled && roles.includes('advisor')) items.push('advisor-exam-requests')
    if (examRequestsEnabled && roles.includes('course_manager')) items.push('manager-exam-requests')
    if (examRequestsEnabled && roles.some((role) => role === 'examiner' || role === 'advisor')) items.push('assigned-exams')
    if (examCorrectionsEnabled && roles.includes('advisor')) items.push('advisor-exam-corrections')
    if (portfolioEnabled && roles.includes('student')) items.push('student-portfolio')
    if (portfolioViewerEnabled && roles.includes('portfolio_viewer')) items.push('portfolio-viewer')
    if (thesisReviewsEnabled && roles.includes('advisor')) items.push('advisor-thesis-review')
    if (thesisReviewsEnabled && roles.includes('course_manager')) items.push('manager-thesis-binding')
    if (hasSpecialCaseProjects && (roles.includes('course_manager') ||
      (roles.some((role) => role === 'advisor' || role === 'examiner') && await hasSpecialCaseProjects(request.auth.userId)))) {
      items.push('special-cases')
    }
    if (dataImportEnabled && roles.includes('course_manager')) items.push('manager-imports')
    if (dataExportEnabled && roles.includes('course_manager')) items.push('manager-exports')
    if (dataImportEnabled && roles.includes('system_admin')) items.push('admin-reference-imports')
    if (mockImportEnabled && roles.includes('system_admin')) {
      items.push('mock-import-preview')
    }
    // โปรไฟล์ของฉันเป็นของบัญชีที่เข้าสู่ระบบได้ทุกบทบาท จึงไม่ผูกกับบทบาทใด
    if (profileEnabled) items.push('account-profile')
    return response.json({ roles, items })
  })

  return router
}
