import { getSessionCsrfToken } from './authApi'
import type { Tone } from '../components/ui/Kit'
import type { Offering } from './dataImportApi'

const root = '/api/v1/course-manager/exports'
export const MAX_RECEIPT_BYTES = 200 * 1024

export type ExportState = 'ready' | 'unknown' | 'failed' | 'waiting' | 'accepted' | 'rejected'
export type ExportItem = {
  exportId: string; batchId: string; courseCode: string; academicYear: number; termCode: string; recordCount: number; state: ExportState
  preparedAt: string; preparedBy: string; importBatchId: string | null; errors: { row?: number | null; field?: string; message?: string }[]
  lastAttempt: { at: string; channel: 'api' | 'file'; code: string | null } | null
}
export type ExportOverview = { offerings: Offering[]; exports: ExportItem[]; destination: 'off' | 'local' | 'on' }
export type ExportProject = { projectId: string; groupLabel: string; projectRef: string | null; evidence: { milestone: string; version: number }[] }
export type ExportPreview = { fingerprint: string; milestones: string[]; projects: ExportProject[] }

export class DataExportError extends Error {
  constructor(readonly status: number, readonly code = '', message = '') { super(message) }
}

export function dataExportErrorMessage(error: unknown) {
  if (error instanceof DataExportError) {
    if (error.status === 401) return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
    if (error.status === 403) return 'คุณไม่มีสิทธิ์ใช้หน้านี้'
    // ข้อความของรหัสเหล่านี้บอกสิ่งที่ต้องทำต่อ จึงใช้ข้อความจาก Backend
    if (error.message && (error.code === '' || /^(EXPORT|RECEIPT)_/.test(error.code))) return error.message
  }
  return 'ดำเนินการไม่สำเร็จ กรุณาตรวจการเชื่อมต่อแล้วลองอีกครั้ง'
}

const milestoneLabels: Record<string, string> = {
  report_1: 'รายงานครั้งที่ 1', report_2: 'รายงานครั้งที่ 2', report_3: 'รายงานครั้งที่ 3', thesis: 'เล่มที่อนุมัติแล้ว',
}
export const describeEvidence = (project: ExportProject) =>
  project.evidence.map(({ milestone, version }) => `${milestoneLabels[milestone] ?? milestone} ฉบับที่ ${version}`)

export const exportStates: Record<ExportState, { label: string; tone: Tone }> = {
  ready: { label: 'ยังไม่ส่ง', tone: 'idle' }, unknown: { label: 'ยังไม่ทราบผล', tone: 'wait' }, failed: { label: 'ส่งไม่สำเร็จ', tone: 'bad' },
  waiting: { label: 'ส่งแล้ว รอ P1P2 ยืนยัน', tone: 'wait' }, accepted: { label: 'P1P2 รับแล้ว', tone: 'ok' }, rejected: { label: 'P1P2 ไม่รับ', tone: 'bad' },
}

/** สิ่งที่ควรทำต่อ แยกปัญหาการเชื่อมต่อออกจากปัญหาในข้อมูล */
export function describeExport({ state, lastAttempt }: Pick<ExportItem, 'state' | 'lastAttempt'>): string {
  const code = lastAttempt?.code ?? ''
  if (state === 'accepted') return ''
  if (state === 'rejected') return 'แก้ข้อมูลตามที่ P1P2 แจ้ง แล้วเตรียมแพ็กใหม่'
  if (state === 'waiting') return code ? 'ตรวจผลครั้งล่าสุดไม่สำเร็จ ลองอีกครั้งภายหลัง' : 'P1P2 ได้รับแพ็กแล้ว ให้ผู้ดูแลฝั่ง P1P2 กดยืนยัน แล้วกลับมาตรวจผล'
  if (state === 'failed') {
    if (code === 'DESTINATION_401' || code === 'DESTINATION_403') return 'P1P2 ไม่ยอมรับกุญแจเชื่อมต่อ ให้ผู้ดูแลระบบตรวจการตั้งค่า'
    return 'P1P2 ไม่รับคำขอนี้ ลองส่งอีกครั้ง หรือให้ผู้ดูแลระบบตรวจการตั้งค่า'
  }
  if (state === 'unknown') {
    return code.startsWith('RECEIPT_') ? 'P1P2 ตอบกลับ แต่ใบรับผลยืนยันแพ็กนี้ไม่ได้ ให้ติดต่อผู้ดูแลฝั่ง P1P2'
      : 'ไม่ได้รับคำตอบจาก P1P2 ส่งอีกครั้งได้ แพ็กเดิมจะไม่ถูกรับซ้ำ'
  }
  return ''
}

export const describeExportError = ({ row, field, message }: ExportItem['errors'][number]) =>
  [row ? `รายการที่ ${row}` : '', field, message].filter(Boolean).join(' · ')

export async function readReceiptFile(file: File): Promise<unknown> {
  if (file.size === 0 || file.size > MAX_RECEIPT_BYTES) throw new DataExportError(413, '', 'ไฟล์ใบรับผลว่างหรือใหญ่เกิน 200 KB')
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()))
  } catch {
    throw new DataExportError(422, '', 'อ่านไฟล์ไม่ได้ ใบรับผลต้องเป็น JSON แบบ UTF-8')
  }
}

async function send(url: string, signal: AbortSignal, body?: unknown): Promise<Response> {
  const headers: Record<string, string> = {}
  if (body !== undefined) {
    const token = await getSessionCsrfToken(signal)
    if (token === null) throw new DataExportError(401)
    headers['X-CSRF-Token'] = token
    headers['Content-Type'] = 'application/json'
  }
  const response = await fetch(url, {
    method: body === undefined ? 'GET' : 'POST', headers, body: body === undefined ? undefined : JSON.stringify(body),
    signal, credentials: 'same-origin', cache: 'no-store', redirect: 'error',
  })
  if (response.ok) return response
  const failure = await response.json().catch(() => null) as { code?: unknown; message?: unknown } | null
  throw new DataExportError(response.status, typeof failure?.code === 'string' ? failure.code : 'UNKNOWN', typeof failure?.message === 'string' ? failure.message : '')
}
const json = async <T>(pending: Promise<Response>) => await (await pending).json() as T
const item = (exportId: string, action: string) => `${root}/${encodeURIComponent(exportId)}/${action}`

export const getExportOverview = (signal: AbortSignal) => json<ExportOverview>(send(root, signal))
export const previewExport = (courseOfferingId: string, signal: AbortSignal) =>
  json<ExportPreview>(send(`${root}/preview?courseOfferingId=${encodeURIComponent(courseOfferingId)}`, signal))
export const prepareExport = (courseOfferingId: string, fingerprint: string, signal: AbortSignal) =>
  json<{ exportId: string }>(send(root, signal, { courseOfferingId, fingerprint }))
export const deliverExport = (exportId: string, signal: AbortSignal) =>
  json<{ state: ExportState; code: string | null }>(send(item(exportId, 'deliver'), signal, {}))
export const recordExportReceipt = (exportId: string, receipt: unknown, signal: AbortSignal) =>
  json<{ state: ExportState }>(send(item(exportId, 'receipt'), signal, { receipt }))
export const downloadExport = async (exportId: string, signal: AbortSignal) => (await send(item(exportId, 'pack'), signal)).blob()
