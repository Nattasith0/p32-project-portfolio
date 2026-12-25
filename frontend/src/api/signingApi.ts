import { getSessionCsrfToken } from './authApi'
import { reviewReportPath } from './reportReviewApi'
import type { ReviewReportTarget } from './reportReviewApi'

/** page เริ่มที่ 1 ส่วน x, y (มุมซ้ายบน) และ width เป็นสัดส่วน 0–1 ของหน้าที่ผู้อ่านเห็น */
export type FieldPosition = { page: number; x: number; y: number }
export type FieldName = 'signature' | 'comment' | 'evaluation' | 'date'
/** evaluation มีเฉพาะ ENG.P.01 */
export type SigningFields = {
  signature: FieldPosition & { width: number }
  comment: FieldPosition
  evaluation?: FieldPosition
  date: FieldPosition
}
type Size = { width: number; height: number }
export type SigningLayout = { pages: Size[]; fields: SigningFields; sizes: Partial<Record<FieldName, Size>> }

export const EVALUATIONS = [
  ['excellent', 'ดีมาก'], ['good', 'ดี'], ['fair', 'ปานกลาง'], ['pass', 'พอใช้'], ['improve', 'ปรับปรุง'],
] as const
export type Evaluation = typeof EVALUATIONS[number][0]
export type SigningInput = { fields: SigningFields; comment: string; evaluation: Evaluation | null }

export const SIGNATURE_WIDTH = { min: 0.1, max: 0.5 }
export const MAX_COMMENT_LENGTH = 500
// ความสูงของกรอบเทียบกับความกว้าง ต้องตรงกับ BOX_RATIO ใน pdf-stamp.js ของ Backend
const BLOCK_RATIO = 0.4

export class SigningApiError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super('Signing request failed')
    this.name = 'SigningApiError'
  }
}

const options = { credentials: 'same-origin', cache: 'no-store', redirect: 'error' } as const
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isWithin = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && value >= min && value <= max
const isSize = (value: unknown, max: number): value is Size =>
  isRecord(value) && isWithin(value.width, 0, max) && isWithin(value.height, 0, max) && value.width > 0 && value.height > 0

export const reportSigningPath = (report: ReviewReportTarget) => reviewReportPath('advisor', report)

export function examSigningPath(requestId: string) {
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(requestId)) throw new TypeError('Invalid exam request target')
  return `/api/v1/advisor/exam-requests/${requestId.toLowerCase()}`
}

async function readError(response: Response) {
  const data: unknown = await response.json().catch(() => null)
  return new SigningApiError(response.status, isRecord(data) && typeof data.code === 'string' ? data.code : 'SIGNING_FAILED')
}

function readLayout(data: unknown): SigningLayout {
  const pages = isRecord(data) ? data.pages : null
  const fields = isRecord(data) ? data.fields : null
  const sizes = isRecord(data) ? data.sizes : null
  const isField = (name: string) => {
    const field = isRecord(fields) ? fields[name] : null
    return isRecord(field) && Array.isArray(pages) && Number.isInteger(field.page) && isWithin(field.page, 1, pages.length) &&
      isWithin(field.x, 0, 1) && isWithin(field.y, 0, 1) &&
      (name === 'signature' ? isWithin(field.width, SIGNATURE_WIDTH.min, SIGNATURE_WIDTH.max) : isRecord(sizes) && isSize(sizes[name], 1))
  }
  if (!Array.isArray(pages) || pages.length === 0 || !pages.every((page) => isSize(page, 1e6)) || !isRecord(fields) ||
      !['signature', 'comment', 'date'].every(isField) || ('evaluation' in fields && !isField('evaluation'))) {
    throw new TypeError('Invalid signing layout')
  }
  return data as SigningLayout
}

export async function getSigningLayout(path: string, signal: AbortSignal) {
  const response = await fetch(`${path}/signature-layout`, { ...options, signal })
  if (response.status !== 200) throw await readError(response)
  return readLayout(await response.json())
}

async function post(url: string, body: object, signal?: AbortSignal) {
  const token = await getSessionCsrfToken(signal)
  if (token === null) throw new SigningApiError(401, 'AUTH_REQUIRED')
  signal?.throwIfAborted()
  const response = await fetch(url, {
    ...options, method: 'POST', signal, headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token }, body: JSON.stringify(body),
  })
  if (response.status !== 200) throw await readError(response)
  return response
}

/** ตัวอย่างเฉพาะหน้าที่เลือก ระบบไม่บันทึกสิ่งใด */
export async function getSigningPreview(path: string, page: number, input: SigningInput, signal: AbortSignal) {
  const response = await post(`${path}/signature-preview`, { ...input, page }, signal)
  return new Blob([await response.blob()], { type: 'application/pdf' })
}

