import { Router } from 'express'
import { createRequireOrigin } from '../../middleware/origin.middleware.js'
import { createRequireCsrf } from '../auth/csrf.middleware.js'
import { isUuid, sendError } from '../courses/course-http.js'

const kinds = new Set(['submitted', 'changes_requested', 'advisor_approved'])

export function createReportNotificationsRouter({ webOrigin, requireSession, sessionService, repository }) {
  const router = Router()
  router.use(createRequireOrigin({ webOrigin }), requireSession)

  router.get('/', async (request, response) =>
    response.json(await repository.listUnread(request.auth.userId)))

  router.post('/:projectId/:round/:version/:kind/read', createRequireCsrf({ sessionService }), async (request, response) => {
    const { projectId, round, version, kind } = request.params
    if (!isUuid(projectId) || !/^[1-3]$/.test(round) || !/^[1-9][0-9]{0,9}$/.test(version) ||
      Number(version) > 2147483647 || !kinds.has(kind)) {
      return sendError(request, response, 400, 'INVALID_REPORT_NOTIFICATION', 'ข้อมูลแจ้งเตือนไม่ถูกต้อง')
    }
    if (!await repository.markRead(request.auth.userId, projectId, Number(round), Number(version), kind)) {
      return sendError(request, response, 404, 'REPORT_NOTIFICATION_NOT_FOUND', 'ไม่พบการแจ้งเตือนที่เข้าถึงได้')
    }
    return response.status(204).end()
  })

  return router
}
