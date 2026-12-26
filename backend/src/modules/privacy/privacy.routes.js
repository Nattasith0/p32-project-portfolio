import { Router } from 'express'
import { createJsonBodyParser } from '../../middleware/json-body.middleware.js'
import { createRequireOrigin } from '../../middleware/origin.middleware.js'
import { createRequireCsrf } from '../auth/csrf.middleware.js'
import { sendError } from '../courses/course-http.js'

const PURPOSES = new Set(['avatar', 'portfolio_share', 'signature'])
const isVersion = (value) => typeof value === 'string' && /^[0-9]{1,4}\.[0-9]{1,4}$/.test(value)

export function createPrivacyRouter({ webOrigin, requireSession, sessionService, repository }) {
  const router = Router()
  router.use((request, response, next) => {
    response.set('Cache-Control', 'no-store')
    return next()
  })

  const invalid = (request, response) => sendError(request, response, 400, 'INVALID_PRIVACY_REQUEST', 'ข้อมูลที่ร้องขอไม่ถูกต้อง')
  const write = [requireSession, createRequireOrigin({ webOrigin }), createRequireCsrf({ sessionService }), createJsonBodyParser()]

  async function sendMine(request, response) {
    const privacy = await repository.getMine(request.auth.userId)
    return privacy === null
      ? sendError(request, response, 404, 'PRIVACY_ACCOUNT_NOT_FOUND', 'ไม่พบบัญชีที่ใช้งานได้')
      : response.json({ privacy })
  }

  function respond(request, response, result) {
    if (result === 'saved') return sendMine(request, response)
    if (result === 'outdated') {
      return sendError(request, response, 409, 'PRIVACY_NOTICE_CHANGED', 'ประกาศความเป็นส่วนตัวมีฉบับใหม่ กรุณาโหลดใหม่แล้วอ่านอีกครั้ง')
    }
    if (result === 'invalid') return invalid(request, response)
    if (result === 'forbidden') return sendError(request, response, 403, 'FORBIDDEN', 'เฉพาะอาจารย์ที่ปรึกษาเท่านั้นที่ให้ความยินยอมเรื่องรูปลายเซ็นได้')
    if (result === 'not_found') return sendError(request, response, 404, 'PRIVACY_ACCOUNT_NOT_FOUND', 'ไม่พบบัญชีที่ใช้งานได้')
    throw new TypeError('Unknown privacy outcome')
  }

  // อ่านได้ก่อนเข้าสู่ระบบ เพราะต้องแจ้งก่อนหรือขณะเก็บข้อมูล
  router.get('/notice', async (request, response) => {
    if (Object.keys(request.query).length) return invalid(request, response)
    const notice = await repository.getNotice()
    return notice === null
      ? sendError(request, response, 404, 'PRIVACY_NOTICE_NOT_FOUND', 'ยังไม่มีประกาศความเป็นส่วนตัว')
      : response.json({ notice })
  })

  router.get('/me', requireSession, (request, response) =>
    Object.keys(request.query).length ? invalid(request, response) : sendMine(request, response))

  router.post('/acknowledgement', ...write, async (request, response) => {
    const { version, ...extra } = request.body ?? {}
    if (!isVersion(version) || Object.keys(extra).length) return invalid(request, response)
    return respond(request, response, await repository.acknowledge(request.auth.userId, version, request.requestId))
  })

  router.put('/consents/:purpose', ...write, async (request, response) => {
    const { granted, version, ...extra } = request.body ?? {}
    if (!PURPOSES.has(request.params.purpose) || typeof granted !== 'boolean' || !isVersion(version) ||
        Object.keys(extra).length) return invalid(request, response)
    return respond(request, response, await repository.setConsent(
      request.auth.userId, request.params.purpose, granted, version, request.requestId))
  })

  return router
}
