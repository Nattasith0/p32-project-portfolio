import { Router } from 'express'
import { createJsonBodyParser } from '../../middleware/json-body.middleware.js'
import { createRequireOrigin } from '../../middleware/origin.middleware.js'
import { createRequireCsrf } from '../auth/csrf.middleware.js'
import { createRequireRoles } from '../authorization/authorization.middleware.js'
import { isUuid, readText, sendError, validRevision } from './course-http.js'

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      value < '2000-01-01' || value > '2199-12-31') return false
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function invalid(request, response) {
  return sendError(request, response, 400, 'INVALID_COURSE_SCHEDULE', 'ข้อมูลหรือตัวชี้หน้ากำหนดการไม่ถูกต้อง')
}

function notFound(request, response) {
  return sendError(request, response, 404, 'COURSE_SCHEDULE_NOT_FOUND', 'ไม่พบรายวิชาหรือกำหนดการที่เข้าถึงได้')
}

function readInput(body, action) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null
  if (action === 'cancel') {
    return Object.keys(body).length === 1 && validRevision(body.revision) ? { revision: body.revision } : null
  }

  const { kind, startsOn, endsOn = null, details = null, reportRound, revision } = body
  const title = readText(body.title, 120)
  const allowed = ['kind', 'title', 'details', 'startsOn', 'endsOn', 'reportRound']
  if (action === 'edit') allowed.push('revision')
  if (Object.keys(body).some((key) => !allowed.includes(key)) ||
      (action === 'edit' && !validRevision(revision)) ||
      (kind !== 'event' && kind !== 'deadline') || !title || !validDate(startsOn) ||
      (reportRound != null && (kind !== 'deadline' || ![1, 2, 3].includes(reportRound))) ||
      (endsOn !== null && (kind === 'deadline' || !validDate(endsOn) || endsOn <= startsOn))) return null

  const normalizedDetails = details === null ? null : readText(details, 500)
  if (details !== null && normalizedDetails === null) return null

  return { kind, title, details: normalizedDetails, startsOn, endsOn, reportRound, revision: revision ?? null }
}

function validateTarget(request, response, next) {
  const { offeringId, eventId } = request.params
  if (!isUuid(offeringId) || (eventId !== undefined && !isUuid(eventId))) return invalid(request, response)
  return next()
}

export function createCourseScheduleRouter({
  webOrigin, requireSession, authorizationService, sessionService, courseScheduleRepository,
}) {
  const router = Router({ mergeParams: true })
  const requireOrigin = createRequireOrigin({ webOrigin })
  const requireManager = createRequireRoles({ authorizationService, allowedRoles: ['course_manager'] })
  const requireCsrf = createRequireCsrf({ sessionService })
  const parseJson = createJsonBodyParser()

  router.use(requireSession)
  router.get('/', validateTarget, async (request, response) => {
    const { view, after } = request.query
    if (Object.keys(request.query).some((key) => key !== 'view' && key !== 'after') ||
        (view !== undefined && view !== 'all' && view !== 'upcoming') ||
        (after !== undefined && !isUuid(after))) return invalid(request, response)

    const page = await courseScheduleRepository.list(request.auth.userId, request.params.offeringId, view === 'all', after ?? null)
    return page === null ? notFound(request, response) : response.json(page)
  })

  router.get('/month', validateTarget, async (request, response) => {
    const { month, day, after } = request.query
    if (Object.keys(request.query).some((key) => !['month', 'day', 'after'].includes(key)) ||
        typeof month !== 'string' || month.length !== 7 || !validDate(month + '-01') ||
        (day !== undefined && (!validDate(day) || !day.startsWith(month + '-'))) ||
        (after !== undefined && (day === undefined || !isUuid(after)))) return invalid(request, response)

    const page = await courseScheduleRepository.calendarMonth(
      request.auth.userId, request.params.offeringId, month + '-01', day ?? null, after ?? null,
    )
    return page === null ? notFound(request, response) : response.json(page)
  })

  function writeSchedule(action) {
    return async (request, response) => {
      const input = readInput(request.body, action)
      if (!input) return invalid(request, response)
      const result = await courseScheduleRepository.write({
        actorId: request.auth.userId,
        offeringId: request.params.offeringId,
        eventId: request.params.eventId ?? null,
        action,
        ...input,
      })
      if (result.outcome === 'saved') {
        return response.status(action === 'create' ? 201 : 200).json({ eventId: result.event_id, revision: result.revision })
      }
      if (result.outcome === 'invalid') return invalid(request, response)
      if (result.outcome === 'not_found') return notFound(request, response)
      if (result.outcome === 'round_deadline_exists') {
        return sendError(request, response, 409, 'COURSE_REPORT_DEADLINE_EXISTS', 'รอบนี้มีกำหนดส่งแล้ว กรุณาแก้ไขรายการเดิม')
      }
      if (result.outcome === 'conflict') {
        return sendError(request, response, 409, 'COURSE_SCHEDULE_CHANGED', 'กำหนดการเปลี่ยนแปลงแล้ว กรุณาโหลดรายการล่าสุด')
      }
      throw new TypeError('Invalid course schedule write outcome')
    }
  }

  const guards = [requireOrigin, requireManager, requireCsrf, validateTarget, parseJson]
  router.post('/', ...guards, writeSchedule('create'))
  router.put('/:eventId', ...guards, writeSchedule('edit'))
  router.post('/:eventId/cancel', ...guards, writeSchedule('cancel'))
  return router
}
