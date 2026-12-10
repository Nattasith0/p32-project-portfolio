import { raw } from 'express'
import { sendError } from '../courses/course-http.js'
import { isReportPdf, MAX_REPORT_PDF_BYTES } from '../reports/report-http.js'

export function createPdfUpload({ readFields, required, optional = [], files, invalid }) {
  const parseBody = raw({
    type: 'multipart/form-data',
    limit: MAX_REPORT_PDF_BYTES * files.length + 16 * 1024,
    inflate: false,
  })

  async function readBody(request, response, next) {
    let form
    try {
      form = await new Response(request.body, { headers: { 'Content-Type': request.get('Content-Type') } }).formData()
    } catch {
      return invalid(request, response)
    }
    if ([...form.keys()].some((key) => !required.includes(key) && !optional.includes(key) && !files.includes(key)) ||
        [...required, ...files].some((key) => form.getAll(key).length !== 1) ||
        optional.some((key) => form.getAll(key).length > 1)) return invalid(request, response)

    const fields = readFields(form)
    const attachments = files.map((name) => form.get(name))
    if (fields === null || attachments.some((file) => !(file instanceof File) || file.type !== 'application/pdf')) {
      return invalid(request, response)
    }
    if (attachments.some((file) => file.size > MAX_REPORT_PDF_BYTES)) {
      return sendError(request, response, 413, 'PAYLOAD_TOO_LARGE', 'ไฟล์ PDF ต้องมีขนาดไม่เกิน 5 MiB ต่อไฟล์')
    }
    const buffers = await Promise.all(attachments.map(async (file) => Buffer.from(await file.arrayBuffer())))
    if (buffers.some((pdf) => pdf.length < 9 || !isReportPdf(pdf))) return invalid(request, response)
    request.body = { ...fields, ...Object.fromEntries(files.map((name, index) => [name, buffers[index]])) }
    return next()
  }

  return (request, response, next) => {
    if (!request.is('multipart/form-data')) {
      return sendError(request, response, 415, 'UNSUPPORTED_MEDIA_TYPE', 'กรุณาแนบไฟล์ PDF')
    }
    return parseBody(request, response, (error) => {
      if (error) return next(error)
      return readBody(request, response, next).catch(next)
    })
  }
}
