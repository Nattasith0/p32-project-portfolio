import { Router } from 'express'
import { createJsonBodyParser } from '../../middleware/json-body.middleware.js'
import { createRequireOrigin } from '../../middleware/origin.middleware.js'
import { createRequireCsrf } from '../auth/csrf.middleware.js'
import { createRequireRoles } from '../authorization/authorization.middleware.js'
import { isUuid, readText, sendError } from '../courses/course-http.js'
import { MAX_IMPORT_BYTES, readImportOptions, readImportPack } from './import-pack.js'

// ผู้ดูแลรายวิชายืนยันโครงงาน (IF02) ผู้ดูแลระบบยืนยันข้อมูลรายวิชา (IF01) ตามที่เจ้าของยืนยัน 25 ธันวาคม 2569
const INTERFACES = { course_manager: 'IF02', system_admin: 'IF01' }

const FAILURES = {
  forbidden: [403, 'FORBIDDEN', 'คุณไม่มีสิทธิ์ดำเนินการนี้'],
  batch_conflict: [409, 'BATCH_CONFLICT', 'รหัสแพ็กนี้เคยรับแล้วแต่เนื้อหาต่างกัน ให้ผู้ส่งออกแพ็กใหม่ด้วยรหัสใหม่'],
  changed: [409, 'PREVIEW_CHANGED', 'ข้อมูลเปลี่ยนไปหลังตรวจ กรุณาตรวจแพ็กอีกครั้ง'],
  not_ready: [409, 'IMPORT_NOT_READY', 'แพ็กยังมีรายการที่ต้องแก้หรือไม่มีข้อมูลใหม่'],
  batch_rejected: [409, 'BATCH_REJECTED', 'แพ็กนี้ตอบผู้ส่งไปแล้วว่าไม่รับ ให้ผู้ส่งออกแพ็กใหม่ด้วยรหัสใหม่'],
  received_not_found: [404, 'RECEIVED_BATCH_NOT_FOUND', 'แพ็กนี้มีผลแล้วหรือคุณไม่มีสิทธิ์เปิด'],
  not_found: [404, 'PERSON_NOT_FOUND', 'ไม่พบรหัสบุคคลที่คุณมีสิทธิ์จัดการ'],
  locked: [409, 'PERSON_ALREADY_LINKED', 'รหัสนี้เคยจับคู่แล้ว การแก้ไขให้แจ้งผู้ดูแลระบบ'],
  account_invalid: [400, 'ACCOUNT_NOT_USABLE', 'ไม่พบบัญชีที่ใช้งานได้ หรือบทบาทไม่ตรงกับหน้าที่ในโครงงาน'],
  own_account: [409, 'OWN_ACCOUNT', 'จับคู่กับบัญชีของตนเองไม่ได้ ให้แจ้งผู้ดูแลระบบ'],
  taken: [409, 'ACCOUNT_ALREADY_LINKED', 'บัญชีนี้จับคู่กับรหัสอื่นแล้ว'],
}

const invalid = (request, response) => sendError(request, response, 400, 'INVALID_IMPORT_REQUEST', 'ข้อมูลคำขอนำเข้าไม่ถูกต้อง')

function fail(request, response, outcome) {
  if (outcome === 'invalid') return invalid(request, response)
  if (!Object.hasOwn(FAILURES, outcome)) throw new TypeError('Unknown import outcome')
  return sendError(request, response, ...FAILURES[outcome])
}

