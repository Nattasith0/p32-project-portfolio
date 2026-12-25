import { Router } from 'express'
import { createJsonBodyParser } from '../../middleware/json-body.middleware.js'
import { createRequireOrigin } from '../../middleware/origin.middleware.js'
import { createRequireCsrf } from '../auth/csrf.middleware.js'
import { sendError } from '../courses/course-http.js'
import { sendPrivateFile } from '../project-requests/private-file.js'
import { parseAvatarUpload } from './avatar-image.js'

function readRevision(value) {
  return Number.isInteger(value) && value >= 0 && value <= 2147483645 ? value : null
}

// ตัดช่องว่างหัวท้ายให้ผู้ใช้ก่อน แล้วให้ฐานข้อมูลเป็นผู้ตรวจกฎจริง (ความยาว อักขระควบคุม ตัวอักษรย้อนทิศ และ < >)
function readDisplayName(value) {
  return typeof value === 'string' && value.isWellFormed() && !value.includes('\0') ? value.trim() : null
}

// v ใช้เปลี่ยนที่อยู่รูปเมื่อรูปเปลี่ยนเท่านั้น ไม่ใช่ตัวระบุบัญชี และไม่มีผลต่อการเลือกรูป
export function versionQuery(query) {
  const keys = Object.keys(query)
  return keys.length === 0 || (keys.length === 1 && keys[0] === 'v' && typeof query.v === 'string' && /^\d{1,10}$/.test(query.v))
}

export function createProfileRouter({ webOrigin, requireSession, sessionService, repository }) {
  const router = Router()
  const write = [createRequireOrigin({ webOrigin }), createRequireCsrf({ sessionService })]
  router.use(requireSession, (request, response, next) => {
    response.set('Cache-Control', 'no-store')
    return next()
  })

  const invalid = (request, response) => sendError(request, response, 400, 'INVALID_PROFILE', 'กรุณาตรวจชื่อที่แสดงและข้อมูลที่ส่ง')

  // คืนโปรไฟล์ล่าสุดหลังบันทึกเพื่อให้หน้าเว็บอัปเดต session โดยไม่ต้องเดาค่า
  async function respond(request, response, result) {
    if (result === 'conflict') {
      return sendError(request, response, 409, 'PROFILE_CHANGED', 'โปรไฟล์ถูกเปลี่ยนแล้ว กรุณาโหลดข้อมูลล่าสุดก่อนบันทึกอีกครั้ง')
    }
    if (result === 'invalid') return invalid(request, response)
    if (result === 'consent_required') {
      return sendError(request, response, 403, 'CONSENT_REQUIRED', 'ต้องให้ความยินยอมเรื่องรูปโปรไฟล์ก่อนบันทึกรูป')
    }
    if (result === 'not_found') return sendError(request, response, 404, 'PROFILE_NOT_FOUND', 'ไม่พบบัญชีที่ใช้งานได้')
    if (result !== 'saved') throw new TypeError('Unknown profile outcome')
    return response.json({ profile: await repository.get(request.auth.userId) })
  }

  router.get('/', async (request, response) => {
    if (Object.keys(request.query).length) return invalid(request, response)
    const profile = await repository.get(request.auth.userId)
    return profile === null ? sendError(request, response, 404, 'PROFILE_NOT_FOUND', 'ไม่พบบัญชีที่ใช้งานได้') : response.json({ profile })
  })

  router.put('/', ...write, createJsonBodyParser(), async (request, response) => {
    const { revision, displayName, ...extra } = request.body ?? {}
    const name = readDisplayName(displayName)
    if (readRevision(revision) === null || name === null || Object.keys(extra).length) return invalid(request, response)
    return respond(request, response, await repository.updateDisplayName(request.auth.userId, revision, name))
  })

  router.get('/avatar', async (request, response) => {
    if (!versionQuery(request.query)) return invalid(request, response)
    const image = await repository.getAvatar(request.auth.userId)
    if (image === null) return sendError(request, response, 404, 'AVATAR_NOT_FOUND', 'ยังไม่มีรูปโปรไฟล์')
    return sendPrivateFile(response, { contentType: 'image/webp', bytes: image })
  })

  router.put('/avatar', ...write, parseAvatarUpload, async (request, response) =>
    respond(request, response, await repository.setAvatar(request.auth.userId, request.avatarUpload.revision, request.avatarUpload.image)))

  router.delete('/avatar', ...write, createJsonBodyParser(), async (request, response) => {
    const { revision, ...extra } = request.body ?? {}
    if (readRevision(revision) === null || Object.keys(extra).length) return invalid(request, response)
    return respond(request, response, await repository.setAvatar(request.auth.userId, revision, null))
  })

  return router
}