/** คืนรหัสอ้างอิงที่พิมพ์ในสำเนา */
export async function signDocument(path: string, input: SigningInput, password: string, signal?: AbortSignal) {
  const response = await post(`${path}/signature-approval`, { ...input, password }, signal)
  const data: unknown = await response.json()
  if (!isRecord(data) || typeof data.reference !== 'string') throw new TypeError('Invalid signing response')
  return data.reference
}

/** ขนาดของช่องเป็นสัดส่วนของหน้า กรอบลายเซ็นสูงตามความกว้างที่เลือก */
export function fieldSize({ fields, sizes, pages }: SigningLayout, name: FieldName): Size {
  if (name !== 'signature') return sizes[name] ?? { width: 0, height: 0 }
  const { page, width } = fields.signature
  return { width, height: Math.min(1, width * BLOCK_RATIO * pages[page - 1].width / pages[page - 1].height) }
}

export const fieldNames = (fields: SigningFields) => Object.keys(fields) as FieldName[]

/** เลื่อนช่องที่ระบุไปด้วยกันโดยไม่มีช่องใดออกนอกหน้า และปัดทศนิยมให้ตัวอย่างกับไฟล์จริงใช้ตำแหน่งเดียวกัน */
export function moveFields(layout: SigningLayout, names: readonly FieldName[], dx: number, dy: number): SigningFields {
  const round = (value: number) => Math.round(value * 10_000) / 10_000
  const boxes = names.map((name) => ({ field: layout.fields[name], size: fieldSize(layout, name) }))
  const limit = (value: number, axis: 'x' | 'y', side: 'width' | 'height') => {
    const least = Math.max(...boxes.map(({ field }) => -(field?.[axis] ?? 0)))
    const most = Math.min(...boxes.map(({ field, size }) => 1 - size[side] - (field?.[axis] ?? 0)))
    return Math.max(least, Math.min(value, most))
  }
  const [x, y] = [limit(dx, 'x', 'width'), limit(dy, 'y', 'height')]
  const moved = Object.fromEntries(names.map((name) => {
    const field = layout.fields[name]
    return [name, field && { ...field, x: Math.max(0, round(field.x + x)), y: Math.max(0, round(field.y + y)) }]
  }))
  return { ...layout.fields, ...moved }
}

const MESSAGES: Record<string, string> = {
  PASSWORD_INCORRECT: 'รหัสผ่านไม่ถูกต้อง ยังไม่ได้ลงลายเซ็น',
  PASSWORD_RATE_LIMITED: 'ใส่รหัสผ่านผิดหลายครั้ง กรุณารอ 1 นาทีแล้วลองใหม่',
  SIGNATURE_REQUIRED: 'ยังไม่มีรูปลายเซ็น กรุณาอัปโหลดที่หน้าโปรไฟล์ก่อน',
  SIGNATURE_CHANGED: 'รูปลายเซ็นเปลี่ยนไป กรุณาดูตัวอย่างแล้วลงลายเซ็นอีกครั้ง',
  SIGNING_EXPIRED: 'ใช้เวลาสร้างสำเนานานเกินไป กรุณาลองอีกครั้ง',
  SIGNING_COMMENT_TOO_LONG: 'ความเห็นยาวเกินสองบรรทัดของแบบฟอร์ม กรุณาย่อให้สั้นลง',
  PDF_NOT_SIGNABLE: 'ระบบลงลายเซ็นใน PDF ไฟล์นี้ไม่ได้ กรุณาเลือกแนบ PDF ที่เซ็นแล้วแทน',
  SIGNED_PDF_TOO_LARGE: 'สำเนาที่ลงลายเซ็นมีขนาดเกิน 5 MiB กรุณาเลือกแนบ PDF ที่เซ็นแล้วแทน',
  REPORT_NOT_PENDING: 'รายงานรุ่นนี้ไม่อยู่ในคิวที่คุณตรวจได้แล้ว กรุณาโหลดคิวล่าสุด',
  REPORT_NOT_FOUND: 'รายงานรุ่นนี้ไม่อยู่ในคิวที่คุณตรวจได้แล้ว กรุณาโหลดคิวล่าสุด',
  EXAM_REVIEW_CONFLICT: 'สถานะคำขอเปลี่ยนแล้ว กรุณาโหลดข้อมูลล่าสุด',
  EXAM_REQUEST_NOT_FOUND: 'เปิดคำขอนี้ไม่ได้แล้ว กรุณาโหลดข้อมูลล่าสุด',
}

export function signingErrorMessage(error: unknown) {
  if (!(error instanceof SigningApiError)) return null
  if (error.status === 401) return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
  return MESSAGES[error.code] ?? (error.status === 403 ? 'สิทธิ์หรือเซสชันของคุณเปลี่ยนไป กรุณาโหลดหน้านี้อีกครั้ง' : null)
}
