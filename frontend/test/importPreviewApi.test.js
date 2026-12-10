import assert from 'node:assert/strict'
import test from 'node:test'
import { requestImportConfirmation, requestImportPreview } from '../src/api/importPreviewApi.ts'

const batch = new File(['{"schema_version":"mock-v1","interface_id":"IF02"}'], 'fixture.json')
const csrfToken = 'a'.repeat(43)
const result = {
  batch: { id: 'DEMO-IF02-B001', interfaceId: 'IF02', referenceVersion: 'REF-1',
    period: { academic_year_id: 'AY2569', term_id: '1' } },
  rows: [{ index: 0, sourceRecordId: 'P1', sourceRecordVersion: 1, targetId: 'P1',
    matchedOfferingId: null, status: 'pending', issues: ['COURSE_MAPPING_REQUIRED'] }],
  canConfirm: false,
  receiptId: null,
  previewFingerprint: null,
}

test('requests a session CSRF token before posting the mock file through the same origin', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options })
    return calls.length === 1 ? Response.json({ csrfToken }) : Response.json(result)
  })
  const preview = await requestImportPreview(batch)
  assert.equal(preview.batch.year, 'AY2569')
  assert.deepEqual(preview.rows, result.rows)
  assert.deepEqual(calls.map(({ url }) => url), ['/api/v1/auth/csrf', '/api/v1/admin/imports/mock-preview'])
  assert.equal(calls[1].options.headers['X-CSRF-Token'], csrfToken)
  assert.equal(calls[1].options.credentials, 'same-origin')
  assert.equal(calls[1].options.cache, 'no-store')
  assert.equal(calls[1].options.body, await batch.text())
})

test('rejects oversize and non-mock files before any request', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch')
  await assert.rejects(requestImportPreview(new File(['x'.repeat(16385)], 'large.json')), { code: 'FILE_SIZE' })
  await assert.rejects(requestImportPreview(new File(['{"schema_version":"v1"}'], 'real.json')), { code: 'INVALID_MOCK_BATCH' })
  assert.equal(fetchMock.mock.callCount(), 0)
})

test('reports expired session without posting and recognizes a disabled route', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 401 }))
  await assert.rejects(requestImportPreview(batch), { code: 'AUTH_REQUIRED' })
  assert.equal(fetchMock.mock.callCount(), 1)
  fetchMock.mock.mockImplementation(async (url) =>
    url.endsWith('/csrf') ? Response.json({ csrfToken }) : new Response(null, { status: 404 }))
  await assert.rejects(requestImportPreview(batch), { code: 'MOCK_DISABLED' })
})

test('rejects contradictory eligibility from the server', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => url.endsWith('/csrf')
    ? Response.json({ csrfToken })
    : Response.json({ ...result, canConfirm: true }))
  await assert.rejects(requestImportPreview(batch), /Invalid import preview eligibility/)
})


test('confirmation sends the original file with preview fingerprint and a fresh CSRF token', async (t) => {
  const calls = []
  const fingerprint = 'b'.repeat(64)
  const receiptId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options })
    return calls.length === 1 ? Response.json({ csrfToken }) : Response.json({ receiptId, replayed: true })
  })
  assert.deepEqual(await requestImportConfirmation(batch, fingerprint), { receiptId, replayed: true })
  assert.deepEqual(calls.map(({ url }) => url), ['/api/v1/auth/csrf', '/api/v1/admin/imports/mock-confirm'])
  assert.equal(calls[1].options.headers['X-Preview-Fingerprint'], fingerprint)
  assert.equal(calls[1].options.headers['X-CSRF-Token'], csrfToken)
  assert.equal(calls[1].options.body, await batch.text())
})

test('rejects stale confirmation without retry and requires a valid receipt on success', async (t) => {
  let response = () => Response.json({ code: 'PREVIEW_CHANGED', message: 'private' }, { status: 409 })
  const mock = t.mock.method(globalThis, 'fetch', async (url) => url.endsWith('/csrf')
    ? Response.json({ csrfToken })
    : response())
  await assert.rejects(requestImportConfirmation(batch, 'b'.repeat(64)), { code: 'PREVIEW_CHANGED' })
  assert.equal(mock.mock.callCount(), 2)
  response = () => Response.json({ receiptId: 'invalid', replayed: false })
  await assert.rejects(requestImportConfirmation(batch, 'b'.repeat(64)), /Invalid import confirmation response/)
})
