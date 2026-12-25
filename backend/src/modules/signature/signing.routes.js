import { randomUUID } from 'node:crypto'
import { rateLimit } from 'express-rate-limit'
import { createJsonBodyParser } from '../../middleware/json-body.middleware.js'
import { MAX_PASSWORD_LENGTH } from '../../security/password-policy.js'
import { sendError } from '../courses/course-http.js'
import { MAX_REPORT_PDF_BYTES, sendReportPdf } from '../reports/report-http.js'
import { EVALUATION_BOX, FIELD_SIZES, FORMS, startingFields } from './form-fields.js'
import { readPdfPages, signPdf } from './pdf-signing.js'

const WIDTH = { min: 0.1, max: 0.5 }
const MAX_COMMENT_LENGTH = 500

const FAILURES = {
  signature_required: [409, 'SIGNATURE_REQUIRED', 'ยังไม่มีรูปลายเซ็น กรุณาอัปโหลดที่หน้าโปรไฟล์ก่อน'],
  signature_changed: [409, 'SIGNATURE_CHANGED', 'รูปลายเซ็นเปลี่ยนไประหว่างดำเนินการ กรุณาดูตัวอย่างแล้วลงลายเซ็นอีกครั้ง'],
  expired: [409, 'SIGNING_EXPIRED', 'ใช้เวลาสร้างสำเนานานเกินไป กรุณาลองอีกครั้ง'],
  unsupported: [422, 'PDF_NOT_SIGNABLE', 'ระบบลงลายเซ็นใน PDF ไฟล์นี้ไม่ได้ กรุณาเซ็นเองแล้วแนบไฟล์แทน'],
  too_large: [422, 'SIGNED_PDF_TOO_LARGE', 'สำเนาที่ลงลายเซ็นมีขนาดเกิน 5 MiB กรุณาเซ็นเองแล้วแนบไฟล์แทน'],
  comment_too_long: [422, 'SIGNING_COMMENT_TOO_LONG', 'ความเห็นยาวเกินสองบรรทัดของแบบฟอร์ม กรุณาย่อให้สั้นลง'],
  page_out_of_range: [400, 'INVALID_SIGNATURE_PLACEMENT', 'ตำแหน่งในเอกสารไม่ถูกต้อง'],
  invalid_details: [400, 'INVALID_SIGNING_DETAILS', 'กรุณาตรวจความเห็นและผลสรุปการประเมิน'],
}

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)
const hasOnly = (value, names) => isObject(value) && Object.keys(value).length === names.length && names.every((name) => Object.hasOwn(value, name))
const within = (number, min, max) => typeof number === 'number' && number >= min && number <= max
const isPage = (value) => Number.isInteger(value) && within(value, 1, 100_000)

function readFields(value, names) {
  if (!hasOnly(value, names)) return null
  return names.every((name) => {
    const field = value[name]
    return hasOnly(field, name === 'signature' ? ['page', 'x', 'y', 'width'] : ['page', 'x', 'y']) && isPage(field.page) &&
      within(field.x, 0, 1) && within(field.y, 0, 1) && (name !== 'signature' || within(field.width, WIDTH.min, WIDTH.max))
  }) ? value : null
}

// ความเห็นเว้นว่างได้ การขึ้นบรรทัดใหม่นับเป็นช่องว่าง เพราะระบบตัดบรรทัดตามแบบฟอร์มเอง
function readComment(value) {
  if (typeof value !== 'string' || !value.isWellFormed()) return null
  const text = value.replace(/\s+/g, ' ').trim()
  return [...text].length <= MAX_COMMENT_LENGTH && !/\p{Cc}/u.test(text) ? text : null
}

// นับเฉพาะครั้งที่รหัสผ่านผิด แยกตามบัญชีและรวมทุกหน้าที่ลงลายเซ็นได้ เพื่อไม่ให้ใช้ session ที่เปิดค้างไว้เดารหัสผ่าน
export const createSigningPasswordLimiter = () => rateLimit({
  windowMs: 60_000, limit: 5, identifier: 'p32-signing-password', standardHeaders: 'draft-8', legacyHeaders: false,
  skipSuccessfulRequests: true, requestWasSuccessful: (request, response) => response.locals.passwordRejected !== true,
  keyGenerator: (request) => request.auth.userId,
  handler: (request, response) => sendError(request, response, 429, 'PASSWORD_RATE_LIMITED', 'ใส่รหัสผ่านผิดหลายครั้ง กรุณารอ 1 นาทีแล้วลองใหม่'),
})

