import { raw } from 'express'
import { readText } from '../courses/course-http.js'
import { isReportPdf, MAX_REPORT_PDF_BYTES, parseReportPdf, sendReportError } from './report-http.js'

const parseMultipart = raw({ type: 'multipart/form-data', limit: MAX_REPORT_PDF_BYTES + 32 * 1024, inflate: false })

function invalidProgress(request, response) {
  return sendReportError(request, response, 400, 'INVALID_REPORT_PROGRESS',
    'กรุณากรอกสรุปผลการดำเนินงานและงานที่จะทำต่อ ช่องละ 1–2,000 ตัวอักษร พร้อมแนบ PDF หนึ่งไฟล์')
}

export function parseStudentReport(request, response, next) {
  if (!request.is('multipart/form-data')) return parseReportPdf(request, response, next)

  return parseMultipart(request, response, (error) => {
    if (error) return next(error)
    return readMultipartReport(request, response, next).catch(next)
  })
}

async function readMultipartReport(request, response, next) {
  let form
  try {
    form = await new Response(request.body, {
      headers: { 'Content-Type': request.get('Content-Type') },
    }).formData()
  } catch {
    return invalidProgress(request, response)
  }

  const progressSummary = readText(form.get('progressSummary'), 2000)
  const nextSteps = readText(form.get('nextSteps'), 2000)
  const file = form.get('pdf')
  if ([...form.keys()].length !== 3 || !progressSummary || !nextSteps || !(file instanceof File)) {
    return invalidProgress(request, response)
  }
  if (file.size > MAX_REPORT_PDF_BYTES) {
    return sendReportError(request, response, 413, 'PAYLOAD_TOO_LARGE', 'ไฟล์ PDF ต้องมีขนาดไม่เกิน 5 MiB')
  }
  const pdf = Buffer.from(await file.arrayBuffer())
  if (file.type !== 'application/pdf' || !isReportPdf(pdf)) {
    return sendReportError(request, response, 400, 'INVALID_REPORT_PDF', 'กรุณาส่งไฟล์ PDF ที่ถูกต้อง')
  }

  request.body = pdf
  request.reportProgress = { progressSummary, nextSteps }
  return next()
}

export function projectReportProgress(row) {
  return row.progress_summary == null ? {} : {
    progress: { progressSummary: row.progress_summary, nextSteps: row.next_steps },
  }
}
