import assert from 'node:assert/strict'
import test from 'node:test'
import {
  documentFileUrl, DocumentHubError, downloadDocument, listDocumentProjects, listProjectDocuments, reloadProjectsThroughNextPage,
} from '../src/api/documentHubApi.ts'

const projectId = '00000000-0000-4000-8000-000000001301'
const requestId = '00000000-0000-4000-8000-000000000051'
const base = { projectId, version: 2, occurredAt: '2026-10-10T07:00:00.123456+07:00', review: null }
const report = {
  ...base, key: 'report:1:0000000002', type: 'report', round: 1, status: 'advisor_approved', submittedByName: 'ผู้ส่ง',
  review: { byRole: 'advisor', byName: 'ผู้ตรวจ', at: '2026-10-11T07:00:00Z' },
  files: [{ kind: 'original', bytes: 100 }, { kind: 'signed', bytes: null }],
}
const exam = { ...base, key: 'exam:' + requestId, type: 'exam', requestId, title: 'ขอสอบ', status: 'eligible', review: { byRole: 'course_manager', at: null }, files: [{ kind: 'manuscript', bytes: 90 }] }
const thesis = {
  ...base, key: `thesis:${requestId}:0000000002`, type: 'thesis', requestId, title: 'เล่ม', status: 'endorsed', submittedByName: null,
  binding: { outcome: 'approved', byRole: 'course_manager', byName: null, at: null }, files: [{ kind: 'pdf', bytes: 80 }],
}
const appointment = { ...base, key: `appointment:${requestId}:0000000002`, type: 'appointment', requestId, title: 'ขอสอบ', status: 'current', files: [{ kind: 'appointment', bytes: 70 }] }
const correction = { ...base, key: `correction:${requestId}:0000000002`, type: 'correction', requestId, title: 'แก้', status: 'pending', files: [{ kind: 'pdf', bytes: 60 }] }
const continuation = { ...base, key: 'continuation:' + requestId, type: 'continuation', requestId, title: 'ต่อ', status: 'submitted', files: [{ kind: 'form', bytes: 50 }, { kind: 'evidence', bytes: null }] }
const certification = { outcome: 'certified', byRole: 'advisor', byName: 'อาจารย์ผู้รับรอง', at: '2026-10-12T07:00:00Z' }
const similarity = {
  ...base, key: `similarity:${requestId}:0000000002`, type: 'similarity', requestId, sequence: 2, title: 'ขอสอบ', status: 'revision_required',
  review: { byRole: 'course_manager', byName: 'ผู้ดูแล', at: '2026-10-13T07:00:00Z' }, files: [{ kind: 'report', bytes: 40 }],
}
const cursor = 'a'.repeat(32) + '.report:1:0000000002'

test('reads every document type and keeps undisclosed names apart from missing ones', async (t) => {
  const signal = new AbortController().signal
  let expected = `/api/v1/student/documents/projects/${projectId}`
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, expected)
    assert.equal(options.cache, 'no-store')
    assert.equal(options.signal, signal)
    return Response.json({ documents: [report, exam, thesis, appointment, correction, continuation], nextCursor: null })
  })
  const { documents } = await listProjectDocuments('student', projectId.toUpperCase(), null, null, signal)
  assert.deepEqual(documents.map(({ type }) => type), ['report', 'exam', 'thesis', 'appointment', 'correction', 'continuation'])
  assert.equal(documents[0].review.byName, 'ผู้ตรวจ')
  assert.equal(Object.hasOwn(documents[1], 'submittedByName'), false)
  assert.equal(Object.hasOwn(documents[1].review, 'byName'), false)
  assert.equal(documents[2].submittedByName, null)
  assert.equal(documents[2].binding.byName, null)
  expected += `?type=report&after=${encodeURIComponent(cursor)}`
  await listProjectDocuments('student', projectId, 'report', cursor, signal)
})

test('rejects documents that do not match the contract', async (t) => {
  let body
  t.mock.method(globalThis, 'fetch', async () => Response.json(body))
  const signal = new AbortController().signal
  for (const documents of [[{ ...report, type: 'unknown' }], [{ ...report, projectId: requestId }], [{ ...report, round: undefined }],
    [{ ...exam, requestId: undefined }], [{ ...report, files: [{ kind: 'pdf', bytes: 1 }] }], [{ ...report, files: [{ kind: 'original', bytes: 3 }] }],
    [{ ...report, occurredAt: 'nope' }], [{ ...report, review: { byRole: 'student', at: null } }], [report, report],
    Array.from({ length: 21 }, (_, index) => ({ ...report, key: 'report:1:' + index }))]) {
    body = { documents, nextCursor: null }
    await assert.rejects(listProjectDocuments('student', projectId, null, null, signal), TypeError, JSON.stringify(documents[0]).slice(0, 80))
  }
  for (const nextCursor of ['abc', 7]) {
    body = { documents: [report], nextCursor }
    await assert.rejects(listProjectDocuments('student', projectId, null, null, signal), TypeError)
  }
  await assert.rejects(listProjectDocuments('student', projectId, null, 'bad', signal), TypeError)
  await assert.rejects(listProjectDocuments('student', 'nope', null, null, signal), TypeError)
})

