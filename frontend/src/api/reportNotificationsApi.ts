import { getSessionCsrfToken } from './authApi'
import { isReportRound, type ReportRound } from './reportRounds'

const path = '/api/v1/report-notifications'
const kinds = ['submitted', 'changes_requested', 'advisor_approved'] as const

export type ReportNotificationKind = typeof kinds[number]
export type ReportNotification = {
  projectId: string
  groupLabel: string
  roundNumber: ReportRound
  versionNumber: number
  kind: ReportNotificationKind
  occurredAt: string
}
export type ReportNotifications = { notifications: ReportNotification[]; hasMore: boolean }

function isNotification(value: unknown): value is ReportNotification {
  if (!value || typeof value !== 'object') return false
  const item = value as Record<string, unknown>
  return typeof item.projectId === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(item.projectId) &&
    typeof item.groupLabel === 'string' && isReportRound(item.roundNumber) &&
    typeof item.versionNumber === 'number' && Number.isInteger(item.versionNumber) &&
    item.versionNumber > 0 && item.versionNumber <= 2147483647 &&
    kinds.some((kind) => kind === item.kind) &&
    typeof item.occurredAt === 'string' && Number.isFinite(Date.parse(item.occurredAt))
}

export async function listReportNotifications(signal: AbortSignal): Promise<ReportNotifications> {
  const response = await fetch(path, {
    credentials: 'same-origin', cache: 'no-store', redirect: 'error', signal,
  })
  if (!response.ok) throw new Error('Could not load report notifications')
  const data: unknown = await response.json()
  if (!data || typeof data !== 'object' || !('notifications' in data) || !('hasMore' in data) ||
    !Array.isArray(data.notifications) || data.notifications.length > 20 ||
    !data.notifications.every(isNotification) || typeof data.hasMore !== 'boolean') {
    throw new TypeError('Invalid report notifications response')
  }
  return { notifications: data.notifications, hasMore: data.hasMore }
}

export async function markReportNotificationRead(item: ReportNotification, signal: AbortSignal) {
  const token = await getSessionCsrfToken(signal)
  if (!token) throw new Error('Session required')
  const eventPath = [item.projectId, item.roundNumber, item.versionNumber, item.kind].join('/')
  const response = await fetch(path + '/' + eventPath + '/read', {
    method: 'POST', credentials: 'same-origin', redirect: 'error', signal,
    headers: { 'X-CSRF-Token': token },
  })
  if (response.status !== 204 && response.status !== 404) throw new Error('Could not mark notification as read')
}
