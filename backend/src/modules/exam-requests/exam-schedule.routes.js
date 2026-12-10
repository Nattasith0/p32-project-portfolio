import { Router } from 'express'
import { registerExamResultRoutes } from './exam-result.routes.js'
import { createRequireOrigin } from '../../middleware/origin.middleware.js'
import { createRequireCsrf } from '../auth/csrf.middleware.js'
import { createRequireRoles } from '../authorization/authorization.middleware.js'
import { isUuid, readText, sendError } from '../courses/course-http.js'
import { createPdfUpload } from '../project-requests/pdf-upload.js'
import { readReportCursor, sendReportPdf } from '../reports/report-http.js'

function invalid(request, response) {
  return sendError(request, response, 400, 'INVALID_EXAM_SCHEDULE', 'ตรวจวัน เวลา ห้อง และหลักฐานแต่งตั้ง: ต้องมีประธาน 1 คน กรรมการในหลักสูตรอย่างน้อย 2 คน และที่ปรึกษา')
}

function notFound(request, response) {
  return sendError(request, response, 404, 'EXAM_SCHEDULE_NOT_FOUND', 'ไม่พบกำหนดสอบที่เข้าถึงได้')
}

// เลขฉบับกำหนดสอบใน URL คืน null เมื่อรูปแบบผิดหรือเกินช่วง INTEGER ของฐานข้อมูล
function readRevision(value) {
  return typeof value === 'string' && /^[1-9]\d{0,9}$/.test(value) && Number(value) <= 2147483647 ? Number(value) : null
}

// ประวัติหลักฐานแต่งตั้งแบ่งหน้าด้วย before เพียงค่าเดียว คืน undefined เมื่อ query ผิดรูปแบบ
function readHistoryQuery(query) {
  if (Object.keys(query).some((key) => key !== 'before')) return undefined
  return query.before === undefined ? null : readRevision(query.before) ?? undefined
}

function readCommittee(value) {
  if (typeof value !== 'string') return null
  let committee
  try {
    committee = JSON.parse(value)
  } catch {
    return null
  }
  if (!Array.isArray(committee) || committee.length < 4 || committee.length > 10) return null
  const normalized = []
  for (const person of committee) {
    if (!person || typeof person !== 'object' || Array.isArray(person) ||
        Object.keys(person).some((key) => !['role', 'name', 'username', 'affiliation'].includes(key)) ||
        !['chair', 'member', 'advisor'].includes(person.role) || person.affiliation !== 'internal_program') return null
    const name = readText(person.name, 200)
    const username = person.username == null || person.username === '' ? null : readText(person.username, 128)
    if (!name || (person.username != null && person.username !== '' && !username)) return null
    normalized.push({ role: person.role, name, username: username?.toLowerCase() ?? null, affiliation: person.affiliation })
  }
  if (normalized.filter(({ role }) => role === 'chair').length !== 1 ||
      normalized.filter(({ role }) => role === 'advisor').length < 1 ||
      normalized.filter(({ role }) => role === 'member').length < 2) return null
  return normalized
}

const parseSchedule = createPdfUpload({
  readFields(form) {
    const date = form.get('examDate')
    const time = form.get('startTime')
    const room = readText(form.get('room'), 200)
    const revision = form.get('revision')
    const committee = readCommittee(form.get('committee'))
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < '2000-01-01' || date > '2199-12-31' ||
        typeof time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time) ||
        typeof revision !== 'string' || !/^(?:0|[1-9]\d{0,9})$/.test(revision) || Number(revision) >= 2147483647 ||
        !room || !committee || form.get('confirmed') !== 'true') return null
    const parsed = new Date(date + 'T00:00:00Z')
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return null
    return { examDate: date, startTime: time, room, revision: Number(revision), committee }
  },
  required: ['examDate', 'startTime', 'room', 'revision', 'committee', 'confirmed'],
  files: ['appointment'],
  invalid,
})

export function createExamScheduleRouter({
  webOrigin, requireSession, authorizationService, sessionService, examRequestRepository, role,
}) {
  const router = Router()
  const allowedRoles = role === 'examiner' ? ['examiner', 'advisor'] : [role]
  const requireOrigin = createRequireOrigin({ webOrigin })
  const requireCsrf = createRequireCsrf({ sessionService })
  router.use(requireSession, createRequireRoles({ authorizationService, allowedRoles }))
  registerExamResultRoutes(router, { role, requireOrigin, requireCsrf, examRequestRepository })

  if (role === 'course_manager') {
    router.post('/:requestId', requireOrigin, requireCsrf,
      (request, response, next) => isUuid(request.params.requestId) ? next() : invalid(request, response),
      parseSchedule, async (request, response) => {
        const result = await examRequestRepository.saveSchedule(request.auth.userId, request.params.requestId, request.body)
        if (result === 'not_found') return notFound(request, response)
        if (result === 'invalid') {
          return sendError(request, response, 400, 'INVALID_EXAM_COMMITTEE', 'ตรวจรายชื่อซ้ำ บัญชี และกรรมการในหลักสูตรอย่างน้อย 2 คน โดยไม่นับประธานและที่ปรึกษา')
        }
        if (result === 'conflict') {
          return sendError(request, response, 409, 'EXAM_SCHEDULE_CONFLICT', 'คำขอยังไม่มีสิทธิ์สอบ กำหนดสอบเปลี่ยนแล้ว หรือมีผลสอบแล้ว กรุณาโหลดล่าสุด')
        }
        if (result !== 'saved') throw new TypeError('Unknown exam schedule outcome')
        return response.status(204).end()
      })
  }

  if (role === 'examiner') {
    router.get('/', async (request, response) => {
      const cursor = readReportCursor(request.query)
      if (cursor === undefined) return invalid(request, response)
      return response.json(await examRequestRepository.listAssigned(request.auth.userId, cursor))
    })
  }

  // รายการฉบับหลักฐานแต่งตั้งเปิดเฉพาะนักศึกษาสมาชิก บทบาทอื่นเห็นเฉพาะกำหนดฉบับปัจจุบัน
  if (role === 'student') {
    router.get('/:requestId/appointment', async (request, response) => {
      const { requestId } = request.params
      const before = readHistoryQuery(request.query)
      if (!isUuid(requestId) || before === undefined) return invalid(request, response)
      const history = await examRequestRepository.listAppointments(request.auth.userId, requestId, before)
      if (history === null) return notFound(request, response)
      response.set('Cache-Control', 'no-store')
      return response.json(history)
    })
  }

  router.get('/:requestId/appointment/:revision', async (request, response) => {
    const { requestId } = request.params
    const revision = readRevision(request.params.revision)
    if (!isUuid(requestId) || revision === null) return invalid(request, response)
    // ฐานข้อมูลตัดสินสิทธิ์ต่อฉบับ: student เปิดได้ทุกฉบับของกลุ่มตน บทบาทอื่นเฉพาะฉบับล่าสุด
    const pdf = await examRequestRepository.getAppointment(request.auth.userId, role, requestId, revision)
    return pdf === null ? notFound(request, response)
      : sendReportPdf(response, `exam-appointment-${requestId.toLowerCase()}-v${revision}.pdf`, pdf)
  })

  return router
}
