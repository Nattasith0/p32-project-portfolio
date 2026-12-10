import { Router } from 'express'
import { createRequireRoles } from '../authorization/authorization.middleware.js'
import { isUuid, sendError } from '../courses/course-http.js'
import { sendPrivateFile } from '../project-requests/private-file.js'
import { versionQuery } from '../profile/profile.routes.js'
import { readReportCursor, sendReportPdf } from '../reports/report-http.js'

function invalid(request, response) {
  return sendError(request, response, 400, 'INVALID_PORTFOLIO_VIEW', 'ข้อมูลที่ร้องขอไม่ถูกต้อง')
}

// เส้นทางผู้ชมแยกจากเส้นทางเจ้าของ (student) และอ่านอย่างเดียว ไม่มี endpoint ที่แก้สถานะนักศึกษาภายใน
export function createPortfolioViewerRouter({ requireSession, authorizationService, repository }) {
  const router = Router()
  router.use(requireSession, createRequireRoles({ authorizationService, allowedRoles: ['portfolio_viewer'] }))

  // บทบาทอย่างเดียวไม่พอ ต้องผ่านสถานะนักศึกษาภายในก่อน จึงแยก 403 ออกจาก 404 ได้ชัดเจน
  router.use(async (request, response, next) => {
    if (await repository.status(request.auth.userId) === 'ready') return next()
    return sendError(request, response, 403, 'PORTFOLIO_VIEWER_STATUS_REQUIRED', 'บัญชีนี้ยังไม่ผ่านการยืนยันสถานะนักศึกษาภายในสำหรับชม Portfolio')
  })

  const target = (request, response, next) => isUuid(request.params.shareId) && Object.keys(request.query).length === 0
    ? next() : invalid(request, response)
  const missing = (request, response) => sendError(request, response, 404, 'PORTFOLIO_NOT_FOUND', 'ไม่พบผลงานหรือไฟล์ที่เปิดให้ชม')

  router.get('/', async (request, response) => {
    const after = readReportCursor(request.query)
    if (after === undefined) return invalid(request, response)
    return response.json(await repository.list(request.auth.userId, after))
  })

  router.get('/:shareId/file', target, async (request, response) => {
    const pdf = await repository.getFile(request.auth.userId, request.params.shareId.toLowerCase())
    return pdf === null ? missing(request, response) : sendReportPdf(response, 'portfolio.pdf', pdf)
  })

  router.get('/:shareId/owner-avatar', (request, response, next) => isUuid(request.params.shareId) && versionQuery(request.query)
    ? next() : invalid(request, response), async (request, response) => {
    const image = await repository.getOwnerAvatar(request.auth.userId, request.params.shareId.toLowerCase())
    return image === null ? missing(request, response) : sendPrivateFile(response, { contentType: 'image/webp', bytes: image })
  })

  router.get('/:shareId', target, async (request, response) => {
    const portfolio = await repository.get(request.auth.userId, request.params.shareId.toLowerCase())
    return portfolio === null ? missing(request, response) : response.json({ portfolio })
  })

  return router
}