export function createDataImportRouter({ webOrigin, requireSession, authorizationService, sessionService, repository, role }) {
  const interfaceId = INTERFACES[role]
  if (!interfaceId) throw new TypeError('Import role is required')
  const router = Router()
  const write = [createRequireOrigin({ webOrigin }), createRequireCsrf({ sessionService })]
  const packBody = createJsonBodyParser(MAX_IMPORT_BYTES)

  const handle = (operation) => async (request, response) => {
    try {
      return await operation(request, response)
    } catch (error) {
      // แพ็กรหัสเดียวกันที่ส่งเข้ามาทาง API (trigger ใน migration 1794495600000)
      if (error?.code === 'P3201') return fail(request, response, 'batch_conflict')
      if (error?.code === 'P3202') return fail(request, response, 'batch_rejected')
      // ล็อกไม่ได้ภายใน 2 วินาที แปลว่ามีการนำเข้าอื่นกำลังทำอยู่
      if (error?.code !== '55P03') throw error
      return sendError(request, response, 409, 'IMPORT_BUSY', 'มีการนำเข้าหรือจับคู่อื่นกำลังทำอยู่ กรุณาลองอีกครั้ง')
    }
  }

  // แพ็กมาจากไฟล์ (batch) หรือจากรายการที่ระบบเพื่อนส่งไว้ (receivedId) อย่างใดอย่างหนึ่ง
  async function readPack(request, response) {
    const options = readImportOptions(request.body)
    const receivedId = request.body?.receivedId
    if (!options || (receivedId !== undefined && (!isUuid(receivedId) || request.body.batch !== undefined))) { invalid(request, response); return null }
    if (receivedId !== undefined) {
      const received = await repository.readReceived(request.auth.userId, receivedId)
      if (received?.batch.interfaceId !== interfaceId) { fail(request, response, 'received_not_found'); return null }
      return { ...received, ...options }
    }
    const pack = readImportPack(request.body.batch, interfaceId)
    if (pack.problem) { sendError(request, response, 422, 'INVALID_IMPORT_PACK', pack.problem); return null }
    return { ...pack, ...options }
  }

  router.use(requireSession, createRequireRoles({ authorizationService, allowedRoles: [role] }))
  router.use((_request, response, next) => { response.set('Cache-Control', 'no-store'); next() })

  router.get('/', async (request, response) => response.json(await repository.overview(request.auth.userId, role)))

  router.post('/preview', ...write, packBody, handle(async (request, response) => {
    const pack = await readPack(request, response)
    if (!pack) return undefined
    const { outcome, ...result } = await repository.preview(request.auth.userId, pack)
    if (outcome !== 'checked') return fail(request, response, outcome)
    const { interfaceId: _interface, digest: _digest, ...batch } = pack.batch
    return response.json({ ...result, batch, ignoredAttachments: pack.ignoredAttachments })
  }))

  router.post('/confirm', ...write, packBody, handle(async (request, response) => {
    const fingerprint = request.body?.fingerprint
    if (typeof fingerprint !== 'string' || !/^[0-9a-f]{64}$/.test(fingerprint)) return invalid(request, response)
    const pack = await readPack(request, response)
    if (!pack) return undefined
    const { outcome, receiptId } = await repository.confirm(request.auth.userId, pack, fingerprint)
    if (outcome !== 'saved' && outcome !== 'replayed') return fail(request, response, outcome)
    return response.status(outcome === 'saved' ? 201 : 200).json({ receiptId, replayed: outcome === 'replayed' })
  }))

  router.post('/received/:receivedId/reject', ...write, createJsonBodyParser(), handle(async (request, response) => {
    const reason = readText(request.body?.reason, 500)
    if (!reason) return invalid(request, response)
    const { receivedId } = request.params
    const received = isUuid(receivedId) ? await repository.readReceived(request.auth.userId, receivedId) : null
    const outcome = received?.batch.interfaceId === interfaceId ? await repository.rejectReceived(request.auth.userId, receivedId, reason) : 'received_not_found'
    return outcome === 'saved' ? response.status(204).end() : fail(request, response, outcome)
  }))

  router.get('/people', async (request, response) => {
    const { waiting = 'true', after = null, ...rest } = request.query
    if (Object.keys(rest).length > 0 || !['true', 'false'].includes(waiting) || (after !== null && !isUuid(after))) return invalid(request, response)
    return response.json(await repository.listPeople(request.auth.userId, role, waiting === 'true', after))
  })

  router.put('/people/:personRefId', ...write, createJsonBodyParser(), handle(async (request, response) => {
    const { username, reason = null } = request.body ?? {}
    const note = reason === null ? null : readText(reason, 500)
    if (!isUuid(request.params.personRefId) || (username !== null && !readText(username, 100)) || (reason !== null && !note)) return invalid(request, response)
    const outcome = await repository.linkPerson(request.auth.userId, role, request.params.personRefId, username?.trim() ?? null, note)
    return outcome === 'saved' ? response.status(204).end() : fail(request, response, outcome)
  }))

  return router
}
