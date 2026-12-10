import { readFile } from 'node:fs/promises'
import { raw, Router } from 'express'
import { createJsonBodyParser } from '../../middleware/json-body.middleware.js'
import { createRequireOrigin } from '../../middleware/origin.middleware.js'
import { createRequireCsrf } from '../auth/csrf.middleware.js'
import { createRequireRoles } from '../authorization/authorization.middleware.js'
import { isReportPdf, MAX_REPORT_PDF_BYTES, sendReportPdf } from '../reports/report-http.js'
import { sendPrivateFile } from '../project-requests/private-file.js'
import { isUuid, readText, sendError } from './course-http.js'

const categories = new Set(['guide', 'regulation', 'form'])
const parseMultipart = raw({ type: 'multipart/form-data', limit: MAX_REPORT_PDF_BYTES + 16 * 1024, inflate: false })

function invalid(request, response) {
  return sendError(request, response, 400, 'INVALID_COURSE_DOCUMENT', 'ข้อมูลเอกสารไม่ถูกต้อง กรุณาตรวจหัวข้อ หมวดหมู่ และไฟล์ PDF')
}

function notFound(request, response) {
  return sendError(request, response, 404, 'COURSE_DOCUMENT_NOT_FOUND', 'ไม่พบรายวิชาหรือเอกสารที่เข้าถึงได้')
}

function isDocumentRevision(value) {
  return Number.isInteger(value) && value > 0 && value <= 2147483647
}

function readRevision(value) {
  if (typeof value !== 'string' || !/^[1-9][0-9]{0,9}$/.test(value) || !isDocumentRevision(Number(value))) return null
  return Number(value)
}

function validateTarget(request, response, next) {
  const { offeringId, documentId } = request.params
  if (!isUuid(offeringId) || (documentId !== undefined && !isUuid(documentId))) return invalid(request, response)
  return next()
}

async function readUpload(request, response, next, replacing) {
  let form
  try {
    form = await new Response(request.body, { headers: { 'Content-Type': request.get('Content-Type') } }).formData()
  } catch {
    return invalid(request, response)
  }

  const expected = replacing ? ['title', 'category', 'pdf', 'revision'] : ['title', 'category', 'pdf']
  if ([...form.keys()].length !== expected.length || expected.some((key) => form.getAll(key).length !== 1)) {
    return invalid(request, response)
  }
  const title = readText(form.get('title'), 120)
  const category = form.get('category')
  const file = form.get('pdf')
  const revision = replacing ? readRevision(form.get('revision')) : null
  if (!title || !categories.has(category) || !(file instanceof File) || (replacing && revision === null)) {
    return invalid(request, response)
  }
  if (file.size > MAX_REPORT_PDF_BYTES) {
    return sendError(request, response, 413, 'PAYLOAD_TOO_LARGE', 'ไฟล์ PDF ต้องมีขนาดไม่เกิน 5 MiB')
  }
  const pdf = Buffer.from(await file.arrayBuffer())
  if (file.type !== 'application/pdf' || !isReportPdf(pdf)) return invalid(request, response)
  request.body = { title, category, revision, pdf }
  return next()
}

export function createCourseFormTemplatesRouter({ requireSession, courseDocumentsRepository }) {
  const router = Router()
  const formCodes = new Set(['ENG.P.01', 'ENG.P.02', 'ENG.P.03'])
  const directory = new URL('../../../assets/engse212-2569-2/', import.meta.url)

  router.get('/:formCode', requireSession, async (request, response) => {
    const { formCode } = request.params
    if (!formCodes.has(formCode) || !await courseDocumentsRepository.canReadEngse212Forms(request.auth.userId)) {
      return notFound(request, response)
    }

    const filename = formCode + '.docx'
    const document = await readFile(new URL(filename, directory))
    return sendPrivateFile(response, {
      filename,
      contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      bytes: document,
    })
  })

  return router
}

export function createCourseDocumentsRouter({
  webOrigin, requireSession, authorizationService, sessionService, courseDocumentsRepository,
}) {
  const router = Router({ mergeParams: true })
  const requireOrigin = createRequireOrigin({ webOrigin })
  const requireCsrf = createRequireCsrf({ sessionService })
  const requireManager = createRequireRoles({ authorizationService, allowedRoles: ['course_manager'] })
  const parseJson = createJsonBodyParser()

  router.use(requireSession)

  router.get('/', validateTarget, async (request, response) => {
    const { after } = request.query
    if (Object.keys(request.query).some((key) => key !== 'after') || (after !== undefined && !isUuid(after))) {
      return invalid(request, response)
    }
    const page = await courseDocumentsRepository.listDocuments(request.auth.userId, request.params.offeringId, after ?? null)
    return page === null ? notFound(request, response) : response.json(page)
  })

  router.get('/:documentId/pdf/:revision', validateTarget, async (request, response) => {
    const { offeringId, documentId } = request.params
    const revision = readRevision(request.params.revision)
    if (revision === null) return invalid(request, response)
    const pdf = await courseDocumentsRepository.getPdf(request.auth.userId, offeringId, documentId, revision)
    if (pdf === null) return notFound(request, response)
    return sendReportPdf(response, 'course-document.pdf', pdf)
  })

  function parseUpload(replacing) {
    return async (request, response, next) => {
      const scope = await courseDocumentsRepository.listDocuments(request.auth.userId, request.params.offeringId, null)
      if (!scope?.canManage) return notFound(request, response)
      if (!request.is('multipart/form-data')) {
        return sendError(request, response, 415, 'UNSUPPORTED_MEDIA_TYPE', 'กรุณาแนบไฟล์ PDF')
      }
      return parseMultipart(request, response, (error) => {
        if (error) return next(error)
        return readUpload(request, response, next, replacing).catch(next)
      })
    }
  }

  function writeDocument(action) {
    return async (request, response) => {
      const body = request.body
      if (action === 'archive' && (!body || Object.keys(body).length !== 1 || !isDocumentRevision(body.revision))) {
        return invalid(request, response)
      }
      const result = await courseDocumentsRepository.write({
        actorId: request.auth.userId,
        offeringId: request.params.offeringId,
        documentId: request.params.documentId ?? null,
        action,
        ...body,
      })
      if (result.outcome === 'saved') {
        return response.status(action === 'publish' ? 201 : 200).json({
          documentId: result.document_id, revision: result.revision,
        })
      }
      if (result.outcome === 'not_found') return notFound(request, response)
      if (result.outcome === 'invalid') return invalid(request, response)
      if (result.outcome === 'conflict') {
        return sendError(request, response, 409, 'COURSE_DOCUMENT_CHANGED', 'เอกสารเปลี่ยนแปลงแล้ว กรุณาโหลดรายการล่าสุด')
      }
      throw new TypeError('Invalid course document write outcome')
    }
  }

  const guards = [requireOrigin, requireManager, requireCsrf, validateTarget]
  router.post('/', ...guards, parseUpload(false), writeDocument('publish'))
  router.put('/:documentId', ...guards, parseUpload(true), writeDocument('replace'))
  router.post('/:documentId/archive', ...guards, parseJson, writeDocument('archive'))

  return router
}
