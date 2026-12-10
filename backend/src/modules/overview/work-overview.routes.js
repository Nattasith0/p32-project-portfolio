import { Router } from 'express'
import { createRequireRoles } from '../authorization/authorization.middleware.js'
import { sendError } from '../courses/course-http.js'
import { readReportCursor } from '../reports/report-http.js'

export function createWorkOverviewRouter({ requireSession, authorizationService, workOverviewRepository, role }) {
  const router = Router()
  router.use(requireSession, createRequireRoles({ authorizationService, allowedRoles: [role] }))

  router.get('/', async (request, response) => {
    const after = readReportCursor(request.query)
    if (after === undefined) {
      return sendError(request, response, 400, 'INVALID_OVERVIEW_QUERY', 'ตัวชี้หน้ารายการไม่ถูกต้อง')
    }
    response.set('Cache-Control', 'no-store')
    return response.json(await workOverviewRepository.listProjects(request.auth.userId, role, after))
  })

  return router
}
