// PLAN-14 / FR-06.03–05: ผลประเมินทำโครงงานต่อและข้อยกเว้นของที่ปรึกษา แยกจากผลพิจารณาของผู้ดูแลรายวิชา
import { isUuid, readText, sendError } from '../courses/course-http.js'
import { createPdfUpload } from '../project-requests/pdf-upload.js'
import { readReportCursor, sendReportPdf } from '../reports/report-http.js'

const exceptionOutcomes = new Set(['granted', 'declined'])
const flags = new Set(['true', 'false'])
const chapterFields = ['chapter1Complete', 'chapter2Complete', 'chapter3Complete']

function invalid(request, response) {
  return sendError(request, response, 400, 'INVALID_CONTINUATION_ASSESSMENT',
    'กรุณาตรวจร้อยละความก้าวหน้า (0–100 ทศนิยมไม่เกิน 2 ตำแหน่ง) ผลบทที่ 1–3 ผลข้อยกเว้นพร้อมเหตุผล และหลักฐาน PDF')
}

function missing(request, response) {
  return sendError(request, response, 404, 'CONTINUATION_NOT_FOUND', 'ไม่พบคำขอหรือหลักฐานที่เข้าถึงได้')
}

function finish(request, response, result) {
  if (result === 'saved') return response.status(204).end()
  if (result === 'invalid') return invalid(request, response)
  if (result === 'not_found') return missing(request, response)
  if (result === 'conflict') {
    return sendError(request, response, 409, 'CONTINUATION_CHANGED', 'คำขอหรือผลประเมินเปลี่ยนแล้ว กรุณาโหลดข้อมูลล่าสุด')
  }
  if (result === 'not_applicable') {
    return sendError(request, response, 409, 'CONTINUATION_EXCEPTION_NOT_APPLICABLE',
      'ผลประเมินล่าสุดเข้าเกณฑ์ปกติแล้ว จึงไม่มีข้อยกเว้นให้บันทึก')
  }
  throw new TypeError('Unknown continuation assessment outcome')
}

// ลำดับผลประเมิน: 0 คือยังไม่มีผล
function readSequence(value) {
  return typeof value === 'string' && /^(0|[1-9]\d{0,8})$/.test(value) ? Number(value) : null
}

function readPercent(value) {
  return typeof value === 'string' && /^\d{1,3}(\.\d{1,2})?$/.test(value) && Number(value) <= 100 ? value : null
}

const parseAssessment = createPdfUpload({
  readFields(form) {
    const previous = readSequence(form.get('previous'))
    const progressPercent = readPercent(form.get('progressPercent'))
    const chapters = chapterFields.map((name) => form.get(name))
    return previous !== null && progressPercent !== null && chapters.every((value) => flags.has(value))
      ? { previous, progressPercent, chapters: chapters.map((value) => value === 'true') } : null
  },
  required: ['previous', 'progressPercent', ...chapterFields],
  files: ['pdf'],
  invalid,
})

const parseException = createPdfUpload({
  readFields(form) {
    const outcome = form.get('outcome')
    const reason = readText(form.get('reason'), 2000)
    return exceptionOutcomes.has(outcome) && reason ? { outcome, reason } : null
  },
  required: ['outcome', 'reason'],
  files: ['pdf'],
  invalid,
})

function validateRequest(request, response, next) {
  return isUuid(request.params.requestId) ? next() : invalid(request, response)
}

export function addAdvisorAssessmentRoutes(router, { write, repository }) {
  router.get('/', async (request, response) => {
    const after = readReportCursor(request.query)
    if (after === undefined) return invalid(request, response)
    response.set('Cache-Control', 'no-store')
    return response.json(await repository.listAdvisor(request.auth.userId, after))
  })
  router.get('/:requestId/form', validateRequest, async (request, response) => {
    const found = await repository.getAdvisorForm(request.auth.userId, request.params.requestId)
    if (found === null) return missing(request, response)
    return sendReportPdf(response, `continuation-${found.projectId}-v${found.versionNumber}-form.pdf`, found.pdf)
  })
  router.post('/:requestId/assessments', ...write, validateRequest, parseAssessment, async (request, response) =>
    finish(request, response, await repository.assess(request.auth.userId, request.params.requestId, request.body)))
  router.post('/:requestId/assessments/:sequence/exception', ...write, validateRequest, parseException, async (request, response) => {
    const sequence = readSequence(request.params.sequence)
    if (!sequence) return invalid(request, response)
    return finish(request, response,
      await repository.recordException(request.auth.userId, request.params.requestId, sequence, request.body))
  })
}

// สิทธิ์ตรวจซ้ำใน SQL ทุกครั้ง ชื่อไฟล์ใช้รหัสโครงงาน ฉบับคำขอ ชนิดและลำดับผลประเมิน ไม่ใช้ชื่อบุคคล
export function addAssessmentFileRoute(router, { role, repository }) {
  router.get('/:requestId/assessments/:sequence/:kind', validateRequest, async (request, response) => {
    const { requestId, kind } = request.params
    const sequence = readSequence(request.params.sequence)
    if (!sequence || (kind !== 'assessment' && kind !== 'exception')) return invalid(request, response)
    const found = await repository.getAssessmentFile(request.auth.userId, role, requestId, sequence, kind)
    if (found === null) return missing(request, response)
    return sendReportPdf(response, `continuation-${found.projectId}-v${found.versionNumber}-${kind}-${sequence}.pdf`, found.pdf)
  })
}
