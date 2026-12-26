import { getSessionCsrfToken } from './authApi'

export const SIGNATURE_MAX_BYTES = 1024 * 1024

export class SignatureError extends Error {
  constructor(readonly status: number, readonly code = '', message = '') { super(message) }
}

export function signatureErrorMessage(error: unknown) {
  if (error instanceof SignatureError) {
    if (error.status === 401) return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
    if (error.status === 413) return 'รูปลายเซ็นต้องมีขนาดไม่เกิน 1 MiB'
    if (error.message) return error.message
  }
  return 'ดำเนินการไม่สำเร็จ กรุณาลองอีกครั้ง'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** เวลาที่อัปโหลดรูปปัจจุบัน หรือ null เมื่อยังไม่มีรูป */
function readUploadedAt(data: unknown): string | null {
  const signature = isRecord(data) ? data.signature : undefined
  const uploadedAt = isRecord(signature) ? signature.uploadedAt : undefined
  if (uploadedAt !== null && (typeof uploadedAt !== 'string' || Number.isNaN(Date.parse(uploadedAt)))) {
    throw new TypeError('Invalid signature response')
  }
  return uploadedAt
}

async function failure(response: Response) {
  const body: unknown = await response.json().catch(() => null)
  return new SignatureError(response.status, isRecord(body) && typeof body.code === 'string' ? body.code : '',
    isRecord(body) && typeof body.message === 'string' ? body.message : '')
}

const base = { credentials: 'same-origin', cache: 'no-store', redirect: 'error' } as const

/** รูปของบัญชีที่เข้าสู่ระบบอยู่ ใส่เวลาเพื่อให้เบราว์เซอร์ดึงรูปใหม่เมื่อมีการเปลี่ยน */
export function signaturePath(uploadedAt: string) {
  return '/api/v1/signature/image?v=' + Date.parse(uploadedAt)
}

export async function getSignature(signal: AbortSignal) {
  const response = await fetch('/api/v1/signature', { ...base, signal, headers: { Accept: 'application/json' } })
  if (response.status !== 200) throw await failure(response)
  return readUploadedAt(await response.json())
}

async function write(method: 'PUT' | 'DELETE', body: FormData | undefined, signal: AbortSignal) {
  const token = await getSessionCsrfToken(signal)
  if (token === null) throw new SignatureError(401)
  const response = await fetch('/api/v1/signature/image', { ...base, method, signal, body, headers: { Accept: 'application/json', 'X-CSRF-Token': token } })
  if (response.status !== 200) throw await failure(response)
  return readUploadedAt(await response.json())
}

export function uploadSignature(image: File, signal: AbortSignal) {
  const body = new FormData()
  body.set('image', image, image.name)
  return write('PUT', body, signal)
}

export function removeSignature(signal: AbortSignal) {
  return write('DELETE', undefined, signal)
}

/** ตรวจก่อนอัปโหลดเพื่อบอกเหตุผลทันที Backend ยังตรวจเนื้อไฟล์จริงอีกครั้งเสมอ */
export function getSignatureInputError(file: File) {
  if (file.type !== 'image/png') return 'เลือกได้เฉพาะไฟล์ PNG'
  if (file.size > SIGNATURE_MAX_BYTES) return 'รูปลายเซ็นต้องมีขนาดไม่เกิน 1 MiB'
  if (file.size === 0) return 'ไฟล์รูปว่างเปล่า'
  return ''
}
