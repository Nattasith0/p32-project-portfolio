import { raw } from 'express'
import sharp from 'sharp'
import { sendError } from '../courses/course-http.js'

export const MAX_AVATAR_BYTES = 2 * 1024 * 1024
const MAX_INPUT_PIXELS = 24_000_000
const AVATAR_SIZE = 512
const formats = new Map([['image/jpeg', 'jpeg'], ['image/png', 'png'], ['image/webp', 'webp']])
const parseMultipart = raw({ type: 'multipart/form-data', limit: MAX_AVATAR_BYTES + 16 * 1024, inflate: false })

export const AVATAR_REJECTED = 'ใช้รูปนี้ไม่ได้ กรุณาเลือกรูป JPEG, PNG หรือ WebP ที่ไม่ใช่ภาพเคลื่อนไหว ขนาดไม่เกิน 2 MiB และไม่เกิน 24 ล้านพิกเซล'

function reject(request, response) {
  return sendError(request, response, 400, 'INVALID_AVATAR_IMAGE', AVATAR_REJECTED)
}

// APNG ใช้ชนิดไฟล์ PNG เดิม จึงต้องหา acTL ก่อน IDAT เพราะ libvips อ่านเฉพาะเฟรมแรกและไม่รายงานว่าเคลื่อนไหว
export function isAnimatedPng(bytes) {
  let offset = 8
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset)
    const type = bytes.toString('latin1', offset + 4, offset + 8)
    if (type === 'acTL') return true
    if (type === 'IDAT' || type === 'IEND') return false
    offset += 12 + length
  }
  return false
}

export async function encodeAvatar(input, declaredType) {
  if (!formats.has(declaredType) || input.length === 0 || input.length > MAX_AVATAR_BYTES) return null
  try {
    const source = sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'warning' })
    const metadata = await source.metadata()
    // ชนิดต้องตรงทั้งจากเนื้อไฟล์และที่ประกาศ และต้องเป็นภาพนิ่งเฟรมเดียว
    if (metadata.format !== formats.get(declaredType) || (metadata.pages ?? 1) !== 1 ||
        (metadata.format === 'png' && isAnimatedPng(input))) return null
    // rotate() ใช้ EXIF orientation ก่อนครอบกลางเป็นสี่เหลี่ยมจัตุรัส; sharp ตัด metadata เดิมออกเมื่อเข้ารหัสใหม่
    return await source.rotate().resize({ width: AVATAR_SIZE, height: AVATAR_SIZE, fit: 'cover', position: 'centre' })
      .webp({ quality: 85 }).toBuffer()
  } catch {
    return null
  }
}

function readRevision(value) {
  if (typeof value !== 'string' || !/^(0|[1-9]\d{0,9})$/.test(value)) return null
  const revision = Number(value)
  return revision <= 2147483645 ? revision : null
}

// วางหลัง session, Origin และ CSRF แล้ว ผลที่ได้อยู่ใน request.avatarUpload = { revision, image }
export function parseAvatarUpload(request, response, next) {
  response.set('Cache-Control', 'no-store')
  if (!request.is('multipart/form-data')) return reject(request, response)
  return parseMultipart(request, response, async (error) => {
    if (error) return next(error)
    try {
      let form
      try {
        form = await new Response(request.body, { headers: { 'Content-Type': request.get('Content-Type') } }).formData()
      } catch {
        return reject(request, response)
      }
      const file = form.get('image')
      const revision = readRevision(form.get('revision'))
      if ([...form.keys()].length !== 2 || revision === null || !(file instanceof File)) return reject(request, response)
      if (file.size > MAX_AVATAR_BYTES) {
        return sendError(request, response, 413, 'PAYLOAD_TOO_LARGE', 'รูปโปรไฟล์ต้องมีขนาดไม่เกิน 2 MiB')
      }
      const image = await encodeAvatar(Buffer.from(await file.arrayBuffer()), file.type)
      if (image === null) return reject(request, response)
      request.avatarUpload = { revision, image }
      return next()
    } catch (failure) {
      return next(failure)
    }
  })
}
