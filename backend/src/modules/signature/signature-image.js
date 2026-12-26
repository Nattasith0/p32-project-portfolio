import { raw } from 'express'
import sharp from 'sharp'
import { sendError } from '../courses/course-http.js'
import { isAnimatedPng } from '../profile/avatar-image.js'

export const MAX_SIGNATURE_BYTES = 1024 * 1024
const MAX_INPUT_PIXELS = 24_000_000
const MAX_SIZE = { width: 1200, height: 600 }
const parseMultipart = raw({ type: 'multipart/form-data', limit: MAX_SIGNATURE_BYTES + 16 * 1024, inflate: false })

const REJECTED = 'ใช้รูปนี้ไม่ได้ กรุณาเลือกรูปลายเซ็นเป็นไฟล์ PNG ภาพนิ่งที่มองเห็นลายเซ็นบนพื้นขาว ขนาดไม่เกิน 1 MiB'

function reject(request, response) {
  return sendError(request, response, 400, 'INVALID_SIGNATURE_IMAGE', REJECTED)
}

async function encodeSignature(input, declaredType) {
  if (declaredType !== 'image/png' || input.length === 0) return null
  try {
    const source = sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'warning' })
    if ((await source.metadata()).format !== 'png' || isAnimatedPng(input)) return null
    // sharp ตัด metadata เดิมออกเมื่อเข้ารหัสใหม่ และคงพื้นหลังโปร่งใสไว้
    const image = await source.rotate().resize({ ...MAX_SIZE, fit: 'inside', withoutEnlargement: true })
      .png({ compressionLevel: 9 }).toBuffer()
    // เอกสารเป็นพื้นขาว ถ้าวางแล้วเห็นเป็นสีเดียวทั้งภาพแปลว่าไม่มีลายเซ็นให้เห็น
    // stats() อ่านจากภาพต้นทาง จึงต้องวางบนพื้นขาวเป็นไฟล์ใหม่ก่อน
    const onPaper = await sharp(image).flatten({ background: '#fff' }).png().toBuffer()
    const { channels } = await sharp(onPaper).stats()
    if (channels.every(({ min, max }) => min === max)) return null
    return image.length <= MAX_SIGNATURE_BYTES ? image : null
  } catch {
    return null
  }
}

// วางหลังตรวจ session, Origin, CSRF และบทบาทแล้ว ผลที่ได้อยู่ใน request.signatureImage
export function parseSignatureUpload(request, response, next) {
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
      if ([...form.keys()].length !== 1 || !(file instanceof File)) return reject(request, response)
      if (file.size > MAX_SIGNATURE_BYTES) {
        return sendError(request, response, 413, 'PAYLOAD_TOO_LARGE', 'รูปลายเซ็นต้องมีขนาดไม่เกิน 1 MiB')
      }
      const image = await encodeSignature(Buffer.from(await file.arrayBuffer()), file.type)
      if (image === null) return reject(request, response)
      request.signatureImage = image
      return next()
    } catch (failure) {
      return next(failure)
    }
  })
}
