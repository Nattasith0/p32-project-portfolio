import { getSessionCsrfToken } from './authApi'

/** off: เซิร์ฟเวอร์ยังไม่ได้ตั้งค่าส่ง, test: ส่งเข้ากล่องทดลองของทีม, on: ส่งถึงเจ้าของบัญชี */
export type EmailMode = 'off' | 'test' | 'on'
export type EmailSettings = { address: string; enabled: boolean; mode: EmailMode }
/** off: เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า LINE, simulator: ตัวจำลองในเครื่อง, on: LINE จริง */
export type LineMode = 'off' | 'simulator' | 'on'
export type LineSettings = { linked: boolean; enabled: boolean; mode: LineMode; account: { id: string; url: string } | null }
export type LineLinkCode = { code: string; expiresAt: string }

export class NotificationSettingsError extends Error {
  constructor(readonly status: number, message = '') { super(message) }
}

export function notificationSettingsErrorMessage(error: unknown) {
  if (error instanceof NotificationSettingsError) {
    if (error.status === 401) return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
    if (error.message) return error.message
  }
  return 'ดำเนินการไม่สำเร็จ กรุณาลองอีกครั้ง'
}

export const emailModeNote: Record<EmailMode, string> = {
  off: 'ระบบยังไม่ได้เปิดส่งอีเมล ตั้งค่าไว้ก่อนได้ และจะมีผลเมื่อผู้ดูแลเปิดใช้งาน',
  test: 'ช่วงทดลอง: อีเมลทุกฉบับส่งเข้ากล่องทดลองของทีม ไม่ได้ส่งไปที่อีเมลในบัญชี',
  on: '',
}

export const lineModeNote: Record<LineMode, string> = {
  off: 'ระบบยังไม่ได้เปิดส่ง LINE จึงยังเชื่อมต่อไม่ได้',
  simulator: 'ช่วงทดลอง: ใช้ตัวจำลอง LINE ในเครื่องนี้ ไม่ได้ส่งไปที่ LINE จริง',
  on: '',
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function readBody(response: Response, status = 200) {
  const body: unknown = await response.json().catch(() => null)
  if (response.status !== status) {
    throw new NotificationSettingsError(response.status, isRecord(body) && typeof body.message === 'string' ? body.message : '')
  }
  return isRecord(body) ? body : {}
}

async function readEmail(response: Response): Promise<EmailSettings> {
  const { email } = await readBody(response)
  if (!isRecord(email) || typeof email.address !== 'string' || typeof email.enabled !== 'boolean' ||
      typeof email.mode !== 'string' || !Object.hasOwn(emailModeNote, email.mode)) {
    throw new TypeError('Invalid notification settings response')
  }
  return { address: email.address, enabled: email.enabled, mode: email.mode as EmailMode }
}

// ที่อยู่บัญชี LINE นำไปทำลิงก์ จึงรับเฉพาะ http(s)
const isAccount = (value: unknown): value is { id: string; url: string } =>
  isRecord(value) && typeof value.id === 'string' && typeof value.url === 'string' && /^https?:\/\//.test(value.url)

async function readLine(response: Response): Promise<LineSettings> {
  const { line } = await readBody(response)
  if (!isRecord(line) || typeof line.linked !== 'boolean' || typeof line.enabled !== 'boolean' ||
      typeof line.mode !== 'string' || !Object.hasOwn(lineModeNote, line.mode) || (line.account !== null && !isAccount(line.account))) {
    throw new TypeError('Invalid notification settings response')
  }
  return { linked: line.linked, enabled: line.enabled, mode: line.mode as LineMode, account: line.account && { id: line.account.id, url: line.account.url } }
}

const base = { credentials: 'same-origin', cache: 'no-store', redirect: 'error' } as const

const read = (signal: AbortSignal) => fetch('/api/v1/notification-settings', { ...base, signal, headers: { Accept: 'application/json' } })

async function write(method: string, path: string, signal: AbortSignal, json?: unknown) {
  const token = await getSessionCsrfToken(signal)
  if (token === null) throw new NotificationSettingsError(401)
  return fetch('/api/v1/notification-settings' + path, {
    ...base, method, signal, ...(json === undefined ? {} : { body: JSON.stringify(json) }),
    headers: { Accept: 'application/json', 'X-CSRF-Token': token, ...(json === undefined ? {} : { 'Content-Type': 'application/json' }) },
  })
}

export const getEmailSettings = async (signal: AbortSignal) => readEmail(await read(signal))
export const setEmailEnabled = async (enabled: boolean, signal: AbortSignal) => readEmail(await write('PUT', '/email', signal, { enabled }))

export const getLineSettings = async (signal: AbortSignal) => readLine(await read(signal))
export const setLineEnabled = async (enabled: boolean, signal: AbortSignal) => readLine(await write('PUT', '/line', signal, { enabled }))
export const unlinkLine = async (signal: AbortSignal) => readLine(await write('DELETE', '/line/link', signal))

export async function requestLineCode(signal: AbortSignal): Promise<LineLinkCode> {
  const { code, expiresAt } = await readBody(await write('POST', '/line/link-code', signal), 201)
  if (typeof code !== 'string' || typeof expiresAt !== 'string' || Number.isNaN(Date.parse(expiresAt))) throw new TypeError('Invalid LINE link code response')
  return { code, expiresAt }
}
