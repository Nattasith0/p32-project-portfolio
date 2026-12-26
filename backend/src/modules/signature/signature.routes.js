import { Router } from 'express'
import { createRequireOrigin } from '../../middleware/origin.middleware.js'
import { createRequireCsrf } from '../auth/csrf.middleware.js'
import { createRequireRoles } from '../authorization/authorization.middleware.js'
import { sendError } from '../courses/course-http.js'
import { sendPrivateFile } from '../project-requests/private-file.js'
import { parseSignatureUpload } from './signature-image.js'

// v ใช้เปลี่ยนที่อยู่รูปเมื่อรูปเปลี่ยนเท่านั้น ไม่มีผลต่อการเลือกรูป
const isVersionQuery = (query) =>
  Object.keys(query).every((key) => key === 'v') && (query.v === undefined || (typeof query.v === 'string' && /^\d{1,16}$/.test(query.v)))

export function createSignatureRouter({ webOrigin, requireSession, sessionService, authorizationService, repository }) {
  const router = Router()
  const write = [createRequireOrigin({ webOrigin }), createRequireCsrf({ sessionService })]
  const requireAdvisor = createRequireRoles({ authorizationService, allowedRoles: ['advisor'] })
  router.use(requireSession, (request, response, next) => {
    response.set('Cache-Control', 'no-store')
    return next()
  })

  const invalid = (request, response) => sendError(request, response, 400, 'INVALID_SIGNATURE_REQUEST', 'ข้อมูลที่ร้องขอไม่ถูกต้อง')
  const sendStatus = async (request, response) =>
    response.json({ signature: { uploadedAt: await repository.getUploadedAt(request.auth.userId) } })

  function respond(request, response, result) {
    if (result === 'saved') return sendStatus(request, response)
    if (result === 'consent_required') {
      return sendError(request, response, 403, 'CONSENT_REQUIRED', 'ต้องให้ความยินยอมเรื่องรูปลายเซ็นก่อนบันทึกรูป')
    }
    if (result === 'forbidden') return sendError(request, response, 403, 'FORBIDDEN', 'เฉพาะอาจารย์ที่ปรึกษาเท่านั้นที่เก็บรูปลายเซ็นได้')
    throw new TypeError('Unknown signature outcome')
  }

  router.get('/', (request, response) =>
    Object.keys(request.query).length ? invalid(request, response) : sendStatus(request, response))

  router.get('/image', async (request, response) => {
    if (!isVersionQuery(request.query)) return invalid(request, response)
    const image = await repository.getImage(request.auth.userId)
    if (image === null) return sendError(request, response, 404, 'SIGNATURE_NOT_FOUND', 'ยังไม่มีรูปลายเซ็น')
    return sendPrivateFile(response, { contentType: 'image/png', bytes: image })
  })

  router.put('/image', ...write, requireAdvisor, parseSignatureUpload, async (request, response) =>
    respond(request, response, await repository.setImage(request.auth.userId, request.signatureImage)))

  // ผู้ที่ไม่ได้เป็นที่ปรึกษาแล้วยังลบรูปของตนเองได้
  router.delete('/image', ...write, async (request, response) =>
    respond(request, response, await repository.setImage(request.auth.userId, null)))

  return router
}
