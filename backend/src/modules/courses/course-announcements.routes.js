import { Router } from 'express'
import { createJsonBodyParser } from '../../middleware/json-body.middleware.js'
import { createRequireOrigin } from '../../middleware/origin.middleware.js'
import { createRequireCsrf } from '../auth/csrf.middleware.js'
import { createRequireRoles } from '../authorization/authorization.middleware.js'

import { isUuid, readText, sendError, validRevision } from './course-http.js'
import { parseAnnouncementImage } from './course-announcement-image.js'
import { sendPrivateFile } from '../project-requests/private-file.js'
const COURSE_PATH = '/:offeringId/announcements'
const ITEM_PATH = COURSE_PATH + '/:announcementId'

function invalid(request, response) {
  return sendError(request, response, 400, 'INVALID_COURSE_ANNOUNCEMENT', 'ข้อมูลประกาศหรือตัวชี้หน้าไม่ถูกต้อง')
}

function notFound(request, response) {
  return sendError(request, response, 404, 'COURSE_ANNOUNCEMENT_NOT_FOUND', 'ไม่พบรายวิชาหรือประกาศที่เข้าถึงได้')
}

function readCursor(query) {
  const { after } = query
  if (Object.keys(query).some((key) => key !== 'after') || (after !== undefined && !isUuid(after))) return undefined
  return after ?? null
}

function validateTarget(request, response, next) {
  const { offeringId, announcementId } = request.params
  if (!isUuid(offeringId) || (announcementId !== undefined && !isUuid(announcementId))) {
    return invalid(request, response)
  }
  return next()
}

function readWriteInput(body, action) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null
  const expected = action === 'archive' ? ['revision'] : ['title', 'content']
  if (action === 'edit') {
    expected.push('revision')
    if (body.removeImage === true) expected.push('removeImage')
  }
  const keys = Object.keys(body)
  if (keys.length !== expected.length || keys.some((key) => !expected.includes(key))) return null

  const revision = action === 'publish' ? null : body.revision
  if (action !== 'publish' && !validRevision(revision)) return null
  if (action === 'archive') return { revision, title: null, content: null }

  const title = readText(body.title, 120)
  const content = readText(body.content, 3000)
  return title && content ? { revision, title, content, removeImage: body.removeImage === true } : null
}

export function createCourseAnnouncementsRouter({
  webOrigin, requireSession, authorizationService, sessionService, courseAnnouncementsRepository,
}) {
  const router = Router()
  const requireOrigin = createRequireOrigin({ webOrigin })
  const requireCsrf = createRequireCsrf({ sessionService })
  const parseJson = createJsonBodyParser()
  const requireManager = createRequireRoles({ authorizationService, allowedRoles: ['course_manager'] })

  router.use(requireSession)

  router.get('/', async (request, response) => {
    const after = readCursor(request.query)
    if (after === undefined) return invalid(request, response)
    return response.json(await courseAnnouncementsRepository.listOfferings(request.auth.userId, after))
  })

  router.get(COURSE_PATH, validateTarget, async (request, response) => {
    const after = readCursor(request.query)
    if (after === undefined) return invalid(request, response)
    const page = await courseAnnouncementsRepository.listAnnouncements(request.auth.userId, request.params.offeringId, after)
    return page === null ? notFound(request, response) : response.json(page)
  })

  router.get(ITEM_PATH + '/image/:revision', validateTarget, async (request, response) => {
    const { offeringId, announcementId, revision } = request.params
    if (!/^[1-9][0-9]{0,9}$/.test(revision) || !validRevision(Number(revision))) return invalid(request, response)
    const image = await courseAnnouncementsRepository.getImage(request.auth.userId, offeringId, announcementId, Number(revision))
    if (image === null) return notFound(request, response)
    return sendPrivateFile(response, { contentType: 'image/webp', bytes: image })
  })

  function writeAnnouncement(action) {
    return async (request, response) => {
      const input = readWriteInput(request.body, action)
      if (!input) return invalid(request, response)
      const result = await courseAnnouncementsRepository.write({
        actorId: request.auth.userId,
        offeringId: request.params.offeringId,
        announcementId: request.params.announcementId ?? null,
        action,
        ...input,
        ...request.announcementImage,
      })
      if (result.outcome === 'saved') {
        return response.status(action === 'publish' ? 201 : 200).json({
          announcementId: result.announcement_id, revision: result.revision,
        })
      }
      if (result.outcome === 'not_found') return notFound(request, response)
      if (result.outcome === 'invalid') return invalid(request, response)
      if (result.outcome === 'conflict') {
        return sendError(request, response, 409, 'COURSE_ANNOUNCEMENT_CHANGED', 'ประกาศเปลี่ยนแปลงแล้ว กรุณาโหลดรายการล่าสุด')
      }
      throw new TypeError('Invalid course announcement write outcome')
    }
  }

  const writeGuards = [requireOrigin, requireManager, requireCsrf, validateTarget]
  const imageBody = (editing) => parseAnnouncementImage({ parseJson, repository: courseAnnouncementsRepository, editing })
  router.post(COURSE_PATH, ...writeGuards, imageBody(false), writeAnnouncement('publish'))
  router.put(ITEM_PATH, ...writeGuards, imageBody(true), writeAnnouncement('edit'))
  router.post(ITEM_PATH + '/archive', ...writeGuards, parseJson, writeAnnouncement('archive'))

  return router
}
