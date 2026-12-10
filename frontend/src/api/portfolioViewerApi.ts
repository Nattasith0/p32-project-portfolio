import { readPdfResponse } from './reportFile'

export type SharedPortfolio = {
  shareId: string
  title: string
  summary: string
  contribution: string
  skills: string[]
  collaborators: string | null
  updatedAt: string
  courseCode: string
  academicYear: number
  termCode: string
  hasFile: boolean
  owner: { displayName: string; avatarVersion: number | null }
}
export type SharedPortfolioPage = { items: SharedPortfolio[]; nextCursor: string | null }

export class ViewerError extends Error {
  constructor(readonly status: number, readonly code = '') { super('Portfolio viewer request failed') }
}

export function viewerErrorMessage(error: unknown) {
  if (error instanceof ViewerError) {
    if (error.status === 401) return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
    if (error.code === 'PORTFOLIO_VIEWER_STATUS_REQUIRED') return 'บัญชีนี้ยังไม่ผ่านการยืนยันสถานะนักศึกษาภายใน จึงชมผลงานของผู้อื่นไม่ได้'
    if (error.status === 403) return 'บัญชีนี้ไม่มีสิทธิ์ชมผลงานของผู้อื่น'
    if (error.status === 404) return 'ไม่พบผลงานนี้แล้ว เจ้าของอาจปิดการเปิดชม'
  }
  return 'โหลดผลงานไม่สำเร็จ กรุณาลองอีกครั้ง'
}

const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i
const base = { credentials: 'same-origin', cache: 'no-store', redirect: 'error' } as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readItem(value: unknown): SharedPortfolio {
  if (!isRecord(value) || typeof value.shareId !== 'string' || !UUID.test(value.shareId) || typeof value.title !== 'string' ||
      typeof value.summary !== 'string' || typeof value.contribution !== 'string' || typeof value.updatedAt !== 'string' ||
      !Array.isArray(value.skills) || value.skills.some((skill) => typeof skill !== 'string') ||
      (value.collaborators !== null && typeof value.collaborators !== 'string') || typeof value.courseCode !== 'string' ||
      !Number.isSafeInteger(value.academicYear) || typeof value.termCode !== 'string' || typeof value.hasFile !== 'boolean' ||
      !isRecord(value.owner) || typeof value.owner.displayName !== 'string' ||
      (value.owner.avatarVersion !== null && !Number.isSafeInteger(value.owner.avatarVersion))) {
    throw new TypeError('Invalid shared portfolio response')
  }
  const owner = value.owner as { displayName: string; avatarVersion: number | null }
  return {
    shareId: value.shareId, title: value.title, summary: value.summary, contribution: value.contribution, skills: value.skills as string[],
    collaborators: value.collaborators as string | null, updatedAt: value.updatedAt, courseCode: value.courseCode,
    academicYear: value.academicYear as number, termCode: value.termCode, hasFile: value.hasFile,
    owner: { displayName: owner.displayName, avatarVersion: owner.avatarVersion },
  }
}

async function failure(response: Response) {
  let code = ''
  try {
    const body: unknown = await response.json()
    if (isRecord(body) && typeof body.code === 'string') code = body.code
  } catch { /* proxy อาจตอบที่ไม่ใช่ JSON */ }
  return new ViewerError(response.status, code)
}

export function sharedFilePath(shareId: string) {
  if (!UUID.test(shareId)) throw new TypeError('Invalid portfolio identifier')
  return '/api/v1/portfolio/shared/' + shareId + '/file'
}

export function sharedOwnerAvatarPath(shareId: string, version: number) {
  if (!UUID.test(shareId)) throw new TypeError('Invalid portfolio identifier')
  return '/api/v1/portfolio/shared/' + shareId + '/owner-avatar?v=' + version
}

export async function listSharedPortfolios(after: string | null, signal: AbortSignal): Promise<SharedPortfolioPage> {
  const query = after === null ? '' : '?after=' + encodeURIComponent(after)
  const response = await fetch('/api/v1/portfolio/shared' + query, { ...base, signal, headers: { Accept: 'application/json' } })
  if (response.status !== 200) throw await failure(response)
  const data: unknown = await response.json()
  if (!isRecord(data) || !Array.isArray(data.items) || (data.nextCursor !== null && (typeof data.nextCursor !== 'string' || !UUID.test(data.nextCursor)))) {
    throw new TypeError('Invalid shared portfolio list response')
  }
  return { items: data.items.map(readItem), nextCursor: data.nextCursor as string | null }
}

export async function getSharedPortfolio(shareId: string, signal: AbortSignal): Promise<SharedPortfolio> {
  if (!UUID.test(shareId)) throw new ViewerError(404)
  const response = await fetch('/api/v1/portfolio/shared/' + shareId, { ...base, signal, headers: { Accept: 'application/json' } })
  if (response.status !== 200) throw await failure(response)
  const data: unknown = await response.json()
  if (!isRecord(data)) throw new TypeError('Invalid shared portfolio response')
  return readItem(data.portfolio)
}

// ชื่อไฟล์ตามสัญญา Backend (Content-Disposition: portfolio.pdf) ดาวน์โหลดผ่าน fetch เพื่อไม่บันทึก error body เป็นไฟล์
export const PORTFOLIO_PDF_FILENAME = 'portfolio.pdf'

export async function downloadSharedPortfolioFile(shareId: string, signal: AbortSignal) {
  const response = await fetch(sharedFilePath(shareId), { ...base, signal, headers: { Accept: 'application/pdf' } })
  if (response.status !== 200) throw await failure(response)
  return { blob: await readPdfResponse(response, signal), filename: PORTFOLIO_PDF_FILENAME }
}
