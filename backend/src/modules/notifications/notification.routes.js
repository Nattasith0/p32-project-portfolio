import { Router } from 'express'
import { createJsonBodyParser } from '../../middleware/json-body.middleware.js'
import { createRequireOrigin } from '../../middleware/origin.middleware.js'
import { createRequireCsrf } from '../auth/csrf.middleware.js'
import { sendError } from '../courses/course-http.js'
import { createLinkCode } from './line-link-code.js'

// CFR-09.01 emailMode: 'off' เซิร์ฟเวอร์ยังไม่ได้ตั้งค่าส่ง, 'test' ส่งเข้ากล่องทดลองของทีม, 'on' ส่งถึงผู้ใช้
// CFR-09.02 line: { mode: 'simulator' | 'on', account } หรือ null เมื่อเซิร์ฟเวอร์ยังไม่ได้ตั้งค่า LINE
export function createNotificationRouter({ webOrigin, requireSession, sessionService, repository, emailMode = 'off', line = null }) {
  const router = Router()
  router.use((request, response, next) => {
    response.set('Cache-Control', 'no-store')
    return next()
  }, requireSession)

  const invalid = (request, response) => sendError(request, response, 400, 'INVALID_NOTIFICATION_SETTINGS', 'ข้อมูลการแจ้งเตือนไม่ถูกต้อง')
  const missing = (request, response) => sendError(request, response, 404, 'NOTIFICATION_ACCOUNT_NOT_FOUND', 'ไม่พบบัญชีที่ใช้งานได้')
  const send = (request, response, mine) => mine === null ? missing(request, response) : response.json({
    email: { ...mine.email, mode: emailMode },
    line: { ...mine.line, mode: line?.mode ?? 'off', account: line?.account ?? null },
  })
  const guard = [createRequireOrigin({ webOrigin }), createRequireCsrf({ sessionService })]
  const readChoice = (body) => {
    const { enabled, ...extra } = body ?? {}
    return typeof enabled === 'boolean' && !Object.keys(extra).length ? enabled : undefined
  }

  router.get('/', async (request, response) => Object.keys(request.query).length
    ? invalid(request, response)
    : send(request, response, await repository.getMine(request.auth.userId)))

  router.put('/email', guard, createJsonBodyParser(), async (request, response) => {
    const enabled = readChoice(request.body)
    return enabled === undefined ? invalid(request, response) : send(request, response, await repository.setEmail(request.auth.userId, enabled))
  })

  router.put('/line', guard, createJsonBodyParser(), async (request, response) => {
    const enabled = readChoice(request.body)
    if (enabled === undefined) return invalid(request, response)
    const mine = await repository.setLine(request.auth.userId, enabled)
    if (enabled && mine?.line.linked === false) {
      return sendError(request, response, 409, 'LINE_NOT_LINKED', 'กรุณาเชื่อมต่อบัญชี LINE ก่อนเปิดรับการแจ้งเตือน')
    }
    return send(request, response, mine)
  })

  router.post('/line/link-code', guard, async (request, response) => {
    if (!line) return sendError(request, response, 409, 'LINE_NOT_AVAILABLE', 'ระบบยังไม่ได้เปิดใช้การแจ้งเตือนทาง LINE')
    const { code, codeHash } = createLinkCode()
    const expiresAt = await repository.saveLineCode(request.auth.userId, codeHash)
    return expiresAt === null ? missing(request, response) : response.status(201).json({ code, expiresAt })
  })

  router.delete('/line/link', guard, async (request, response) =>
    send(request, response, await repository.unlinkLine(request.auth.userId)))

  return router
}
