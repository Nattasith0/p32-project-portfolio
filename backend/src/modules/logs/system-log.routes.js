import { Router } from 'express'
import { createRequireOrigin } from '../../middleware/origin.middleware.js'
import { createRequireRoles } from '../authorization/authorization.middleware.js'
import { sendError } from '../courses/course-http.js'
import { readCalendarDate } from '../project-requests/calendar-date.js'

const KINDS = ['errors', 'logins', 'roles']
const KEYS = ['kind', 'from', 'to', 'account', 'requestId', 'cursor']
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const CURSOR_PATTERN = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,6})?[+-]\d\d:\d\d~[0-9a-f-]{20,36}$/

// คืน null เมื่อตัวกรองใช้ไม่ได้
function readFilters(query) {
  if (Object.entries(query).some(([key, value]) => !KEYS.includes(key) || typeof value !== 'string')) return null
  const { kind, from = '', to = '', account = '', requestId = '', cursor = '' } = query
  if (!KINDS.includes(kind)) return null
  if ((from && !readCalendarDate(from)) || (to && !readCalendarDate(to)) || (from && to && from > to)) return null
  if (account.length > 128 || account.includes('\0')) return null
  if ((requestId && !UUID_PATTERN.test(requestId)) || (cursor && !CURSOR_PATTERN.test(cursor))) return null
  return {
    kind, from: from || null, to: to || null, account: account.trim() || null,
    requestId: requestId || null, before: cursor || null,
  }
}

export function createSystemLogRouter({ webOrigin, requireSession, authorizationService, repository }) {
  const router = Router()
  router.use(
    createRequireOrigin({ webOrigin }),
    requireSession,
    createRequireRoles({ authorizationService, allowedRoles: ['system_admin'] }),
  )

  router.get('/', async (request, response) => {
    response.set('Cache-Control', 'no-store')
    const filters = readFilters(request.query)
    if (filters === null) return sendError(request, response, 400, 'INVALID_LOG_QUERY', 'ตัวกรองรายการไม่ถูกต้อง')
    const result = await repository.list(request.auth.userId, filters)
    if (result === null) return sendError(request, response, 403, 'FORBIDDEN', 'ไม่มีสิทธิ์ดำเนินการ')
    return response.json(result)
  })

  return router
}
