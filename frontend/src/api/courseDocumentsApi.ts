import { getSessionCsrfToken } from './authApi'

const documentCategories = ['guide', 'regulation', 'form'] as const
export type DocumentCategory = (typeof documentCategories)[number]

export type CourseDocument = {
  documentId: string
  revision: number
  category: DocumentCategory
  title: string
  archived: boolean
  updatedAt: string
}

export type DocumentChange =
  | { action: 'publish'; title: string; category: DocumentCategory; pdf: File }
  | { action: 'replace'; document: CourseDocument; title: string; category: DocumentCategory; pdf: File }
  | { action: 'archive'; document: CourseDocument }

export class CourseDocumentsError extends Error {
  constructor(readonly status: number) {
    super('Course documents request failed')
  }
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && value.length === 36 && uuidPattern.test(value)
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function isDocumentCategory(value: unknown): value is DocumentCategory {
  return documentCategories.some((category) => category === value)
}

function isRevision(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 2147483647
}

function readDocument(value: unknown): CourseDocument {
  if (!isObject(value)) throw new TypeError('Invalid course document')
  const { documentId, revision, title, category, archived, updatedAt } = value
  if (!isUuid(documentId) || !isRevision(revision) || typeof title !== 'string' || !title.trim() ||
    !isDocumentCategory(category) || typeof archived !== 'boolean' || typeof updatedAt !== 'string' ||
    !Number.isFinite(Date.parse(updatedAt))) {
    throw new TypeError('Invalid course document')
  }
  return { documentId, revision, title, category, archived, updatedAt }
}

function documentsPath(offeringId: string) {
  if (!isUuid(offeringId)) throw new TypeError('Invalid course offering')
  return '/api/v1/courses/' + offeringId + '/documents'
}

function documentPath(offeringId: string, document: CourseDocument) {
  if (!isUuid(document.documentId) || !isRevision(document.revision)) throw new TypeError('Invalid document reference')
  return documentsPath(offeringId) + '/' + document.documentId
}

export function courseDocumentDownloadUrl(offeringId: string, document: CourseDocument) {
  return documentPath(offeringId, document) + '/pdf/' + document.revision
}

async function request(path: string, status: number, options: RequestInit) {
  const response = await fetch(path, {
    credentials: 'same-origin', cache: 'no-store', redirect: 'error', ...options,
  })
  if (response.status !== status) throw new CourseDocumentsError(response.status)
  return response
}

export async function listCourseDocuments(offeringId: string, after: string | null, signal?: AbortSignal) {
  if (after !== null && !isUuid(after)) throw new TypeError('Invalid document cursor')
  const query = after === null ? '' : '?after=' + after
  const response = await request(documentsPath(offeringId) + query, 200, { signal })
  const value: unknown = await response.json()
  if (!isObject(value) || typeof value.canManage !== 'boolean' ||
    !Array.isArray(value.documents) || value.documents.length > 20 ||
    (value.nextCursor !== null && !isUuid(value.nextCursor))) {
    throw new TypeError('Invalid course document page')
  }
  const documents = value.documents.map(readDocument)
  if (new Set(documents.map((document) => document.documentId)).size !== documents.length ||
    (value.nextCursor !== null && (value.nextCursor !== documents.at(-1)?.documentId || value.nextCursor === after)) ||
    (!value.canManage && documents.some((document) => document.archived))) {
    throw new TypeError('Invalid course document page')
  }
  return { canManage: value.canManage, documents, nextCursor: value.nextCursor }
}

export async function writeCourseDocument(offeringId: string, change: DocumentChange, signal?: AbortSignal) {
  const endpoint = change.action === 'publish' ? documentsPath(offeringId) : documentPath(offeringId, change.document)
  const token = await getSessionCsrfToken(signal)
  if (!token) throw new CourseDocumentsError(401)
  signal?.throwIfAborted()
  const headers = new Headers({ 'X-CSRF-Token': token })

  if (change.action === 'archive') {
    headers.set('Content-Type', 'application/json')
    await request(endpoint + '/archive', 200, {
      method: 'POST', headers, body: JSON.stringify({ revision: change.document.revision }), signal,
    })
    return
  }

  const form = new FormData()
  form.set('title', change.title)
  form.set('category', change.category)
  form.set('pdf', change.pdf, change.pdf.name)
  if (change.action === 'replace') form.set('revision', String(change.document.revision))
  await request(endpoint, change.action === 'publish' ? 201 : 200, {
    method: change.action === 'publish' ? 'POST' : 'PUT', headers, body: form, signal,
  })
}
