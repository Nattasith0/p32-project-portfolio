import { getSessionCsrfToken } from './authApi'
import { readPdfResponse } from './reportFile'

type DraftFields = { title: string; summary: string; contribution: string; skills: string[]; collaborators: string | null }
export type PortfolioDraftInput = DraftFields & { revision: number }
/** shareWork/shareFile/hasAttachment มากับรายการเพื่อแสดงสถานะเปิดชมต่อผลงาน ผลงานที่ไม่มีค่ายังไม่เคยตั้งเปิดชม */
export type PortfolioDraft = PortfolioDraftInput & { updatedAt: string; showInPreview: boolean; shareWork?: boolean; shareFile?: boolean; hasAttachment?: boolean }
type Sharing = { shareWork: boolean; shareFile: boolean }
export type PortfolioEditorDraft = PortfolioDraft & Sharing & { hasAttachment: boolean }
export type PortfolioProject = {
  projectId: string
  groupLabel: string
  courseCode: string
  academicYear: number
  termCode: string
  draft: PortfolioDraft | null
}
export type PortfolioPage = { projects: PortfolioProject[]; nextCursor: string | null }

export class PortfolioError extends Error {
  constructor(readonly status: number, message = '', readonly code = '') { super(message) }
}

export function portfolioErrorMessage(error: unknown) {
  if (error instanceof PortfolioError) {
    if (error.message) return error.message
    if (error.status === 401) return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
    if (error.status === 403 || error.status === 404) return 'คุณไม่มีสิทธิ์เข้าถึงโครงงานนี้'
    if (error.status === 409) return 'ฉบับร่างเปลี่ยนแล้ว คัดลอกข้อความที่แก้ไขก่อนโหลดฉบับล่าสุด'
    if (error.status === 400 || error.status === 413) return 'กรุณาตรวจความยาวข้อความและรายการทักษะ'
  }
  return 'ดำเนินการไม่สำเร็จ กรุณาลองอีกครั้ง'
}

function draftPath(projectId: string) {
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(projectId)) throw new TypeError('Invalid project identifier')
  return '/api/v1/student/portfolio/projects/' + projectId
}

export async function getPortfolioDraft(projectId: string, signal: AbortSignal): Promise<PortfolioEditorDraft | null> {
  const response = await fetch(draftPath(projectId), { signal, credentials: 'same-origin', cache: 'no-store', redirect: 'error' })
  if (response.status !== 200) throw new PortfolioError(response.status)
  const data: { draft: PortfolioEditorDraft | null } = await response.json()
  return data.draft
}

export async function listPortfolioProjects(preview: boolean, after: string | null, signal: AbortSignal): Promise<PortfolioPage> {
  const query = new URLSearchParams()
  if (preview) query.set('view', 'preview')
  if (after !== null) query.set('after', after)
  const response = await fetch('/api/v1/student/portfolio/projects?' + query, {
    signal, credentials: 'same-origin', cache: 'no-store', redirect: 'error',
  })
  if (response.status !== 200) throw new PortfolioError(response.status)
  return response.json()
}

export function savePortfolioDraft(projectId: string, draft: PortfolioDraftInput, signal: AbortSignal) {
  return writeDraft(draftPath(projectId), draft, signal)
}

export function selectPortfolioProject(projectId: string, revision: number, showInPreview: boolean, signal: AbortSignal) {
  return writeDraft(draftPath(projectId) + '/preview-selection', { revision, showInPreview }, signal)
}

export async function savePortfolioSharing(projectId: string, revision: number, sharing: Sharing, signal: AbortSignal) {
  try {
    await writeDraft(draftPath(projectId) + '/sharing', { revision, ...sharing }, signal)
  } catch (error) {
    if (error instanceof PortfolioError && error.status === 400) {
      throw new PortfolioError(400, 'กรุณาบันทึกไฟล์ PDF ก่อนเลือกเปิดให้ดาวน์โหลด')
    }
    throw error
  }
}

export function portfolioAttachmentPath(projectId: string) {
  return draftPath(projectId) + '/attachment'
}

export async function downloadPortfolioAttachment(projectId: string, signal: AbortSignal) {
  const response = await fetch(portfolioAttachmentPath(projectId), {
    credentials: 'same-origin', cache: 'no-store', redirect: 'error', signal, headers: { Accept: 'application/pdf' },
  })
  if (response.status === 404) throw new PortfolioError(404, 'ไม่พบไฟล์ PDF ที่แนบ ไฟล์อาจถูกลบหรือแทนที่แล้ว ข้อความที่กำลังแก้ยังอยู่ในฟอร์ม')
  if (response.status !== 200) throw new PortfolioError(response.status)
  return { blob: await readPdfResponse(response, signal), filename: 'portfolio.pdf' }
}

export async function updatePortfolioAttachment(projectId: string, revision: number, file: File | null, signal: AbortSignal) {
  const token = await getSessionCsrfToken(signal)
  if (token === null) throw new PortfolioError(401)
  const headers = new Headers({ 'X-CSRF-Token': token })
  let body: FormData | string
  if (file) {
    body = new FormData()
    body.set('revision', String(revision))
    body.set('rightsConfirmed', 'true')
    body.set('pdf', file, 'portfolio.pdf')
  } else {
    headers.set('Content-Type', 'application/json')
    body = JSON.stringify({ revision })
  }
  const response = await fetch(portfolioAttachmentPath(projectId), {
    method: file ? 'PUT' : 'DELETE', credentials: 'same-origin', cache: 'no-store', redirect: 'error', signal, headers, body,
  })
  if (response.status === 413) throw new PortfolioError(413, 'ไฟล์ PDF ต้องมีขนาดไม่เกิน 5 MiB')
  if (response.status === 400 || response.status === 415) throw new PortfolioError(response.status, 'กรุณาตรวจไฟล์ PDF และการยืนยันสิทธิ์เผยแพร่')
  if (response.status !== 204) throw new PortfolioError(response.status)
}

async function writeDraft(path: string, body: PortfolioDraftInput | { revision: number; showInPreview: boolean } | (Sharing & { revision: number }), signal: AbortSignal) {
  const token = await getSessionCsrfToken(signal)
  if (token === null) throw new PortfolioError(401)
  const response = await fetch(path, {
    method: 'PUT', credentials: 'same-origin', cache: 'no-store', redirect: 'error', signal,
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token },
    body: JSON.stringify(body),
  })
  if (response.status === 403) {
    // การขาดความยินยอมไม่ใช่การเสียสิทธิ์ในโครงงาน หน้าแก้ไขต้องไม่ถูกล้าง
    const refusal = await response.json().catch(() => null) as { code?: unknown; message?: unknown } | null
    if (refusal?.code === 'CONSENT_REQUIRED') throw new PortfolioError(403, typeof refusal.message === 'string' ? refusal.message : '', 'CONSENT_REQUIRED')
  }
  if (response.status !== 204) throw new PortfolioError(response.status)
}
