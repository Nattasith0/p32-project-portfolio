// หน้ารวมเอกสารย้อนหลัง: อ่านรายการจาก /documents และดาวน์โหลดผ่านเส้นทางไฟล์ของแต่ละโมดูล
import { isPdfSize, readPdfResponse } from './reportFile'
import { projectReportReceipt } from './reportReceipt'
import type { ReportReceipt } from './reportReceipt'
import { reloadThroughNextPage } from './requestPages'
import type { ReportProject } from './studentReportApi'

export const documentAreas = ['student', 'advisor', 'course-manager', 'examiner'] as const
export type DocumentArea = typeof documentAreas[number]
export const documentTypes = ['report', 'continuation', 'assessment', 'exam', 'similarity', 'appointment', 'correction', 'announcement', 'thesis', 'receipt'] as const
export type DocumentType = typeof documentTypes[number]

const fileKinds: Record<DocumentType, readonly string[]> = {
  report: ['original', 'signed'], continuation: ['form', 'evidence'], assessment: ['assessment', 'exception'],
  announcement: ['announcement'],
  exam: ['form', 'manuscript', 'supporting', 'certification', 'evidence'], similarity: ['report'],
  appointment: ['appointment'], correction: ['pdf'], thesis: ['pdf'], receipt: ['pdf'],
}

// bytes เป็น null เมื่อฉบับนั้นยังไม่มีไฟล์ชนิดนั้น
export type DocumentFile = { kind: string; bytes: number | null }
// ไม่มีคีย์ byName แปลว่าบทบาทนี้ไม่ได้รับชื่อ ส่วน null แปลว่าไม่มีข้อมูล
export type DocumentActor = { byRole: 'advisor' | 'course_manager'; byName?: string | null; at: string | null }
export type HubDocument = {
  key: string; type: DocumentType; projectId: string; requestId: string | null; round: number | null; version: number
  title: string | null; status: string; occurredAt: string | null; submittedByName?: string | null
  review: DocumentActor | null; binding: (DocumentActor & { outcome: string }) | null; files: DocumentFile[]
  // เฉพาะคำขอสอบ: ผลของที่ปรึกษา null คือยังไม่มีข้อมูลการรับรอง
  certification?: (DocumentActor & { outcome: string }) | null
  // ผลตรวจความซ้ำและผลประเมินทำต่อ: ลำดับของผลในคำขอฉบับนั้น
  sequence?: number
  // เฉพาะผลประเมินทำต่อ: ข้อยกเว้นของที่ปรึกษา null คือไม่มี
  exception?: (DocumentActor & { outcome: string }) | null
  // เฉพาะหลักฐานส่งเล่ม: เล่มรุ่นที่อนุมัติซึ่งหลักฐานอ้างถึง
  thesisVersion?: number
  // เฉพาะรายงาน: ช่วงรับของฉบับนั้น null คือไม่มีข้อมูล
  receipt?: ReportReceipt | null
}

export class DocumentHubError extends Error {
  constructor(readonly status: number) { super('Document history request failed') }
}

const requestOptions = { credentials: 'same-origin', cache: 'no-store', redirect: 'error' } as const
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i
const cursorPattern = new RegExp(`^[0-9a-f]{32}\\.(?:${documentTypes.join('|')}):[0-9a-f:-]{1,60}$`)
const PAGE_SIZE = 20

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function target(id: string) {
  if (id.length !== 36 || !uuid.test(id)) throw new TypeError('Invalid document target')
  return id.toLowerCase()
}

const isPositive = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value > 0
const isTime = (value: unknown) => value === null || (typeof value === 'string' && Number.isFinite(Date.parse(value)))
const isName = (value: unknown) => value === undefined || value === null || typeof value === 'string'

function readActor(value: unknown): DocumentActor | null {
  if (value === null || value === undefined) return null
  if (!record(value) || (value.byRole !== 'advisor' && value.byRole !== 'course_manager') || !isName(value.byName) || !isTime(value.at)) {
    throw new TypeError('Invalid document actor')
  }
  return { byRole: value.byRole, at: value.at as string | null, ...(value.byName !== undefined && { byName: value.byName as string | null }) }
}

// ผลที่มีคำตัดสินติดมากับผู้ดำเนินการ เช่น ผลเข้าเล่มหรือผลของที่ปรึกษา
function readOutcome(value: unknown) {
  const actor = readActor(value)
  if (actor === null) return null
  const outcome = record(value) ? value.outcome : undefined
  if (typeof outcome !== 'string') throw new TypeError('Invalid document outcome')
  return { ...actor, outcome }
}

