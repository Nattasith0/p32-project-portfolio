import { getSessionCsrfToken } from './authApi'

export type ImportRole = 'course_manager' | 'system_admin'
const roots: Record<ImportRole, string> = {
  course_manager: '/api/v1/course-manager/imports', system_admin: '/api/v1/admin/reference-imports',
}
// ขนาดเดียวกับ MAX_IMPORT_BYTES ฝั่ง Backend เผื่อส่วนห่อคำขอ (ตัวตัดสินจริงอยู่ที่ Backend)
export const MAX_PACK_BYTES = 5 * 1024 * 1024 - 64 * 1024

export type Offering = { courseOfferingId: string; courseCode: string; academicYear: number; termCode: string }
export type ImportBatch = { receiptId: string; batchId: string; recordCount: number; confirmedAt: string; confirmedBy: string }
/** แพ็กที่ระบบเพื่อนส่งเข้ามาเองและรอคนตรวจ */
export type ReceivedBatch = {
  receivedId: string; interfaceId: 'IF01' | 'IF02'; sourceSystem: string; batchId: string; academicYear: number; termCode: string
  recordCount: number; receivedAt: string; canOpen: boolean
}
export type ImportOverview = { offerings: Offering[]; batches: ImportBatch[]; received: ReceivedBatch[] }
export type ImportSource = { batch: unknown } | { receivedId: string }
export type ImportStatus = 'new' | 'update' | 'same' | 'reference' | 'pending' | 'error'
export type ImportRow = {
  recordId: string | null; version: number | null; status: ImportStatus; issues: string[]; target: string | null; title: string | null
  courseCode: string | null; newCourse: boolean; course: Offering | null
  changes: { title: { from: string | null; to: string } | null; advisor: { from: string | null; to: string } | null; added: string[]; removed: string[] } | null
}
export type ImportPreview = {
  rows: ImportRow[]; canConfirm: boolean; receiptId: string | null; fingerprint: string; ignoredAttachments: number
  batch: { batchId: string; sourceSystem: string; academicYear: number; termCode: string }
}
export type ImportPerson = {
  personRefId: string; kind: 'student' | 'staff'; ref: string; account: { username: string; displayName: string } | null; canLink: boolean; projects: string[]
}
export type ImportOptions = { courseOfferingId: string | null; managers: Record<string, string> }

export class DataImportError extends Error {
  constructor(readonly status: number, readonly code = '', message = '') { super(message) }
}

// ข้อความของรหัสเหล่านี้บอกจุดที่ต้องแก้หรือผู้ที่ต้องติดต่อ จึงใช้ข้อความจาก Backend
const explained = new Set(['INVALID_IMPORT_PACK', 'BATCH_CONFLICT', 'PREVIEW_CHANGED', 'IMPORT_NOT_READY', 'IMPORT_BUSY', 'PERSON_ALREADY_LINKED',
  'ACCOUNT_NOT_USABLE', 'OWN_ACCOUNT', 'ACCOUNT_ALREADY_LINKED', 'PERSON_NOT_FOUND', 'BATCH_REJECTED', 'RECEIVED_BATCH_NOT_FOUND'])

export function dataImportErrorMessage(error: unknown) {
  if (error instanceof DataImportError) {
    if (error.status === 401) return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
    if (error.message && (error.code === '' || explained.has(error.code))) return error.message
    if (error.status === 403) return 'คุณไม่มีสิทธิ์ใช้หน้านี้'
    if (error.status === 413) return 'ไฟล์แพ็กใหญ่เกิน 5 MiB'
    if (error.status === 400) return 'กรุณาตรวจข้อมูลที่กรอกอีกครั้ง'
  }
  return 'ดำเนินการไม่สำเร็จ กรุณาตรวจการเชื่อมต่อแล้วลองอีกครั้ง'
}

const issueLabels: Record<string, string> = {
  INVALID_RECORD: 'รหัสรายการ รุ่น หรือข้อมูลของรายการไม่ถูกต้อง', INVALID_PROJECT_ID: 'approved_project_id ไม่ถูกต้อง',
  PROJECT_NOT_APPROVED: 'โครงงานยังไม่อนุมัติ', INVALID_PROPOSAL_VERSION: 'proposal_version ไม่ถูกต้อง', INVALID_TITLE: 'title ว่างหรือยาวเกิน 300 ตัวอักษร',
  INVALID_APPROVAL_DATE: 'approval_date ไม่ใช่วันที่จริงแบบ ค.ศ.', INVALID_DOCUMENT_REF: 'approved_document_ref ไม่ถูกต้อง',
  INVALID_MEMBERS: 'member_refs ต้องมี 1–20 รหัสและไม่ซ้ำ', INVALID_ADVISOR: 'advisor_ref ไม่ถูกต้อง', INVALID_COURSE_REF: 'course_offering_id ไม่ถูกต้อง',
  INVALID_PROGRAMME_ID: 'programme_id ไม่ถูกต้อง', INVALID_REFERENCE_VERSION: 'reference_version ไม่ถูกต้อง', INVALID_COURSE_CODE: 'course_code ไม่ถูกต้อง',
  DUPLICATE_RECORD: 'รหัสรายการซ้ำในแพ็กเดียวกัน', DUPLICATE_TARGET: 'รหัสโครงงานหรือรายวิชาซ้ำในแพ็กเดียวกัน',
  RECORD_VERSION_CONFLICT: 'รุ่นนี้เคยรับแล้วแต่เนื้อหาต่างกัน ให้ผู้ส่งออกรุ่นใหม่', RECORD_VERSION_OUTDATED: 'เคยรับรุ่นที่ใหม่กว่านี้แล้ว',
  PROJECT_ID_CONFLICT: 'รหัสโครงงานไม่ตรงกับรหัสรายการที่เคยรับ', PROJECT_COURSE_CHANGED: 'แพ็กระบุรายวิชาต่างจากที่โครงงานอยู่',
  PROJECT_NAME_TAKEN: 'มีโครงงานชื่อเดียวกันในรายวิชานี้แล้ว', COURSE_REQUIRED: 'แพ็กไม่ระบุรายวิชา กรุณาเลือกรายวิชาแล้วตรวจใหม่',
  COURSE_NOT_FOUND: 'ยังไม่รู้จักรหัสรายวิชานี้ ให้ผู้ดูแลระบบนำเข้า IF01 ก่อน', COURSE_PERIOD_MISMATCH: 'ปีการศึกษาหรือภาคเรียนของแพ็กไม่ตรงกับรายวิชา',
  NOT_COURSE_MANAGER: 'คุณไม่ได้ดูแลรายวิชาของโครงงานนี้', COURSE_REF_CHANGED: 'รหัสนี้เคยผูกกับรายวิชาอื่น',
  MANAGER_REQUIRED: 'รายวิชาใหม่ต้องระบุผู้ดูแลรายวิชา', MANAGER_INVALID: 'ไม่พบบัญชีผู้ดูแลรายวิชาที่ใช้งานได้',
}
export const issueLabel = (code: string) => issueLabels[code] ?? 'ข้อมูลไม่ผ่านการตรวจ'

