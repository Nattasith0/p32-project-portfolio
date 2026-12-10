import { getSessionCsrfToken } from './authApi'
import { isReportRound } from './reportRounds'
import type { ReportRound } from './reportRounds'

export type ScheduleKind = 'event' | 'deadline'
type ScheduleInput = { kind: ScheduleKind; title: string; details: string | null; startsOn: string; endsOn: string | null; reportRound?: ReportRound | null }
export type ScheduleEvent = ScheduleInput & { eventId: string; revision: number; cancelled: boolean }
export type ScheduleView = 'upcoming' | 'all'

type Change =
  | { action: 'create'; input: ScheduleInput }
  | { action: 'edit'; event: ScheduleEvent; input: ScheduleInput }
  | { action: 'cancel'; event: ScheduleEvent }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export class CourseScheduleError extends Error {
  constructor(readonly status: number, readonly code?: string) {
    super('Course schedule request failed')
  }
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && value.length === 36 && UUID.test(value)
}

export function isScheduleDate(value: unknown): value is string {
  if (typeof value !== 'string' || value.length !== 10 || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      value < '2000-01-01' || value > '2199-12-31') return false
  const parsed = new Date(value + 'T00:00:00Z')
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isScheduleEvent(value: unknown): value is ScheduleEvent {
  return isRecord(value) && isId(value.eventId) && Number.isInteger(value.revision) &&
    typeof value.revision === 'number' && value.revision > 0 &&
    (value.kind === 'event' || value.kind === 'deadline') && typeof value.title === 'string' &&
    (value.details === null || typeof value.details === 'string') && typeof value.cancelled === 'boolean' &&
    (value.reportRound === undefined || (value.kind === 'deadline' && isReportRound(value.reportRound))) &&
    isScheduleDate(value.startsOn) && (value.endsOn === null ||
      (value.kind === 'event' && isScheduleDate(value.endsOn) && value.endsOn > value.startsOn))
}

function schedulePath(offeringId: string) {
  if (!isId(offeringId)) throw new TypeError('Invalid course offering')
  return `/api/v1/courses/${offeringId}/schedule`
}

async function request(path: string, expected: number, options: RequestInit) {
  const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store', redirect: 'error', ...options })
  if (response.status !== expected) {
    const error: unknown = await response.json().catch(() => null)
    options.signal?.throwIfAborted()
    throw new CourseScheduleError(response.status, isRecord(error) && typeof error.code === 'string' ? error.code : undefined)
  }
  return response
}

export async function listCourseSchedule(offeringId: string, view: ScheduleView, after: string | null, signal?: AbortSignal) {
  const query = new URLSearchParams({ view })
  if (after !== null) {
    if (!isId(after)) throw new TypeError('Invalid schedule cursor')
    query.set('after', after)
  }
  const data: unknown = await (await request(schedulePath(offeringId) + '?' + query, 200, { signal })).json()
  if (!isRecord(data) || typeof data.canManage !== 'boolean' || !isScheduleDate(data.today) ||
      !Array.isArray(data.events) || data.events.length > 20 || !data.events.every(isScheduleEvent) ||
      (data.nextCursor !== null && !isId(data.nextCursor))) throw new TypeError('Invalid course schedule page')

  return { events: data.events as ScheduleEvent[], canManage: data.canManage, today: data.today, nextCursor: data.nextCursor }
}

export async function getCourseCalendarMonth(
  offeringId: string, month: string, day: string | null, after: string | null, signal?: AbortSignal,
) {
  if (month.length !== 7 || !isScheduleDate(month + '-01') ||
      (day !== null && (!isScheduleDate(day) || !day.startsWith(month + '-'))) ||
      (after !== null && !isId(after))) throw new TypeError('Invalid course calendar period')
  const query = new URLSearchParams({ month })
  if (day !== null) query.set('day', day)
  if (after !== null) query.set('after', after)
  const data: unknown = await (await request(schedulePath(offeringId) + '/month?' + query, 200, { signal })).json()
  if (!isRecord(data) || !Array.isArray(data.days) || data.days.length > 31 ||
      !data.days.every((item: unknown) => isRecord(item) && isScheduleDate(item.date) &&
        item.date.startsWith(month + '-') && Number.isInteger(item.count) && Number(item.count) > 0) ||
      !Array.isArray(data.events) || data.events.length > 20 ||
      !data.events.every((item: unknown) => isRecord(item) && isId(item.eventId) &&
        typeof item.title === 'string' && (item.kind === 'event' || item.kind === 'deadline') &&
        (item.details === null || typeof item.details === 'string')) ||
      (data.nextCursor !== null && !isId(data.nextCursor))) throw new TypeError('Invalid course calendar')

  return {
    days: data.days as { date: string; count: number }[],
    events: data.events as Pick<ScheduleEvent, 'eventId' | 'kind' | 'title' | 'details'>[],
    nextCursor: data.nextCursor,
  }
}

export async function writeCourseSchedule(offeringId: string, change: Change, signal?: AbortSignal) {
  let path = schedulePath(offeringId)
  if (change.action !== 'create') {
    if (!isId(change.event.eventId)) throw new TypeError('Invalid schedule event')
    path += '/' + change.event.eventId
  }
  if (change.action === 'cancel') path += '/cancel'

  const token = await getSessionCsrfToken(signal)
  if (!token) throw new CourseScheduleError(401)
  signal?.throwIfAborted()
  const body = change.action === 'cancel' ? { revision: change.event.revision } :
    { ...change.input, ...(change.action === 'edit' && { revision: change.event.revision }) }
  await request(path, change.action === 'create' ? 201 : 200, {
    method: change.action === 'edit' ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token },
    body: JSON.stringify(body),
    signal,
  })
}