function readDocument(value: unknown, projectId: string): HubDocument {
  const invalid = () => new TypeError('Invalid history document')
  if (!record(value) || typeof value.key !== 'string' || !documentTypes.includes(value.type as DocumentType)) throw invalid()
  const type = value.type as DocumentType
  const isReport = type === 'report'
  if (value.projectId !== projectId || !isPositive(value.version) || typeof value.status !== 'string' || !isTime(value.occurredAt) ||
      !isName(value.submittedByName) || !Array.isArray(value.files) ||
      (isReport ? !isPositive(value.round) : typeof value.requestId !== 'string' || !uuid.test(value.requestId)) ||
      ((type === 'similarity' || type === 'assessment') && !isPositive(value.sequence)) ||
      (type === 'receipt' && !isPositive(value.thesisVersion))) throw invalid()
  const files = value.files.map((file: unknown): DocumentFile => {
    if (!record(file) || !fileKinds[type].includes(file.kind as string) || (file.bytes !== null && !isPdfSize(file.bytes))) throw invalid()
    return { kind: file.kind as string, bytes: file.bytes as number | null }
  })
  return {
    key: value.key, type, projectId, requestId: isReport ? null : value.requestId as string, round: isReport ? value.round as number : null,
    version: value.version, title: typeof value.title === 'string' ? value.title : null, status: value.status,
    occurredAt: value.occurredAt as string | null,
    ...(value.submittedByName !== undefined && { submittedByName: value.submittedByName as string | null }),
    review: readActor(value.review), binding: readOutcome(value.binding), files,
    ...(type === 'exam' && { certification: readOutcome(value.certification) }),
    ...((type === 'similarity' || type === 'assessment') && { sequence: value.sequence as number }),
    ...(type === 'assessment' && { exception: readOutcome(value.exception) }),
    ...(type === 'receipt' && { thesisVersion: value.thesisVersion as number }),
    ...(isReport && projectReportReceipt(value.receipt, value.round as number)),
  }
}

async function readJson(path: string, signal: AbortSignal) {
  const response = await fetch(path, { ...requestOptions, signal })
  if (response.status !== 200) throw new DocumentHubError(response.status)
  const data: unknown = await response.json()
  signal.throwIfAborted()
  if (!record(data)) throw new TypeError('Invalid document response')
  return data
}

export async function listDocumentProjects(area: DocumentArea, after: string | null, signal: AbortSignal) {
  const data = await readJson(`/api/v1/${area}/documents/projects${after === null ? '' : '?after=' + target(after)}`, signal)
  if (!Array.isArray(data.projects) || data.projects.length > PAGE_SIZE) throw new TypeError('Invalid document projects')
  const projects = data.projects.map((item: unknown): ReportProject => {
    if (!record(item) || typeof item.projectId !== 'string' || !uuid.test(item.projectId) || typeof item.groupLabel !== 'string' ||
        typeof item.courseCode !== 'string' || typeof item.academicYear !== 'number' || typeof item.termCode !== 'string') {
      throw new TypeError('Invalid document project')
    }
    return { projectId: item.projectId, groupLabel: item.groupLabel, courseCode: item.courseCode, academicYear: item.academicYear, termCode: item.termCode }
  })
  const { nextCursor } = data
  if (nextCursor !== null && (projects.length !== PAGE_SIZE || nextCursor !== projects.at(-1)?.projectId)) throw new TypeError('Invalid project cursor')
  return { projects, nextCursor: nextCursor as string | null }
}

// ตัวเลือกโครงงานใช้ cursor เป็นรหัสโครงงาน ซึ่งไม่บอกว่ารายการก่อนหน้ายังมีสิทธิ์ จึงอ่านทุกหน้าที่แสดงใหม่พร้อมหน้าถัดไป
// ส่วนรายการเอกสารมีกลไกตรวจการเปลี่ยนแปลงใน cursor ของตัวเอง ไม่ใช้ฟังก์ชันนี้
export async function reloadProjectsThroughNextPage(
  area: DocumentArea, shownCount: number, selectedId: () => string, signal: AbortSignal,
): Promise<{ projects: ReportProject[]; nextCursor: string | null }> {
  const loadPage = async (after: string | null) => {
    const page = await listDocumentProjects(area, after, signal)
    return { requests: page.projects, nextCursor: page.nextCursor }
  }
  let count = shownCount
  let interrupted = 0
  while (interrupted < 3) {
    const result = await reloadThroughNextPage(count, loadPage)
    if (result === null) {
      interrupted += 1
      continue
    }
    // รายการเรียงตามรหัสโครงงาน ถ้ารหัสที่เลือกอยู่หลังหน้าที่อ่านแล้ว ยังสรุปว่าหมดสิทธิ์ไม่ได้ จึงอ่านต่อ
    if (result.nextCursor === null || selectedId() <= result.nextCursor) return { projects: result.requests, nextCursor: result.nextCursor }
    count = result.requests.length
  }
  throw new TypeError('Project list kept changing while loading')
}