test('reads the advisor certification of exam versions and numbered similarity checks', async (t) => {
  let documents = [{ ...exam, status: 'advisor_certified', certification, files: [{ kind: 'certification', bytes: 90 }] },
    { ...exam, key: 'exam:' + projectId, requestId: projectId, certification: null, files: [{ kind: 'certification', bytes: null }] }, similarity]
  t.mock.method(globalThis, 'fetch', async () => Response.json({ documents, nextCursor: 'a'.repeat(32) + '.' + similarity.key }))
  const signal = new AbortController().signal
  const found = (await listProjectDocuments('course-manager', projectId, null, null, signal)).documents
  assert.deepEqual(found[0].certification, certification)
  assert.equal(found[1].certification, null)
  assert.equal(found[2].sequence, 2)
  for (documents of [[{ ...exam, certification: { ...certification, outcome: 5 } }], [{ ...similarity, sequence: undefined }],
    [{ ...similarity, files: [{ kind: 'pdf', bytes: 40 }] }]]) {
    await assert.rejects(listProjectDocuments('course-manager', projectId, null, null, signal), TypeError)
  }
  assert.equal(documentFileUrl('advisor', exam, 'certification'), `/api/v1/advisor/exam-requests/${requestId}/certification`)
  assert.equal(documentFileUrl('course-manager', similarity, 'report'), `/api/v1/course-manager/exam-requests/${requestId}/similarity-checks/2`)
  for (const [area, doc, kind] of [['advisor', exam, 'evidence'], ['examiner', exam, 'form'], ['student', similarity, 'report'], ['advisor', similarity, 'report']]) {
    assert.throws(() => documentFileUrl(area, doc, kind), TypeError, area + kind)
  }
})

test('maps each document file to the existing module route of the area', () => {
  const p = `/api/v1/projects/${projectId}/report-rounds/1/versions/2`
  assert.equal(documentFileUrl('student', report, 'original'), p + '/pdf')
  assert.equal(documentFileUrl('student', report, 'signed'), p + '/signed-pdf')
  assert.equal(documentFileUrl('advisor', report, 'original'), `/api/v1/advisor/reports/${projectId}/report-rounds/1/versions/2/pdf`)
  assert.equal(documentFileUrl('course-manager', report, 'signed'), `/api/v1/course-manager/reports/${projectId}/report-rounds/1/versions/2/pdf`)
  assert.equal(documentFileUrl('course-manager', continuation, 'form'), `/api/v1/course-manager/continuation/${requestId}/form`)
  assert.equal(documentFileUrl('student', exam, 'manuscript'), `/api/v1/student/exam-requests/${requestId}/manuscript`)
  assert.equal(documentFileUrl('advisor', appointment, 'appointment'), `/api/v1/examiner/exam-schedules/${requestId}/appointment/2`)
  assert.equal(documentFileUrl('student', appointment, 'appointment'), `/api/v1/student/exam-schedules/${requestId}/appointment/2`)
  assert.equal(documentFileUrl('examiner', correction, 'pdf'), `/api/v1/examiner/exam-corrections/${requestId}/versions/2/pdf`)
  assert.equal(documentFileUrl('advisor', thesis, 'pdf'), `/api/v1/advisor/theses/${requestId}/versions/2/pdf`)
  for (const [area, doc, kind] of [['advisor', report, 'signed'], ['course-manager', report, 'original'], ['examiner', report, 'original'],
    ['advisor', continuation, 'evidence'], ['examiner', thesis, 'pdf'], ['student', report, 'pdf']]) {
    assert.throws(() => documentFileUrl(area, doc, kind), TypeError)
  }
})

