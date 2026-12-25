import { Router } from 'express'
import { createJsonBodyParser } from '../../middleware/json-body.middleware.js'
import { createRequireOrigin } from '../../middleware/origin.middleware.js'
import { createRequireCsrf } from '../auth/csrf.middleware.js'
import { createRequireRoles } from '../authorization/authorization.middleware.js'
import { isUuid, readText, sendError, validRevision } from '../courses/course-http.js'
import { createPdfUpload } from '../project-requests/pdf-upload.js'
import { readReportCursor, sendReportPdf } from '../reports/report-http.js'

const fields = ['revision', 'title', 'summary', 'contribution', 'skills', 'collaborators']

function readDraft(body) {
  if (!body || Object.keys(body).some((field) => !fields.includes(field))) return null
  const { revision, skills: rawSkills } = body
  if (!Number.isInteger(revision) || revision < 0 || revision >= 2147483647 ||
      !Array.isArray(rawSkills) || rawSkills.length < 1 || rawSkills.length > 10) return null

  const title = readText(body.title, 200)
  const summary = readText(body.summary, 2000)
  const contribution = readText(body.contribution, 1000)
  const skills = rawSkills.map((skill) => readText(skill, 60))
  const collaborators = body.collaborators == null ? null : readText(body.collaborators, 500)
  if (!title || !summary || !contribution || skills.some((skill) => !skill) ||
      (body.collaborators != null && !collaborators)) return null

  return { revision, title, summary, contribution, skills, collaborators }
}

function invalid(request, response) {
  return sendError(request, response, 400, 'INVALID_PORTFOLIO_DRAFT', 'กรุณาตรวจข้อมูลผลงานและทักษะ')
}

function invalidAttachment(request, response) {
  return sendError(request, response, 400, 'INVALID_PORTFOLIO_ATTACHMENT', 'กรุณาตรวจไฟล์ PDF และยืนยันสิทธิ์เผยแพร่')
}

function invalidSharing(request, response) {
  return sendError(request, response, 400, 'INVALID_PORTFOLIO_SHARING', 'กรุณาตรวจตัวเลือกการเปิดชมและไฟล์แนบ')
}

const upload = createPdfUpload({
  required: ['revision', 'rightsConfirmed'],
  files: ['pdf'],
  invalid: invalidAttachment,
  readFields(form) {
    const value = form.get('revision')
    if (typeof value !== 'string' || !/^[1-9]\d{0,9}$/.test(value) || !validRevision(Number(value)) ||
        form.get('rightsConfirmed') !== 'true') return null
    return { revision: Number(value) }
  },
})

function missing(request, response) {
  return sendError(request, response, 404, 'PORTFOLIO_PROJECT_NOT_FOUND', 'ไม่พบโครงงานที่คุณมีสิทธิ์เข้าถึง')
}

function saveResult(request, response, result) {
  if (result === 'not_found') return missing(request, response)
  if (result === 'invalid') return invalid(request, response)
  if (result === 'conflict') {
    return sendError(request, response, 409, 'PORTFOLIO_DRAFT_CHANGED', 'ฉบับร่างเปลี่ยนแล้ว กรุณาโหลดข้อมูลล่าสุด')
  }
  if (result !== 'saved') throw new TypeError('Unknown portfolio draft outcome')
  return response.status(204).end()
}

export function createPortfolioRouter({ webOrigin, requireSession, authorizationService, sessionService, repository }) {
  const router = Router()
  router.use(requireSession, createRequireRoles({ authorizationService, allowedRoles: ['student'] }))
  const write = [createRequireOrigin({ webOrigin }), createRequireCsrf({ sessionService })]
  const validate = (request, response, next) => isUuid(request.params.projectId) ? next() : invalid(request, response)

  router.get('/projects', async (request, response) => {
    const { view, ...query } = request.query
    const after = readReportCursor(query)
    if (after === undefined || (view !== undefined && view !== 'preview')) return invalid(request, response)
    return response.json(await repository.list(request.auth.userId, after, view === 'preview'))
  })

  router.put('/projects/:projectId/preview-selection', ...write, validate, createJsonBodyParser(), async (request, response) => {
    const { revision, showInPreview, ...extra } = request.body ?? {}
    if (!validRevision(revision) || typeof showInPreview !== 'boolean' || Object.keys(extra).length) {
      return invalid(request, response)
    }
    return saveResult(request, response, await repository.select(request.auth.userId, request.params.projectId, revision, showInPreview))
  })

  router.put('/projects/:projectId/sharing', ...write, validate, createJsonBodyParser(), async (request, response) => {
    const { revision, shareWork, shareFile, ...extra } = request.body ?? {}
    if (!validRevision(revision) || typeof shareWork !== 'boolean' || typeof shareFile !== 'boolean' ||
        (shareFile && !shareWork) || Object.keys(extra).length) return invalidSharing(request, response)
    const result = await repository.setSharing(request.auth.userId, request.params.projectId, revision, shareWork, shareFile)
    if (result === 'consent_required') {
      return sendError(request, response, 403, 'CONSENT_REQUIRED', 'ต้องให้ความยินยอมเรื่องการแชร์ Portfolio ก่อนเปิดแชร์')
    }
    return result === 'invalid' ? invalidSharing(request, response) : saveResult(request, response, result)
  })

  router.get('/projects/:projectId/attachment', validate, async (request, response) => {
    const pdf = await repository.getAttachment(request.auth.userId, request.params.projectId)
    if (pdf === null) return sendError(request, response, 404, 'PORTFOLIO_ATTACHMENT_NOT_FOUND', 'ไม่พบไฟล์ที่คุณเปิดได้')
    response.set('Cache-Control', 'no-store')
    return sendReportPdf(response, 'portfolio.pdf', pdf)
  })

  router.put('/projects/:projectId/attachment', ...write, validate, upload, async (request, response) => {
    const result = await repository.setAttachment(
      request.auth.userId, request.params.projectId, request.body.revision, request.body.pdf, true,
    )
    return result === 'invalid' ? invalidAttachment(request, response) : saveResult(request, response, result)
  })

  router.delete('/projects/:projectId/attachment', ...write, validate, createJsonBodyParser(), async (request, response) => {
    const { revision, ...extra } = request.body ?? {}
    if (!validRevision(revision) || Object.keys(extra).length) return invalidAttachment(request, response)
    return saveResult(request, response, await repository.setAttachment(
      request.auth.userId, request.params.projectId, revision, null, false,
    ))
  })

  router.get('/projects/:projectId', validate, async (request, response) => {
    const data = await repository.get(request.auth.userId, request.params.projectId)
    return data === null ? missing(request, response) : response.json(data)
  })

  router.put('/projects/:projectId', ...write, validate, createJsonBodyParser(32 * 1024), async (request, response) => {
    const body = readDraft(request.body)
    if (!body) return invalid(request, response)
    const result = await repository.save(request.auth.userId, request.params.projectId, body)
    return saveResult(request, response, result)
  })

  return router
}
