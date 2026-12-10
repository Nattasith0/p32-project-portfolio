import { raw } from 'express'
import sharp from 'sharp'
import { readText, sendError, validRevision } from './course-http.js'

const MAX_IMAGE_BYTES = 3 * 1024 * 1024
const formats = new Map([['image/jpeg', 'jpeg'], ['image/png', 'png']])
const parseMultipart = raw({ type: 'multipart/form-data', limit: MAX_IMAGE_BYTES + 16 * 1024, inflate: false })

function invalid(request, response) {
  return sendError(request, response, 400, 'INVALID_ANNOUNCEMENT_IMAGE', 'กรุณาเลือกรูป JPEG หรือ PNG ที่ถูกต้องและระบุคำอธิบายภาพ')
}

async function readImage(request, response, next, editing) {
  let form
  try {
    form = await new Response(request.body, { headers: { 'Content-Type': request.get('Content-Type') } }).formData()
  } catch {
    return invalid(request, response)
  }

  const image = form.get('image')
  const imageAlt = readText(form.get('imageAlt'), 180)
  const title = readText(form.get('title'), 120)
  const content = readText(form.get('content'), 3000)
  const revision = editing ? Number(form.get('revision')) : null
  if ([...form.keys()].length !== (editing ? 5 : 4) || !imageAlt || !title || !content ||
      (editing && !validRevision(revision)) || !(image instanceof File) || !formats.has(image.type)) {
    return invalid(request, response)
  }
  if (image.size > MAX_IMAGE_BYTES) {
    return sendError(request, response, 413, 'PAYLOAD_TOO_LARGE', 'รูปประกาศต้องมีขนาดไม่เกิน 3 MiB')
  }

  try {
    const source = sharp(Buffer.from(await image.arrayBuffer()), { limitInputPixels: 16000000, failOn: 'warning' })
    const metadata = await source.metadata()
    if (metadata.format !== formats.get(image.type) || (metadata.pages ?? 1) !== 1) {
      return invalid(request, response)
    }
    const imageWebp = await source.rotate().resize({
      width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true,
    }).webp({ quality: 82 }).toBuffer()
    if (imageWebp.length > MAX_IMAGE_BYTES) return invalid(request, response)
    request.announcementImage = { imageWebp, imageAlt }
  } catch {
    return invalid(request, response)
  }

  request.body = editing ? { title, content, revision } : { title, content }
  return next()
}

export function parseAnnouncementImage({ parseJson, repository, editing }) {
  return async (request, response, next) => {
    if (!request.is('multipart/form-data')) return parseJson(request, response, next)

    const page = await repository.listAnnouncements(request.auth.userId, request.params.offeringId, null)
    if (!page?.canManage) {
      return sendError(request, response, 404, 'COURSE_ANNOUNCEMENT_NOT_FOUND', 'ไม่พบรายวิชาหรือประกาศที่เข้าถึงได้')
    }

    return parseMultipart(request, response, (error) => {
      if (error) return next(error)
      return readImage(request, response, next, editing).catch(next)
    })
  }
}
