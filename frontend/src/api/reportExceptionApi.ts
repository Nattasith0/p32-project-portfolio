// ข้อยกเว้นหลังปิดรับรอบ 3 ที่ที่ปรึกษาปัจจุบันของโครงงานเป็นผู้บันทึก ยกเลิก และกำหนดวันหมดอายุ
import { getSessionCsrfToken } from './authApi'
import { EXCEPTION_STATES, isInstant, readReportException } from './reportReceipt'
import type { ExceptionState, ReportException } from './reportReceipt'
import { isReportRound, REPORT_ROUNDS } from './reportRounds'
import type { ReportRound } from './reportRounds'
import type { ReportProject, StudentReport } from './studentReportApi'

const PATH = '/api/v1/advisor/reports'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const STATUSES = ['awaiting_advisor', 'changes_requested', 'advisor_approved'] as const

export type GrantedException = ReportException & {
  exceptionId: string
  baseVersion: number
  state: ExceptionState
  expirySetByName: string | null
  expirySetAt: string | null
  cancelledByName: string | null
  cancelledAt: string | null
  cancelReason: string | null
  usedVersion: number | null
  usedAt: string | null
  usedByName: string | null
  canCancel: boolean
  canSetExpiry: boolean
}
export type ExceptionRound = {
  roundNumber: ReportRound
  versionNumber: number | null
  status: StudentReport['status'] | null
  // null คือรายการนี้ยังส่งไม่ได้ตามสถานะ ส่วน 0 คือยังไม่เคยส่ง
  eligibleBaseVersion: number | null
  exceptions: GrantedException[]
}
export type ExceptionProject = ReportProject & { roundThreeClosed: boolean; rounds: ExceptionRound[] }