export async function listProjectDocuments(
  area: DocumentArea, projectId: string, type: DocumentType | null, after: string | null, signal: AbortSignal,
) {
  const id = target(projectId)
  if (after !== null && !cursorPattern.test(after)) throw new TypeError('Invalid document cursor')
  const query = new URLSearchParams({ ...(type !== null && { type }), ...(after !== null && { after }) }).toString()
  const data = await readJson(`/api/v1/${area}/documents/projects/${id}${query && '?' + query}`, signal)
  if (!Array.isArray(data.documents) || data.documents.length > PAGE_SIZE) throw new TypeError('Invalid document page')
  const documents = data.documents.map((item) => readDocument(item, id))
  const { nextCursor } = data
  if (new Set(documents.map((item) => item.key)).size !== documents.length ||
      (nextCursor !== null && (typeof nextCursor !== 'string' || !cursorPattern.test(nextCursor)))) {
    throw new TypeError('Invalid document page')
  }
  return { documents, nextCursor: nextCursor as string | null }
}

// เส้นทางเดียวกับหน้าของโมดูลนั้น การตรวจสิทธิ์ไฟล์จึงเกิดที่ endpoint เดิมทุกครั้ง
export function documentFileUrl(area: DocumentArea, document: HubDocument, kind: string) {
  const invalid = () => new TypeError('This role has no route for the document file')
  if (!fileKinds[document.type].includes(kind) || !isPositive(document.version)) throw invalid()
  const { version } = document
  if (document.type === 'report') {
    const path = `${target(document.projectId)}/report-rounds/${Number(document.round)}/versions/${version}`
    if (area === 'student') return `/api/v1/projects/${path}/${kind === 'signed' ? 'signed-pdf' : 'pdf'}`
    if ((area === 'advisor' && kind === 'original') || (area === 'course-manager' && kind === 'signed')) return `/api/v1/${area}/reports/${path}/pdf`
    throw invalid()
  }
  const request = target(document.requestId ?? '')
  const requestArea = area === 'student' || area === 'course-manager'
  if (document.type === 'continuation' && (requestArea || (area === 'advisor' && kind === 'form'))) {
    return `/api/v1/${area}/continuation/${request}/${kind}`
  }
  if (document.type === 'assessment' && (area === 'advisor' || area === 'course-manager') && isPositive(document.sequence)) {
    return `/api/v1/${area}/continuation/${request}/assessments/${document.sequence}/${kind}`
  }
  if (document.type === 'announcement' && area === 'course-manager') {
    return `/api/v1/${area}/exam-corrections/${request}/announcements/${version}/pdf`
  }
  if (document.type === 'exam' && (requestArea || (area === 'advisor' && kind !== 'evidence'))) {
    return `/api/v1/${area}/exam-requests/${request}/${kind}`
  }
  if (document.type === 'similarity' && area === 'course-manager' && isPositive(document.sequence)) {
    return `/api/v1/${area}/exam-requests/${request}/similarity-checks/${document.sequence}`
  }
  // ที่ปรึกษาเปิดหลักฐานแต่งตั้งผ่านเส้นทางกรรมการเดียวกับหน้ากำหนดสอบ
  if (document.type === 'appointment') return `/api/v1/${area === 'advisor' ? 'examiner' : area}/exam-schedules/${request}/appointment/${version}`
  if (document.type === 'correction') return `/api/v1/${area}/exam-corrections/${request}/versions/${version}/pdf`
  if (document.type === 'thesis' && area !== 'examiner') return `/api/v1/${area}/theses/${request}/versions/${version}/pdf`
  if (document.type === 'receipt' && requestArea) return `/api/v1/${area}/theses/${request}/receipts/${version}/pdf`
  throw invalid()
}

export async function downloadDocument(area: DocumentArea, document: HubDocument, kind: string, signal: AbortSignal) {
  const response = await fetch(documentFileUrl(area, document, kind), { ...requestOptions, signal })
  if (response.status !== 200) throw new DocumentHubError(response.status)
  const blob = await readPdfResponse(response, signal)
  // ใช้ชื่อที่โมดูลต้นทางตั้งให้ ถ้ารูปแบบผิดจึงใช้ชื่อสำรองที่แยกประเภทและฉบับ
  const named = /^attachment; filename="?([\w.-]+\.pdf)"?$/.exec(response.headers.get('content-disposition') ?? '')?.[1]
  return { blob, filename: named ?? `document-${document.type}-v${document.version}-${kind}.pdf` }
}
