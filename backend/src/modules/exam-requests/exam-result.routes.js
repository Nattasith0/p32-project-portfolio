import { createJsonBodyParser } from '../../middleware/json-body.middleware.js'
import { isUuid, readText, sendError, validRevision } from '../courses/course-http.js'
import { createPdfUpload } from '../project-requests/pdf-upload.js'
import { sendReportPdf } from '../reports/report-http.js'

function invalid(request, response) {
  return sendError(request, response, 400, 'INVALID_EXAM_RESULT', 'กรุณาตรวจข้อมูลผลสอบและเอกสารประเมิน')
}

function missing(request, response) {
  return sendError(request, response, 404, 'EXAM_RESULT_NOT_FOUND', 'ไม่พบผลสอบหรือรายการที่ได้รับสิทธิ์')
}

function validateRequest(request, response, next) {
  return isUuid(request.params.requestId) ? next() : invalid(request, response)
}

function finish(request, response, result) {
  if (result === 'not_found') return missing(request, response)
  if (result === 'invalid') return invalid(request, response)
  if (result === 'conflict') {
    return sendError(request, response, 409, 'EXAM_RESULT_CONFLICT', 'กำหนดสอบหรือผลสอบเปลี่ยนแล้ว กรุณาโหลดข้อมูลล่าสุด')
  }
  if (result !== 'saved') throw new TypeError('Unknown exam result outcome')
  return response.status(204).end()
}

const parseResult = createPdfUpload({
  readFields(form) {
    const outcome = form.get('outcome')
    const rawNote = form.get('note')
    const note = rawNote === null || rawNote === '' ? null : readText(rawNote, 2000)
    const revision = form.get('revision')
    if (!['passed', 'passed_with_revisions', 'failed'].includes(outcome) ||
        ((outcome !== 'passed' || (rawNote !== null && rawNote !== '')) && !note) ||
        typeof revision !== 'string' || !/^[1-9]\d{0,9}$/.test(revision) || !validRevision(Number(revision)) ||
        form.get('confirmed') !== 'true') return null
    return { outcome, note, revision: Number(revision) }
  },
  required: ['outcome', 'revision', 'confirmed'],
  optional: ['note'],
  files: ['assessment'],
  invalid,
})

export function registerExamResultRoutes(router, { role, requireOrigin, requireCsrf, examRequestRepository }) {
  if (role === 'student') return

  if (role === 'course_manager') {
    router.put('/:requestId/result-recorder', requireOrigin, requireCsrf, validateRequest, createJsonBodyParser(),
      async (request, response) => {
        const { revision, username, ...extra } = request.body ?? {}
        const account = username === null ? null : readText(username, 128)
        if (!validRevision(revision) || (username !== null && !account) || Object.keys(extra).length) {
          return invalid(request, response)
        }
        const result = await examRequestRepository.setResultRecorder(
          request.auth.userId, request.params.requestId, revision, account?.toLowerCase() ?? null,
        )
        return finish(request, response, result)
      })
  }

  router.post('/:requestId/result', requireOrigin, requireCsrf, validateRequest, parseResult, async (request, response) => {
    const result = await examRequestRepository.recordExamResult(request.auth.userId, role, request.params.requestId, request.body)
    return finish(request, response, result)
  })

  router.get('/:requestId/assessment/:revision', validateRequest, async (request, response) => {
    const { requestId, revision } = request.params
    if (!/^[1-9]\d{0,9}$/.test(revision) || !validRevision(Number(revision))) return invalid(request, response)
    const pdf = await examRequestRepository.getAssessment(request.auth.userId, role, requestId, Number(revision))
    return pdf === null ? missing(request, response) : sendReportPdf(response, 'exam-assessment.pdf', pdf)
  })
}
