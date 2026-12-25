import { getSessionCsrfToken } from './authApi'

export type ProfileRole = { roleCode: string; roleName: string }
export type Profile = {
  username: string
  email: string
  displayName: string
  accountStatus: 'active' | 'inactive'
  roles: ProfileRole[]
  revision: number
  avatarVersion: number | null
}

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024
export const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export const DISPLAY_NAME_MAX = 80

export class ProfileError extends Error {
  constructor(readonly status: number, readonly code = '', message = '') { super(message) }
}

export function profileErrorMessage(error: unknown) {
  if (error instanceof ProfileError) {
    if (error.status === 401) return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
    if (error.status === 409) return 'โปรไฟล์ถูกเปลี่ยนจากอีกหน้าต่าง กรุณาโหลดข้อมูลล่าสุดก่อนบันทึกอีกครั้ง'
    if (error.code === 'CONSENT_REQUIRED') return 'ต้องให้ความยินยอมเรื่องรูปโปรไฟล์ก่อนบันทึกรูป'
    if (error.status === 413) return 'รูปโปรไฟล์ต้องมีขนาดไม่เกิน 2 MiB'
    if (error.code === 'INVALID_AVATAR_IMAGE') return error.message || 'ใช้รูปนี้ไม่ได้ กรุณาเลือกรูป JPEG, PNG หรือ WebP ที่ไม่ใช่ภาพเคลื่อนไหว'
    if (error.status === 400) return 'ชื่อที่แสดงต้องมี 1–80 ตัวอักษร ไม่มีช่องว่างหัวท้าย ไม่ขึ้นบรรทัดใหม่ และไม่ใช้ < >'
  }
  return 'ดำเนินการไม่สำเร็จ กรุณาลองอีกครั้ง'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readProfile(data: unknown): Profile {
  const profile = isRecord(data) ? data.profile : undefined
  if (!isRecord(profile) || typeof profile.username !== 'string' || typeof profile.email !== 'string' ||
      typeof profile.displayName !== 'string' || (profile.accountStatus !== 'active' && profile.accountStatus !== 'inactive') ||
      !Number.isSafeInteger(profile.revision) || (profile.avatarVersion !== null && !Number.isSafeInteger(profile.avatarVersion)) ||
      !Array.isArray(profile.roles) || profile.roles.some((role) => !isRecord(role) || typeof role.roleCode !== 'string' || typeof role.roleName !== 'string')) {
    throw new TypeError('Invalid profile response')
  }
  return {
    username: profile.username, email: profile.email, displayName: profile.displayName, accountStatus: profile.accountStatus,
    roles: (profile.roles as ProfileRole[]).map(({ roleCode, roleName }) => ({ roleCode, roleName })),
    revision: profile.revision as number, avatarVersion: profile.avatarVersion as number | null,
  }
}

async function failure(response: Response) {
  let code = ''
  let message = ''
  try {
    const body: unknown = await response.json()
    if (isRecord(body)) {
      code = typeof body.code === 'string' ? body.code : ''
      message = typeof body.message === 'string' ? body.message : ''
    }
  } catch { /* proxy อาจตอบที่ไม่ใช่ JSON */ }
  return new ProfileError(response.status, code, message)
}

const base = { credentials: 'same-origin', cache: 'no-store', redirect: 'error' } as const

/** ที่อยู่รูปของบัญชีที่เข้าสู่ระบบอยู่ ใส่เวอร์ชันเพื่อให้เบราว์เซอร์ดึงรูปใหม่เมื่อมีการเปลี่ยน */
export function avatarPath(version: number) {
  return '/api/v1/profile/avatar?v=' + version
}

export async function getProfile(signal: AbortSignal): Promise<Profile> {
  const response = await fetch('/api/v1/profile', { ...base, signal, headers: { Accept: 'application/json' } })
  if (response.status !== 200) throw await failure(response)
  return readProfile(await response.json())
}

async function write(path: string, init: { method: string; body: BodyInit; json: boolean }, signal: AbortSignal): Promise<Profile> {
  const token = await getSessionCsrfToken(signal)
  if (token === null) throw new ProfileError(401)
  const headers = new Headers({ 'X-CSRF-Token': token, Accept: 'application/json' })
  if (init.json) headers.set('Content-Type', 'application/json')
  const response = await fetch(path, { ...base, method: init.method, signal, headers, body: init.body })
  if (response.status !== 200) throw await failure(response)
  return readProfile(await response.json())
}

export function updateDisplayName(revision: number, displayName: string, signal: AbortSignal) {
  return write('/api/v1/profile', { method: 'PUT', json: true, body: JSON.stringify({ revision, displayName }) }, signal)
}

export function uploadAvatar(revision: number, image: File, signal: AbortSignal) {
  const body = new FormData()
  body.set('revision', String(revision))
  body.set('image', image, image.name)
  return write('/api/v1/profile/avatar', { method: 'PUT', json: false, body }, signal)
}

export function removeAvatar(revision: number, signal: AbortSignal) {
  return write('/api/v1/profile/avatar', { method: 'DELETE', json: true, body: JSON.stringify({ revision }) }, signal)
}

/** ตรวจก่อนอัปโหลดเพื่อบอกเหตุผลทันที Backend ยังตรวจเนื้อไฟล์จริงอีกครั้งเสมอ */
export function getAvatarInputError(file: File | null) {
  if (!file) return 'กรุณาเลือกรูปโปรไฟล์'
  if (!(AVATAR_TYPES as readonly string[]).includes(file.type)) return 'เลือกได้เฉพาะรูป JPEG, PNG หรือ WebP'
  if (file.size > AVATAR_MAX_BYTES) return 'รูปโปรไฟล์ต้องมีขนาดไม่เกิน 2 MiB'
  if (file.size === 0) return 'ไฟล์รูปว่างเปล่า'
  return ''
}