test('downloads with the server filename and keeps the status of failures', async (t) => {
  let respond = () => new Response('%PDF-1.7\nhub\n%%EOF\n', { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename=thesis-x-v2.pdf' } })
  t.mock.method(globalThis, 'fetch', async () => respond())
  const signal = new AbortController().signal
  assert.equal((await downloadDocument('student', thesis, 'pdf', signal)).filename, 'thesis-x-v2.pdf')
  respond = () => new Response('%PDF-1.7\nhub\n%%EOF\n', { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="../x.exe"' } })
  assert.equal((await downloadDocument('student', thesis, 'pdf', signal)).filename, 'document-thesis-v2-pdf.pdf')
  for (const status of [401, 403, 404, 409, 500]) {
    respond = () => Response.json({ code: 'X' }, { status })
    for (const call of [() => downloadDocument('student', thesis, 'pdf', signal), () => listProjectDocuments('student', projectId, null, null, signal), () => listDocumentProjects('student', null, signal)]) {
      await assert.rejects(call(), (error) => error instanceof DocumentHubError && error.status === status)
    }
  }
})

test('reads accessible projects with the project cursor contract', async (t) => {
  const project = (index) => ({ projectId: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`, groupLabel: 'G', courseCode: 'C', academicYear: 2569, termCode: '1' })
  let body = { projects: Array.from({ length: 20 }, (_, index) => project(index)), nextCursor: project(19).projectId }
  t.mock.method(globalThis, 'fetch', async () => Response.json(body))
  const signal = new AbortController().signal
  assert.equal((await listDocumentProjects('advisor', null, signal)).projects.length, 20)
  body = { projects: [project(1)], nextCursor: project(1).projectId }
  await assert.rejects(listDocumentProjects('advisor', null, signal), TypeError)
})

// รายการโครงงานฝั่ง server เรียงตามรหัส แบ่งหน้าละ 20 ด้วย cursor
function projectServer(t, numbers) {
  const row = (n) => ({ projectId: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, groupLabel: 'G' + n, courseCode: 'C', academicYear: 2569, termCode: '1' })
  const state = { allowed: numbers, calls: 0, id: (n) => row(n).projectId, override: null }
  t.mock.method(globalThis, 'fetch', async (url) => {
    state.calls += 1
    const after = new URL(url, 'http://p32.test').searchParams.get('after')
    if (state.override) { const response = state.override(after); if (response) return response }
    const rows = state.allowed.map(row).filter((item) => after === null || item.projectId > after)
    const projects = rows.slice(0, 20)
    return Response.json({ projects, nextCursor: rows.length > 20 ? projects.at(-1).projectId : null })
  })
  return state
}
const numbers = (from, to) => Array.from({ length: to - from + 1 }, (_, index) => from + index)

test('loading more projects replaces the list with what the server allows now', async (t) => {
  const server = projectServer(t, numbers(1, 45))
  const signal = new AbortController().signal
  const ids = (result) => result.projects.map(({ projectId }) => projectId)
  const grown = await reloadProjectsThroughNextPage('course-manager', 20, () => server.id(3), signal)
  assert.deepEqual(ids(grown), numbers(1, 40).map(server.id))
  assert.equal(grown.nextCursor, server.id(40))
  server.allowed = numbers(1, 45).filter((n) => n % 2 === 0)
  const shrunk = await reloadProjectsThroughNextPage('course-manager', 40, () => server.id(3), signal)
  assert.deepEqual(ids(shrunk), numbers(1, 45).filter((n) => n % 2 === 0).map(server.id))
  assert.equal(shrunk.nextCursor, null)
  server.allowed = []
  assert.deepEqual(await reloadProjectsThroughNextPage('course-manager', 20, () => server.id(3), signal), { projects: [], nextCursor: null })
})

test('reads further before concluding that the selected project is gone', async (t) => {
  const server = projectServer(t, numbers(1, 90))
  const result = await reloadProjectsThroughNextPage('course-manager', 20, () => server.id(55), new AbortController().signal)
  assert.ok(result.projects.some(({ projectId }) => projectId === server.id(55)))
  assert.equal(new Set(result.projects.map(({ projectId }) => projectId)).size, result.projects.length)
})

test('retries when a later page turns empty, gives up after repeated changes and passes failures on', async (t) => {
  const server = projectServer(t, numbers(1, 30))
  const signal = new AbortController().signal
  let empties = 1
  server.override = (after) => (after !== null && empties-- > 0 ? Response.json({ projects: [], nextCursor: null }) : null)
  assert.equal((await reloadProjectsThroughNextPage('student', 20, () => '', signal)).projects.length, 30)
  empties = Infinity
  await assert.rejects(reloadProjectsThroughNextPage('student', 20, () => '', signal), TypeError)
  server.override = () => Response.json({ code: 'X' }, { status: 401 })
  await assert.rejects(reloadProjectsThroughNextPage('student', 20, () => '', signal), (error) => error instanceof DocumentHubError && error.status === 401)
})

const assessment = {
  ...base, key: `assessment:${requestId}:0000000002`, type: 'assessment', requestId, sequence: 2, title: 'ต่อ', status: 'below_normal',
  review: { byRole: 'advisor', byName: 'ที่ปรึกษา', at: '2026-12-05T07:00:00Z' },
  exception: { outcome: 'granted', byRole: 'advisor', byName: 'ที่ปรึกษา', at: '2026-12-05T08:00:00Z' },
  files: [{ kind: 'assessment', bytes: 100 }, { kind: 'exception', bytes: 90 }],
}
const announcement = {
  ...base, key: `announcement:${requestId}:0000000002`, type: 'announcement', requestId, title: 'ขอสอบ', status: 'current',
  review: { byRole: 'course_manager', byName: 'ผู้ดูแล', at: '2026-12-05T07:00:00Z' }, files: [{ kind: 'announcement', bytes: 80 }],
}

test('PLAN-14 reads assessment and announcement history and routes files only to roles that may open them', async (t) => {
  let documents = [assessment, { ...assessment, key: `assessment:${requestId}:0000000001`, sequence: 1, exception: null, files: [{ kind: 'assessment', bytes: 100 }, { kind: 'exception', bytes: null }] }, announcement]
  t.mock.method(globalThis, 'fetch', async () => Response.json({ documents, nextCursor: null }))
  const signal = new AbortController().signal
  const [first, second, notice] = (await listProjectDocuments('course-manager', projectId, null, null, signal)).documents
  assert.equal(first.exception.outcome, 'granted')
  assert.equal(second.exception, null)
  assert.equal(documentFileUrl('advisor', first, 'exception'), `/api/v1/advisor/continuation/${requestId}/assessments/2/exception`)
  assert.equal(documentFileUrl('course-manager', first, 'assessment'), `/api/v1/course-manager/continuation/${requestId}/assessments/2/assessment`)
  assert.equal(documentFileUrl('course-manager', notice, 'announcement'), `/api/v1/course-manager/exam-corrections/${requestId}/announcements/2/pdf`)
  assert.equal(documentFileUrl('advisor', continuation, 'form'), `/api/v1/advisor/continuation/${requestId}/form`)
  for (const [area, item, kind] of [['student', first, 'assessment'], ['examiner', first, 'assessment'], ['advisor', notice, 'announcement'], ['student', notice, 'announcement'], ['advisor', continuation, 'evidence']]) {
    assert.throws(() => documentFileUrl(area, item, kind), TypeError, `${area} ${kind}`)
  }
  for (documents of [[{ ...assessment, sequence: undefined }], [{ ...assessment, files: [{ kind: 'form', bytes: 100 }] }], [{ ...assessment, exception: { byRole: 'advisor', at: null } }]]) {
    await assert.rejects(listProjectDocuments('advisor', projectId, null, null, signal), TypeError)
  }
  documents = [assessment]
  await listProjectDocuments('advisor', projectId, 'assessment', 'a'.repeat(32) + '.' + assessment.key, signal)
})

test('PLAN-10 reads delivery evidence rows with the thesis version they refer to', async (t) => {
  const receipt = {
    ...base, key: `receipt:${requestId}:0000000002`, type: 'receipt', requestId, thesisVersion: 5, title: 'ขอสอบ', status: 'returned',
    submittedByName: 'ผู้ส่ง', review: { byRole: 'course_manager', byName: 'ผู้ดูแล', at: '2026-10-13T07:00:00Z' }, files: [{ kind: 'pdf', bytes: 40 }],
  }
  let documents = [receipt]
  t.mock.method(globalThis, 'fetch', async () => Response.json({ documents, nextCursor: null }))
  const signal = new AbortController().signal
  const [document] = (await listProjectDocuments('student', projectId, 'receipt', 'a'.repeat(32) + '.' + receipt.key, signal)).documents
  assert.deepEqual([document.type, document.version, document.thesisVersion, document.status], ['receipt', 2, 5, 'returned'])
  assert.equal(documentFileUrl('student', document, 'pdf'), `/api/v1/student/theses/${requestId}/receipts/2/pdf`)
  assert.equal(documentFileUrl('course-manager', document, 'pdf'), `/api/v1/course-manager/theses/${requestId}/receipts/2/pdf`)
  for (const area of ['advisor', 'examiner']) assert.throws(() => documentFileUrl(area, document, 'pdf'), TypeError)
  for (const thesisVersion of [undefined, 0]) {
    documents = [{ ...receipt, thesisVersion }]
    await assert.rejects(listProjectDocuments('student', projectId, null, null, signal), TypeError)
  }
})
