import { getSessionCsrfToken } from './authApi'

const COURSES_PATH = '/api/v1/courses'
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Offering = { offeringId: string; courseCode: string; academicYear: number; termCode: string; canManage: boolean }
export type Announcement = {
  announcementId: string
  revision: number
  title: string
  content: string
  archived: boolean
  publishedAt: string
  updatedAt: string
  imageAlt?: string
}
type AnnouncementInput = { title: string; content: string; image?: File; imageAlt?: string; removeImage?: boolean }

export class CourseAnnouncementsError extends Error {
  constructor(readonly status: number, readonly code?: string) {
    super('Course announcements request failed')
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && value.length === 36 && UUID_PATTERN.test(value)
}

function isOffering(value: unknown): value is Offering {
  return isRecord(value) && isUuid(value.offeringId) && typeof value.courseCode === 'string' &&
    typeof value.termCode === 'string' && typeof value.academicYear === 'number' && Number.isInteger(value.academicYear) &&
    typeof value.canManage === 'boolean'
}

function isAnnouncement(value: unknown): value is Announcement {
  return isRecord(value) && isUuid(value.announcementId) && typeof value.title === 'string' &&
    typeof value.content === 'string' && typeof value.revision === 'number' && Number.isInteger(value.revision) &&
    value.revision > 0 && typeof value.archived === 'boolean' &&
    typeof value.publishedAt === 'string' && Number.isFinite(Date.parse(value.publishedAt)) &&
    typeof value.updatedAt === 'string' && Number.isFinite(Date.parse(value.updatedAt)) &&
    (value.imageAlt === undefined || (typeof value.imageAlt === 'string' && value.imageAlt.trim().length > 0))
}

function coursePath(offeringId: string) {
  if (!isUuid(offeringId)) throw new TypeError('Invalid course offering')
  return `${COURSES_PATH}/${offeringId}/announcements`
}

export function announcementImageUrl(offeringId: string, announcement: Announcement) {
  if (!isUuid(announcement.announcementId) || !Number.isInteger(announcement.revision) || announcement.revision < 1) {
    throw new TypeError('Invalid announcement image reference')
  }
  return `${coursePath(offeringId)}/${announcement.announcementId}/image/${announcement.revision}`
}

function cursorQuery(after: string | null) {
  if (after === null) return ''
  if (!isUuid(after)) throw new TypeError('Invalid course cursor')
  return `?after=${after}`
}

async function request(path: string, expected: number, options: RequestInit) {
  const response = await fetch(path, {
    credentials: 'same-origin', cache: 'no-store', redirect: 'error', ...options,
  })
  if (response.status !== expected) {
    const error: unknown = await response.json().catch(() => null)
    options.signal?.throwIfAborted()
    throw new CourseAnnouncementsError(response.status, isRecord(error) && typeof error.code === 'string' ? error.code : undefined)
  }
  return response
}

async function readPage<T>(path: string, key: string, validate: (value: unknown) => value is T, signal?: AbortSignal) {
  const response = await request(path, 200, { signal })
  const data: unknown = await response.json()
  if (!isRecord(data)) throw new TypeError('Invalid course page')
  const items = data[key]
  if (!Array.isArray(items) || items.length > 20 || !items.every(validate) ||
      (data.nextCursor !== null && !isUuid(data.nextCursor))) {
    throw new TypeError('Invalid course page')
  }
  return { data, items: items as T[], nextCursor: data.nextCursor }
}

export async function listCourseOfferings(after: string | null, signal?: AbortSignal) {
  const { items, nextCursor } = await readPage(COURSES_PATH + cursorQuery(after), 'offerings', isOffering, signal)
  return { offerings: items, nextCursor }
}

export async function listCourseAnnouncements(offeringId: string, after: string | null, signal?: AbortSignal) {
  const { data, items, nextCursor } = await readPage(
    coursePath(offeringId) + cursorQuery(after), 'announcements', isAnnouncement, signal,
  )
  if (typeof data.canManage !== 'boolean') throw new TypeError('Invalid course announcement permissions')
  return { canManage: data.canManage, announcements: items, nextCursor }
}

type Mutation =
  | { action: 'publish'; input: AnnouncementInput }
  | { action: 'edit'; announcement: Announcement; input: AnnouncementInput }
  | { action: 'archive'; announcement: Announcement }

export async function writeCourseAnnouncement(offeringId: string, change: Mutation, signal?: AbortSignal) {
  let path = coursePath(offeringId)
  if (change.action !== 'publish') {
    if (!isUuid(change.announcement.announcementId)) throw new TypeError('Invalid announcement ID')
    path += `/${change.announcement.announcementId}`
  }
  if (change.action === 'archive') path += '/archive'

  const token = await getSessionCsrfToken(signal)
  if (!token) throw new CourseAnnouncementsError(401)
  signal?.throwIfAborted()

  const headers: Record<string, string> = { 'X-CSRF-Token': token }
  const revision = change.action === 'publish' ? null : change.announcement.revision
  let body: FormData | string
  if (change.action === 'archive') {
    body = JSON.stringify({ revision })
  } else {
    const { title, content, image, imageAlt, removeImage } = change.input
    if (image && imageAlt) {
      const form = new FormData()
      form.set('title', title)
      form.set('content', content)
      form.set('image', image)
      form.set('imageAlt', imageAlt)
      if (revision !== null) form.set('revision', String(revision))
      body = form
    } else {
      body = JSON.stringify({
        title, content, ...(revision !== null && { revision }),
        ...(change.action === 'edit' && removeImage && { removeImage: true }),
      })
    }
  }
  if (typeof body === 'string') headers['Content-Type'] = 'application/json'

  await request(path, change.action === 'publish' ? 201 : 200, {
    method: change.action === 'edit' ? 'PUT' : 'POST',
    signal, headers, body,
  })
}