export const importStatuses: Record<ImportStatus, { label: string; tone: 'ok' | 'bad' | 'wait' | 'idle' }> = {
  new: { label: 'รายการใหม่', tone: 'ok' }, update: { label: 'รุ่นใหม่', tone: 'ok' }, same: { label: 'รับแล้ว', tone: 'idle' },
  reference: { label: 'เก็บเป็นข้อมูลอ้างอิง', tone: 'ok' }, pending: { label: 'รอข้อมูล', tone: 'wait' }, error: { label: 'ต้องแก้ไข', tone: 'bad' },
}

/** รายการที่ต้องจัดการขึ้นก่อน เพื่อไม่ให้จมอยู่ท้ายแพ็กใหญ่ */
export function orderImportRows(rows: readonly ImportRow[]) {
  const rank = (row: ImportRow) => row.status === 'error' ? 0 : row.status === 'pending' ? 1 : row.status === 'same' ? 3 : 2
  return [...rows].sort((a, b) => rank(a) - rank(b))
}

export function describeChanges({ changes }: ImportRow): string[] {
  if (!changes) return []
  return [
    changes.title && `ชื่อ: ${changes.title.from ?? 'ไม่มีชื่อ'} → ${changes.title.to}`,
    changes.advisor && `ที่ปรึกษา: ${changes.advisor.from ?? 'ไม่มี'} → ${changes.advisor.to}`,
    changes.added.length > 0 && `เพิ่มสมาชิก: ${changes.added.join(', ')}`,
    changes.removed.length > 0 && `สมาชิกออก (หมดสิทธิ์ทันที): ${changes.removed.join(', ')}`,
  ].filter((line): line is string => Boolean(line))
}

export async function readPackFile(file: File): Promise<unknown> {
  if (file.size === 0 || file.size > MAX_PACK_BYTES) throw new DataImportError(413)
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()))
  } catch {
    throw new DataImportError(422, '', 'อ่านไฟล์ไม่ได้ ไฟล์ต้องเป็น JSON แบบ UTF-8')
  }
}

async function send<T>(url: string, signal: AbortSignal, method: 'GET' | 'POST' | 'PUT' = 'GET', body?: unknown): Promise<T> {
  const headers: Record<string, string> = {}
  if (method !== 'GET') {
    const token = await getSessionCsrfToken(signal)
    if (token === null) throw new DataImportError(401)
    headers['X-CSRF-Token'] = token
    headers['Content-Type'] = 'application/json'
  }
  const response = await fetch(url, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal, credentials: 'same-origin', cache: 'no-store', redirect: 'error',
  })
  if (!response.ok) {
    const failure = await response.json().catch(() => null) as { code?: unknown; message?: unknown } | null
    throw new DataImportError(response.status, typeof failure?.code === 'string' ? failure.code : 'UNKNOWN', typeof failure?.message === 'string' ? failure.message : '')
  }
  return (response.status === 204 ? undefined : await response.json()) as T
}

export const getImportOverview = (role: ImportRole, signal: AbortSignal) => send<ImportOverview>(roots[role], signal)
export const previewImport = (role: ImportRole, source: ImportSource, options: ImportOptions, signal: AbortSignal) =>
  send<ImportPreview>(roots[role] + '/preview', signal, 'POST', { ...source, ...options })
export const confirmImport = (role: ImportRole, source: ImportSource, options: ImportOptions, fingerprint: string, signal: AbortSignal) =>
  send<{ receiptId: string; replayed: boolean }>(roots[role] + '/confirm', signal, 'POST', { ...source, ...options, fingerprint })
export const rejectReceivedBatch = (role: ImportRole, receivedId: string, reason: string, signal: AbortSignal) =>
  send<void>(`${roots[role]}/received/${encodeURIComponent(receivedId)}/reject`, signal, 'POST', { reason })
export const listImportPeople = (role: ImportRole, waiting: boolean, after: string | null, signal: AbortSignal) =>
  send<{ people: ImportPerson[]; nextCursor: string | null }>(`${roots[role]}/people?waiting=${waiting}${after ? '&after=' + encodeURIComponent(after) : ''}`, signal)
export const linkImportPerson = (role: ImportRole, personRefId: string, username: string | null, reason: string | null, signal: AbortSignal) =>
  send<void>(`${roots[role]}/people/${encodeURIComponent(personRefId)}`, signal, 'PUT', { username, reason })
