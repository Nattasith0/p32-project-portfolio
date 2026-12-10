import { Router } from 'express'
import { createJsonBodyParser } from '../../middleware/json-body.middleware.js'
import { createRequireOrigin } from '../../middleware/origin.middleware.js'
import { createRequireCsrf } from '../auth/csrf.middleware.js'
import { createRequireRoles } from '../authorization/authorization.middleware.js'
import { ImportConfirmationError } from './import-confirmation.service.js'
import { isMockImportBatch } from './import-preview.service.js'

const FAILURES = new Map([
  ['INVALID_MOCK_BATCH', [400, 'รูปแบบแพ็กจำลอง IF01/IF02 ไม่ถูกต้อง']],
  ['INVALID_CONFIRMATION_INPUT', [400, 'ข้อมูลการยืนยันแพ็กไม่ถูกต้อง']],
  ['FORBIDDEN', [403, 'คุณไม่มีสิทธิ์ดำเนินการนี้']],
  ['BATCH_ID_CONFLICT', [409, 'รหัสแพ็กนี้ถูกใช้กับข้อมูลอื่นแล้ว']],
  ['IMPORT_NOT_READY', [409, 'แพ็กยังไม่พร้อมยืนยัน กรุณาตรวจแพ็กอีกครั้ง']],
  ['PREVIEW_CHANGED', [409, 'ผลตรวจเปลี่ยนไป กรุณาตรวจแพ็กอีกครั้ง']],
  ['IMPORT_BUSY', [409, 'กำลังมีคำขอยืนยัน กรุณาลองอีกครั้ง']],
])

function rejectImport(request, response, error) {
  const code = error instanceof ImportConfirmationError ? error.code
    : error?.code === '55P03' ? 'IMPORT_BUSY' : null
  const failure = FAILURES.get(code)
  if (!failure) throw error
  const [status, message] = failure
  return response.status(status).json({ code, message, request_id: request.requestId })
}

export function createMockImportRouter({
  webOrigin, requireSession, authorizationService, sessionService, mockImportTools,
}) {
  if (typeof requireSession !== 'function' || typeof mockImportTools?.preview !== 'function' ||
      typeof mockImportTools.confirmImport !== 'function') {
    throw new TypeError('Session middleware and mock import tools are required')
  }

  const router = Router()
  const guards = [
    createRequireOrigin({ webOrigin }),
    requireSession,
    createRequireRoles({ authorizationService, allowedRoles: ['system_admin'] }),
    createRequireCsrf({ sessionService }),
    createJsonBodyParser(),
  ]

  router.post('/mock-preview', ...guards, async (request, response) => {
    try {
      if (!isMockImportBatch(request.body)) throw new ImportConfirmationError('INVALID_MOCK_BATCH')
      return response.json(await mockImportTools.preview(request.body))
    } catch (error) {
      return rejectImport(request, response, error)
    }
  })

  router.post('/mock-confirm', ...guards, async (request, response) => {
    try {
      const result = await mockImportTools.confirmImport({
        actorUserId: request.auth?.userId,
        batch: request.body,
        previewFingerprint: request.get('X-Preview-Fingerprint'),
      })
      return response.json(result)
    } catch (error) {
      return rejectImport(request, response, error)
    }
  })

  return router
}
