import { getSessionCsrfToken } from './authApi'

export type PrivacyPurpose = 'avatar' | 'portfolio_share' | 'signature'
export type PrivacyNotice = {
  version: string
  publishedAt: string
  content: {
    title: string
    label: string
    sections: { heading: string; body: string }[]
    acknowledge: string
    consents: Record<PrivacyPurpose, string>
  }
}
export type ConsentState = { granted: boolean; at: string | null }
export type MyPrivacy = {
  noticeVersion: string
  acknowledgedAt: string | null
  consents: Record<PrivacyPurpose, ConsentState>
}

export class PrivacyError extends Error {
  constructor(readonly status: number, readonly code = '', message = '') { super(message) }
}

export function privacyErrorMessage(error: unknown) {
  if (error instanceof PrivacyError) {
    if (error.status === 401) return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
    if (error.message) return error.message
  }
  return 'ดำเนินการไม่สำเร็จ กรุณาลองอีกครั้ง'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const isText = (value: unknown): value is string => typeof value === 'string'
const isTextOrNull = (value: unknown) => value === null || isText(value)
const isConsent = (value: unknown) => isRecord(value) && typeof value.granted === 'boolean' && isTextOrNull(value.at)

function readNotice(data: unknown): PrivacyNotice {
  const notice = isRecord(data) ? data.notice : undefined
  const content = isRecord(notice) ? notice.content : undefined
  if (!isRecord(notice) || !isText(notice.version) || !isText(notice.publishedAt) || !isRecord(content) ||
      !isText(content.title) || !isText(content.label) || !isText(content.acknowledge) ||
      !Array.isArray(content.sections) || content.sections.some((part) => !isRecord(part) || !isText(part.heading) || !isText(part.body)) ||
      !isRecord(content.consents) || !isText(content.consents.avatar) || !isText(content.consents.portfolio_share) ||
      !isText(content.consents.signature)) {
    throw new TypeError('Invalid privacy notice response')
  }
  return notice as PrivacyNotice
}

function readMine(data: unknown): MyPrivacy {
  const privacy = isRecord(data) ? data.privacy : undefined
  if (!isRecord(privacy) || !isText(privacy.noticeVersion) || !isTextOrNull(privacy.acknowledgedAt) ||
      !isRecord(privacy.consents) || !isConsent(privacy.consents.avatar) || !isConsent(privacy.consents.portfolio_share) ||
      !isConsent(privacy.consents.signature)) {
    throw new TypeError('Invalid privacy response')
  }
  return privacy as MyPrivacy
}

async function failure(response: Response) {
  let code = ''
  let message = ''
  try {
    const body: unknown = await response.json()
    if (isRecord(body)) {
      code = isText(body.code) ? body.code : ''
      message = isText(body.message) ? body.message : ''
    }
  } catch { /* proxy อาจตอบที่ไม่ใช่ JSON */ }
  return new PrivacyError(response.status, code, message)
}

const base = { credentials: 'same-origin', cache: 'no-store', redirect: 'error' } as const

async function read(path: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(path, { ...base, signal, headers: { Accept: 'application/json' } })
  if (response.status !== 200) throw await failure(response)
  return response.json()
}

async function write(path: string, method: 'POST' | 'PUT', body: object, signal: AbortSignal): Promise<MyPrivacy> {
  const token = await getSessionCsrfToken(signal)
  if (token === null) throw new PrivacyError(401)
  const response = await fetch(path, {
    ...base, method, signal, body: JSON.stringify(body),
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': token },
  })
  if (response.status !== 200) throw await failure(response)
  return readMine(await response.json())
}

/** อ่านได้ก่อนเข้าสู่ระบบ */
export async function getPrivacyNotice(signal: AbortSignal) {
  return readNotice(await read('/api/v1/privacy/notice', signal))
}

export async function getMyPrivacy(signal: AbortSignal) {
  return readMine(await read('/api/v1/privacy/me', signal))
}

export function acknowledgeNotice(version: string, signal: AbortSignal) {
  return write('/api/v1/privacy/acknowledgement', 'POST', { version }, signal)
}

export function setConsent(purpose: PrivacyPurpose, granted: boolean, version: string, signal: AbortSignal) {
  return write('/api/v1/privacy/consents/' + purpose, 'PUT', { granted, version }, signal)
}