/**
 * เส้นทางลงลายเซ็นในเอกสารหนึ่งชนิด ใต้ path เดียวกัน: signature-layout, signature-preview และ signature-approval
 * form: ชื่อแบบใน form-fields.js; readTarget(request) คืนข้อมูลที่ส่งให้ getMaterial และ approve
 * failures: ข้อความเฉพาะเอกสารสำหรับ not_found และ not_pending
 */
export function addSigningRoutes(router, {
  path, form, validateTarget, requireMutation, limitPasswordAttempts, authService, readTarget, getMaterial, approve, failures,
}) {
  const parseJson = createJsonBodyParser()
  const known = { ...FAILURES, ...failures }
  const names = Object.keys(FORMS[form](1))
  const evaluations = names.includes('evaluation') ? Object.keys(EVALUATION_BOX.offsets) : []

  function fail(request, response, outcome) {
    if (!known[outcome]) throw new TypeError('Invalid signing outcome')
    return sendError(request, response, ...known[outcome])
  }

  // คืนชื่อความผิดพลาดเป็นข้อความ เมื่อข้อมูลไม่ครบ
  function readInput({ fields: rawFields, comment: rawComment, evaluation = null, ...extra }, evaluationRequired) {
    const fields = readFields(rawFields, names)
    if (fields === null) return 'page_out_of_range'
    const comment = readComment(rawComment)
    const valid = evaluation === null ? evaluations.length === 0 || !evaluationRequired : evaluations.includes(evaluation)
    return comment === null || !valid || Object.keys(extra).length > 0 ? 'invalid_details' : { fields, comment, evaluation }
  }

  router.get(path + '/signature-layout', validateTarget, async (request, response) => {
    const material = await getMaterial(readTarget(request))
    if (material.outcome !== 'ready') return fail(request, response, material.outcome)
    const { result: pages, failure } = await readPdfPages(material.pdf)
    if (failure) return fail(request, response, failure)
    return response.json({
      pages, fields: startingFields(form, material.memberCount, pages.length),
      sizes: Object.fromEntries(names.filter((name) => name !== 'signature').map((name) => [name, FIELD_SIZES[name]])),
    })
  })

  // เฉพาะหน้าที่เลือก มีคำว่าตัวอย่างแทนรหัสอ้างอิง และไม่บันทึกสิ่งใด ใช้ POST เพื่อไม่ให้ความเห็นอยู่ใน URL
  router.post(path + '/signature-preview', ...requireMutation, validateTarget, parseJson, async (request, response) => {
    const { page, ...rest } = request.body ?? {}
    const input = isPage(page) ? readInput(rest, false) : 'page_out_of_range'
    if (typeof input === 'string') return fail(request, response, input)
    const material = await getMaterial(readTarget(request))
    if (material.outcome !== 'ready') return fail(request, response, material.outcome)
    const { result, failure } = await signPdf({ ...material, ...input, reference: null, previewPage: page })
    return failure ? fail(request, response, failure) : sendReportPdf(response, 'signature-preview.pdf', result)
  })

  router.post(path + '/signature-approval', ...requireMutation, validateTarget, parseJson, limitPasswordAttempts, async (request, response) => {
    const { password, ...rest } = request.body ?? {}
    const input = readInput(rest, true)
    if (typeof input === 'string') return fail(request, response, input)
    if (typeof password !== 'string' || password === '' || [...password].length > MAX_PASSWORD_LENGTH ||
        !await authService.confirmPassword({ userId: request.auth.userId, password })) {
      response.locals.passwordRejected = true
      return sendError(request, response, 403, 'PASSWORD_INCORRECT', 'รหัสผ่านไม่ถูกต้อง ยังไม่ได้ลงลายเซ็น')
    }

    const target = readTarget(request)
    const material = await getMaterial(target)
    if (material.outcome !== 'ready') return fail(request, response, material.outcome)
    const reference = randomUUID()
    const { result, failure } = await signPdf({ ...material, ...input, reference })
    if (failure) return fail(request, response, failure)
    if (result.length > MAX_REPORT_PDF_BYTES) return fail(request, response, 'too_large')

    const outcome = await approve({
      ...target, comment: input.comment, pdf: Buffer.from(result), reference,
      signedAt: material.signedAt, signatureVersion: material.signatureVersion,
    })
    return outcome === 'approved' ? response.json({ reference }) : fail(request, response, outcome)
  })
}