export class ReportExceptionError extends Error {
  constructor(readonly status: number, readonly code?: string) {
    super('Report exception request failed')
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const isUuid = (value: unknown): value is string => typeof value === 'string' && value.length === 36 && UUID.test(value)
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 2147483647
const isCountOrNull = (value: unknown): value is number | null => value === null || isCount(value)
const invalid = () => new TypeError('Invalid report exception page')

const isTextOrNull = (value: unknown): value is string | null => value === null || typeof value === 'string'
const isInstantOrNull = (value: unknown): value is string | null => value === null || isInstant(value)

function readGranted(value: unknown): GrantedException {
  const exception = readReportException(value)
  if (!isRecord(value) || !isUuid(value.exceptionId) || !isCount(value.baseVersion) ||
      !EXCEPTION_STATES.some((state) => state === value.state) ||
      !isTextOrNull(value.expirySetByName) || !isInstantOrNull(value.expirySetAt) ||
      !isTextOrNull(value.cancelledByName) || !isInstantOrNull(value.cancelledAt) || !isTextOrNull(value.cancelReason) ||
      !isCountOrNull(value.usedVersion) || !isInstantOrNull(value.usedAt) || !isTextOrNull(value.usedByName) ||
      typeof value.canCancel !== 'boolean' || typeof value.canSetExpiry !== 'boolean') throw invalid()
  return {
    ...exception, exceptionId: value.exceptionId, baseVersion: value.baseVersion, state: value.state as ExceptionState,
    expirySetByName: value.expirySetByName, expirySetAt: value.expirySetAt, cancelledByName: value.cancelledByName,
    cancelledAt: value.cancelledAt, cancelReason: value.cancelReason, usedVersion: value.usedVersion,
    usedAt: value.usedAt, usedByName: value.usedByName, canCancel: value.canCancel, canSetExpiry: value.canSetExpiry,
  }
}

function readRound(value: unknown, index: number): ExceptionRound {
  if (!isRecord(value) || value.roundNumber !== REPORT_ROUNDS[index] || !isCountOrNull(value.versionNumber) ||
      (value.status !== null && !STATUSES.some((status) => status === value.status)) ||
      !isCountOrNull(value.eligibleBaseVersion) || !Array.isArray(value.exceptions)) throw invalid()
  return {
    roundNumber: REPORT_ROUNDS[index], versionNumber: value.versionNumber, status: value.status as ExceptionRound['status'],
    eligibleBaseVersion: value.eligibleBaseVersion, exceptions: value.exceptions.map(readGranted),
  }
}

function readProject(value: unknown): ExceptionProject {
  if (!isRecord(value) || !isUuid(value.projectId) || typeof value.groupLabel !== 'string' || typeof value.courseCode !== 'string' ||
      typeof value.academicYear !== 'number' || typeof value.termCode !== 'string' || typeof value.roundThreeClosed !== 'boolean' ||
      !Array.isArray(value.rounds) || value.rounds.length !== REPORT_ROUNDS.length) throw invalid()
  return {
    projectId: value.projectId, groupLabel: value.groupLabel, courseCode: value.courseCode, academicYear: value.academicYear,
    termCode: value.termCode, roundThreeClosed: value.roundThreeClosed, rounds: value.rounds.map(readRound),
  }
}

async function readData(response: Response, expected: number, signal?: AbortSignal) {
  const data: unknown = await response.json().catch(() => null)
  signal?.throwIfAborted()
  if (response.status !== expected) {
    throw new ReportExceptionError(response.status, isRecord(data) && typeof data.code === 'string' ? data.code : undefined)
  }
  if (!isRecord(data)) throw invalid()
  return data
}

const requestOptions = { credentials: 'same-origin', cache: 'no-store', redirect: 'error' } as const

export async function listAdvisorReportExceptions(after: string | null, signal?: AbortSignal) {
  if (after !== null && !isUuid(after)) throw new TypeError('Invalid project cursor')
  const path = `${PATH}/exceptions${after === null ? '' : '?after=' + after.toLowerCase()}`
  const data = await readData(await fetch(path, { ...requestOptions, signal }), 200, signal)
  if (!Array.isArray(data.projects) || data.projects.length > 20 || (data.nextCursor !== null && !isUuid(data.nextCursor))) throw invalid()
  const projects = data.projects.map(readProject)
  if (data.nextCursor !== null && (projects.length !== 20 || data.nextCursor !== projects.at(-1)?.projectId)) throw invalid()
  return { projects, nextCursor: data.nextCursor as string | null }
}

const EXPIRY = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/
const isExpiry = (value: string) => EXPIRY.test(value) && isInstant(value)

function readInputText(value: string) {
  const text = value.trim()
  if (!text || [...text].length > 2000 || !text.isWellFormed() || text.includes('\0')) throw new TypeError('Invalid report exception')
  return text
}

function exceptionsPath(projectId: string, roundNumber: ReportRound, exceptionId?: string) {
  if (!isUuid(projectId) || !isReportRound(roundNumber) || (exceptionId !== undefined && !isUuid(exceptionId))) {
    throw new TypeError('Invalid report exception')
  }
  const base = `${PATH}/${projectId.toLowerCase()}/report-rounds/${roundNumber}/exceptions`
  return exceptionId === undefined ? base : `${base}/${exceptionId.toLowerCase()}`
}

async function post(path: string, body: object, expected: number, signal?: AbortSignal) {
  const token = await getSessionCsrfToken(signal)
  if (!token) throw new ReportExceptionError(401)
  signal?.throwIfAborted()
  const response = await fetch(path, {
    ...requestOptions, method: 'POST', signal,
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token }, body: JSON.stringify(body),
  })
  await readData(response, expected, signal)
}

export async function grantReportException(
  projectId: string, roundNumber: ReportRound,
  input: { baseVersion: number; reason: string; scope: string; expiresAt: string }, signal?: AbortSignal,
) {
  const path = exceptionsPath(projectId, roundNumber)
  const reason = readInputText(input.reason)
  const scope = readInputText(input.scope)
  if (!isCount(input.baseVersion) || !isExpiry(input.expiresAt)) throw new TypeError('Invalid report exception')
  await post(path, { baseVersion: input.baseVersion, reason, scope, expiresAt: input.expiresAt }, 201, signal)
}

export async function cancelReportException(
  projectId: string, roundNumber: ReportRound, exceptionId: string, reason: string, signal?: AbortSignal,
) {
  const path = exceptionsPath(projectId, roundNumber, exceptionId) + '/cancel'
  await post(path, { reason: readInputText(reason) }, 200, signal)
}

export async function setReportExceptionExpiry(
  projectId: string, roundNumber: ReportRound, exceptionId: string, expiresAt: string, signal?: AbortSignal,
) {
  const path = exceptionsPath(projectId, roundNumber, exceptionId) + '/expiry'
  if (!isExpiry(expiresAt)) throw new TypeError('Invalid report exception')
  await post(path, { expiresAt }, 200, signal)
}
