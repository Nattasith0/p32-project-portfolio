import { Router } from 'express'
import { createRequireRoles } from '../authorization/authorization.middleware.js'
import { isUuid, sendError } from '../courses/course-http.js'
import { readReportCursor } from '../reports/report-http.js'

export const DOCUMENT_TYPES = ['report', 'continuation', 'assessment', 'exam', 'similarity', 'appointment', 'correction', 'announcement', 'thesis', 'receipt']
// ลายนิ้วมือของรายการก่อนหน้า ตามด้วยคีย์ของเอกสารรายการสุดท้าย
const CURSOR_PATTERN = new RegExp(`^([0-9a-f]{32})\\.((?:${DOCUMENT_TYPES.join('|')}):[0-9a-f:-]{1,60})$`)

function invalid(request, response) {
  return sendError(request, response, 400, 'INVALID_DOCUMENT_QUERY', 'ตัวเลือกประเภทเอกสารหรือตัวชี้หน้าไม่ถูกต้อง')
}

// คืน undefined เมื่อ query มีคีย์อื่น ค่าซ้ำ หรือรูปแบบผิด
function readDocumentQuery(query) {
  if (Object.keys(query).some((key) => key !== 'type' && key !== 'after')) return undefined
  const { type, after } = query
  if (type !== undefined && !DOCUMENT_TYPES.includes(type)) return undefined
  if (after === undefined) return { type: type ?? null, cursor: null }
  const match = typeof after === 'string' ? CURSOR_PATTERN.exec(after) : null
  return match ? { type: type ?? null, cursor: { seen: match[1], key: match[2] } } : undefined
}

export function createDocumentHubRouter({ requireSession, authorizationService, documentHubRepository, role }) {
  const router = Router()
  router.use(requireSession, createRequireRoles({ authorizationService, allowedRoles: [role] }))

  router.get('/projects', async (request, response) => {
    const after = readReportCursor(request.query)
    if (after === undefined) return invalid(request, response)
    response.set('Cache-Control', 'no-store')
    return response.json(await documentHubRepository.listProjects(request.auth.userId, role, after))
  })

  router.get('/projects/:projectId', async (request, response) => {
    const query = readDocumentQuery(request.query)
    if (!isUuid(request.params.projectId) || query === undefined) return invalid(request, response)
    const page = await documentHubRepository.listDocuments(
      request.auth.userId, role, request.params.projectId.toLowerCase(), query.type, query.cursor,
    )
    if (page === null) {
      return sendError(request, response, 404, 'DOCUMENT_PROJECT_NOT_FOUND', 'ไม่พบโครงงานที่คุณมีสิทธิ์เข้าถึง')
    }
    if (page.changed) {
      return sendError(request, response, 409, 'DOCUMENT_LIST_CHANGED', 'รายการเอกสารหรือสิทธิ์เปลี่ยนแล้ว กรุณาโหลดใหม่')
    }
    response.set('Cache-Control', 'no-store')
    return response.json(page)
  })

  return router
}
