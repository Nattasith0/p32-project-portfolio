// PLAN-10 / FR-13.02–13.04: หลักฐานเข้าเล่มและส่งให้อาจารย์ ติดตั้งบน router เล่มของนักศึกษาและผู้ดูแลรายวิชาเท่านั้น
// สิทธิ์ รุ่นที่อ้าง และลำดับฉบับตรวจซ้ำใน SQL ทุกครั้ง ที่นี่ตรวจเฉพาะรูปแบบคำขอ
import { createJsonBodyParser } from '../../middleware/json-body.middleware.js'
import { readText, sendError } from '../courses/course-http.js'
import { createPdfUpload } from '../project-requests/pdf-upload.js'
import { sendReportPdf } from '../reports/report-http.js'

function invalid(request, response) {
  return sendError(request, response, 400, 'INVALID_THESIS_RECEIPT', 'กรุณาตรวจข้อมูลหลักฐานส่งเล่ม ผลตรวจ และเหตุผล')
}

const failures = {
  not_found: [404, 'THESIS_NOT_AVAILABLE', 'ไม่พบเล่มที่เข้าถึงได้หรือยังไม่ถึงขั้นตรวจเล่ม'],
  not_approved: [409, 'THESIS_RECEIPT_VERSION_NOT_APPROVED', 'อ้างได้เฉพาะเล่มรุ่นที่อนุมัติเข้าเล่มแล้ว กรุณาโหลดข้อมูลล่าสุด'],
  conflict: [409, 'THESIS_RECEIPT_CONFLICT', 'สถานะหลักฐานส่งเล่มเปลี่ยนแล้ว กรุณาโหลดข้อมูลล่าสุด'],
}

function sendFailure(request, response, result) {
  if (result === 'invalid') return invalid(request, response)
  if (!Object.hasOwn(failures, result)) throw new TypeError('Unknown thesis receipt outcome')
  return sendError(request, response, ...failures[result])
}

const upload = (readNumber) => createPdfUpload({
  readFields(form) {
    const thesisVersion = readNumber(form.get('thesisVersion'))
    const previous = readNumber(form.get('previous'))
    return thesisVersion && previous !== null ? { thesisVersion, previous } : null
  },
  required: ['thesisVersion', 'previous'],
  files: ['pdf'],
  invalid,
})

export function addThesisReceiptRoutes(router, { repository, role, write, readNumber, validateRequest }) {
  if (role === 'student') {
    router.post('/:requestId/receipts', ...write, upload(readNumber), async (request, response) => {
      const result = await repository.submitReceipt(request.auth.userId, request.params.requestId, request.body)
      return result === 'saved'
        ? response.status(201).json({ sequence: request.body.previous + 1 })
        : sendFailure(request, response, result)
    })
  }

  if (role === 'course_manager') {
    router.post('/:requestId/receipts/:sequence/review', ...write, createJsonBodyParser(16 * 1024), async (request, response) => {
      const sequence = readNumber(request.params.sequence)
      const { outcome, reason: rawReason, ...extra } = request.body ?? {}
      const given = rawReason != null && rawReason !== ''
      const reason = given ? readText(rawReason, 2000) : null
      if (!sequence || Object.keys(extra).length || !['accepted', 'returned'].includes(outcome) ||
          (given && !reason) || (outcome === 'returned' && !reason)) return invalid(request, response)
      const result = await repository.reviewReceipt(request.auth.userId, request.params.requestId, sequence, outcome, reason)
      return result === 'saved' ? response.status(204).end() : sendFailure(request, response, result)
    })
  }

  router.get('/:requestId/receipts', validateRequest, async (request, response) => {
    const { before } = request.query
    const sequence = before === undefined ? null : readNumber(before)
    if (Object.keys(request.query).some((key) => key !== 'before') || (before !== undefined && !sequence)) return invalid(request, response)
    const data = await repository.getReceipts(request.auth.userId, role, request.params.requestId, sequence)
    if (data === null) return sendFailure(request, response, 'not_found')
    response.set('Cache-Control', 'no-store')
    return response.json(data)
  })

  router.get('/:requestId/receipts/:sequence/pdf', validateRequest, async (request, response) => {
    const sequence = readNumber(request.params.sequence)
    if (!sequence) return invalid(request, response)
    const requestId = request.params.requestId.toLowerCase()
    const pdf = await repository.getReceiptPdf(request.auth.userId, role, requestId, sequence)
    if (pdf === null) return sendFailure(request, response, 'not_found')
    return sendReportPdf(response, `thesis-receipt-${requestId}-v${sequence}.pdf`, pdf)
  })
}
