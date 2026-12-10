// PLAN-10 / FR-13.02–13.04: หลักฐานเข้าเล่มและส่งให้อาจารย์ ใช้ตัวช่วยคำขอและข้อความผิดพลาดร่วมกับหน้าเล่ม
import { getReportPdfInputError, isPdfSize, readPdfResponse } from './reportFile'
import { readThesisJson, ThesisError, thesisPath, writeThesisChange } from './thesisReviewApi'

export type ReceiptArea = 'student' | 'course-manager'
export const receiptStatusLabels = {
  waiting: 'รอหลักฐานส่งเล่ม', pending: 'รอผู้ดูแลรายวิชาตรวจรับ', returned: 'ส่งกลับแก้หลักฐาน', accepted: 'ตรวจรับแล้ว',
} as const
export const receiptOutcomes = { accepted: 'ตรวจรับ', returned: 'ส่งกลับแก้หลักฐาน' } as const
type ReceiptOutcome = keyof typeof receiptOutcomes
export type ApprovedThesis = { version: number; decidedAt: string; pdfBytes: number }
export type ReceiptSubmission = {
  sequence: number; thesisVersion: number; submittedAt: string; submittedByName: string; pdfBytes: number
  status: 'pending' | ReceiptOutcome
  review: { outcome: ReceiptOutcome; reason: string | null; reviewer: string; reviewedAt: string } | null
}
export type ReceiptPage = { approved: ApprovedThesis[]; submissions: ReceiptSubmission[]; nextBefore: number | null }

const PAGE_SIZE = 10

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 1 && value < 2147483647
const isDateTime = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value))
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''

function readApproved(value: unknown): ApprovedThesis {
  if (!isRecord(value) || !isNumber(value.version) || !isDateTime(value.decidedAt) || !isPdfSize(value.pdfBytes)) {
    throw new TypeError('Invalid approved thesis')
  }
  return { version: value.version, decidedAt: value.decidedAt, pdfBytes: value.pdfBytes }
}

// ผลตรวจต้องตรงกับสถานะ และการส่งกลับต้องมีเหตุผล
function readReview(value: unknown, status: unknown): ReceiptSubmission['review'] {
  if (status === 'pending' && value === null) return null
  if (!isRecord(value) || (status !== 'accepted' && status !== 'returned') || value.outcome !== status ||
      !isText(value.reviewer) || !isDateTime(value.reviewedAt) ||
      (value.reason !== null && !isText(value.reason)) || (status === 'returned' && value.reason === null)) {
    throw new TypeError('Invalid receipt review')
  }
  return { outcome: status, reason: value.reason as string | null, reviewer: value.reviewer, reviewedAt: value.reviewedAt }
}

function readSubmission(value: unknown): ReceiptSubmission {
  if (!isRecord(value) || !isNumber(value.sequence) || !isNumber(value.thesisVersion) || !isDateTime(value.submittedAt) ||
      !isText(value.submittedByName) || !isPdfSize(value.pdfBytes)) throw new TypeError('Invalid receipt submission')
  return {
    sequence: value.sequence, thesisVersion: value.thesisVersion, submittedAt: value.submittedAt,
    submittedByName: value.submittedByName, pdfBytes: value.pdfBytes,
    review: readReview(value.review, value.status), status: value.status as ReceiptSubmission['status'],
  }
}

export async function getThesisReceipts(area: ReceiptArea, requestId: string, before: number | null, signal: AbortSignal): Promise<ReceiptPage> {
  if (before !== null && !isNumber(before)) throw new TypeError('Invalid receipt cursor')
  const query = before === null ? '' : '?before=' + before
  const data = await readThesisJson<unknown>(thesisPath(area, requestId) + '/receipts' + query, signal)
  if (!isRecord(data) || !Array.isArray(data.approved) || !Array.isArray(data.submissions) || data.submissions.length > PAGE_SIZE) {
    throw new TypeError('Invalid receipt page')
  }
  const submissions = data.submissions.map(readSubmission)
  let previous = before ?? Infinity
  for (const { sequence } of submissions) {
    if (sequence >= previous) throw new TypeError('Invalid receipt order')
    previous = sequence
  }
  if (data.nextBefore !== null && (submissions.length !== PAGE_SIZE || data.nextBefore !== previous)) {
    throw new TypeError('Invalid receipt cursor')
  }
  return { approved: data.approved.map(readApproved), submissions, nextBefore: data.nextBefore as number | null }
}

// previous คือฉบับหลักฐานล่าสุดที่หน้าแสดงอยู่ รุ่นเล่มมาจากตัวเลือกที่ผู้ใช้เห็น ไม่เดาจากรุ่นล่าสุด
export function submitThesisReceipt(requestId: string, previous: number, form: FormData, signal: AbortSignal) {
  const thesisVersion = Number(form.get('thesisVersion'))
  if (!isNumber(thesisVersion)) throw new ThesisError(400, 'กรุณาเลือกเล่มรุ่นที่อนุมัติเข้าเล่ม')
  const file = form.get('pdf')
  const error = getReportPdfInputError(file instanceof File ? file : null)
  if (!(file instanceof File) || error) throw new ThesisError(400, error ?? 'กรุณาเลือกไฟล์ PDF')
  const body = new FormData()
  body.set('thesisVersion', String(thesisVersion))
  body.set('previous', String(previous))
  body.set('pdf', file.type === 'application/pdf' ? file : new File([file], file.name, { type: 'application/pdf' }))
  return writeThesisChange(thesisPath('student', requestId) + '/receipts', body, 201, signal)
}

export function reviewThesisReceipt(requestId: string, sequence: number, form: FormData, signal: AbortSignal) {
  const outcome = form.get('outcome')
  const reason = String(form.get('reason') ?? '').trim()
  if ((outcome !== 'accepted' && outcome !== 'returned') || [...reason].length > 2000 || (outcome === 'returned' && !reason)) {
    throw new ThesisError(400, 'กรุณาเลือกผลตรวจ และระบุเหตุผลเมื่อส่งกลับแก้หลักฐาน (ไม่เกิน 2,000 ตัวอักษร)')
  }
  return writeThesisChange(`${thesisPath('course-manager', requestId)}/receipts/${sequence}/review`,
    JSON.stringify({ outcome, reason: reason || null }), 204, signal)
}

export function receiptPdfUrl(area: ReceiptArea, requestId: string, sequence: number) {
  if (!isNumber(sequence)) throw new TypeError('Invalid receipt revision')
  return `${thesisPath(area, requestId)}/receipts/${sequence}/pdf`
}

export async function downloadReceiptPdf(area: ReceiptArea, requestId: string, sequence: number, signal?: AbortSignal) {
  const response = await fetch(receiptPdfUrl(area, requestId, sequence), {
    signal, credentials: 'same-origin', cache: 'no-store', redirect: 'error', headers: { Accept: 'application/pdf' },
  })
  if (response.status !== 200) throw new ThesisError(response.status)
  const blob = await readPdfResponse(response, signal)
  return { blob, filename: `thesis-receipt-${requestId.toLowerCase()}-v${sequence}.pdf` }
}
