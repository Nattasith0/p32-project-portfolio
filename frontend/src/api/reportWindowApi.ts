// ช่วงรับรายงานสามรอบของรายวิชาและภาคเรียน ผู้ดูแลรายวิชาแก้ได้ ผู้ที่เข้าถึงรายวิชาอ่านได้
import { getSessionCsrfToken } from './authApi'
import { readReportWindows } from './reportReceipt'
import { isReportRound } from './reportRounds'
import type { ReportRound } from './reportRounds'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export class ReportWindowError extends Error {
  constructor(readonly status: number, readonly code?: string) {
    super('Report window request failed')
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function windowsPath(offeringId: string) {
  if (offeringId.length !== 36 || !UUID.test(offeringId)) throw new TypeError('Invalid course offering')
  return `/api/v1/courses/${offeringId}/report-windows`
}

async function request(path: string, options: RequestInit) {
  const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store', redirect: 'error', ...options })
  const data: unknown = await response.json().catch(() => null)
  options.signal?.throwIfAborted()
  if (response.status !== 200) {
    throw new ReportWindowError(response.status, isRecord(data) && typeof data.code === 'string' ? data.code : undefined)
  }
  if (!isRecord(data)) throw new TypeError('Invalid report window response')
  return data
}

export async function listReportWindows(offeringId: string, signal?: AbortSignal) {
  const data = await request(windowsPath(offeringId), { signal })
  if (typeof data.canManage !== 'boolean') throw new TypeError('Invalid report window response')
  return { canManage: data.canManage, rounds: readReportWindows(data.rounds) }
}

export async function saveReportWindow(
  offeringId: string, roundNumber: ReportRound, input: { opensAt: string; closesAt: string; revision: number }, signal?: AbortSignal,
) {
  if (!isReportRound(roundNumber)) throw new TypeError('Invalid report round')
  const path = `${windowsPath(offeringId)}/${roundNumber}`
  const token = await getSessionCsrfToken(signal)
  if (!token) throw new ReportWindowError(401)
  signal?.throwIfAborted()
  const data = await request(path, {
    method: 'PUT', signal, headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token }, body: JSON.stringify(input),
  })
  if (data.roundNumber !== roundNumber || data.revision !== input.revision + 1) throw new TypeError('Invalid report window response')
  return data.revision as number
}
