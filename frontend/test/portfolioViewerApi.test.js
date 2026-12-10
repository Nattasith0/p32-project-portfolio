import assert from 'node:assert/strict'
import test from 'node:test'
import { downloadSharedPortfolioFile, getSharedPortfolio, listSharedPortfolios, sharedFilePath, sharedOwnerAvatarPath, ViewerError, viewerErrorMessage } from '../src/api/portfolioViewerApi.ts'

const share = '11111111-1111-4111-8111-111111111111'
const item = { shareId: share, title: 'ระบบ', summary: 'สรุป', contribution: 'ทำ', skills: ['SQL'], collaborators: null,
  updatedAt: '2026-12-07T01:00:00Z', courseCode: 'ENGSE', academicYear: 2569, termCode: '1', hasFile: false,
  owner: { displayName: 'เจ้าของ', avatarVersion: null } }

test('lists shared works with the session only and validates every field', async (t) => {
  const signal = new AbortController().signal
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/v1/portfolio/shared?after=' + share)
    assert.equal(options.credentials, 'same-origin')
    assert.equal(options.cache, 'no-store')
    assert.equal(options.signal, signal)
    return Response.json({ items: [item], nextCursor: null })
  })
  assert.deepEqual(await listSharedPortfolios(share, signal), { items: [item], nextCursor: null })
})

test('rejects a response that carries unexpected shapes or a bad cursor', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ items: [{ ...item, owner: { displayName: 1 } }], nextCursor: null }))
  await assert.rejects(listSharedPortfolios(null, new AbortController().signal), TypeError)
  t.mock.method(globalThis, 'fetch', async () => Response.json({ items: [], nextCursor: 'not-a-uuid' }))
  await assert.rejects(listSharedPortfolios(null, new AbortController().signal), TypeError)
})

test('keeps the failure code so a revoked status is explained differently from a closed work', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ code: 'PORTFOLIO_VIEWER_STATUS_REQUIRED' }, { status: 403 }))
  const error = await getSharedPortfolio(share, new AbortController().signal).catch((failure) => failure)
  assert.ok(error instanceof ViewerError)
  assert.match(viewerErrorMessage(error), /ยืนยันสถานะนักศึกษาภายใน/)
  assert.match(viewerErrorMessage(new ViewerError(404)), /ปิดการเปิดชม/)
  assert.match(viewerErrorMessage(new ViewerError(401)), /^เซสชันหมดอายุ/)
})

test('never builds a request for an identifier that is not a UUID', async () => {
  assert.throws(() => sharedFilePath('../../auth/me'), TypeError)
  assert.throws(() => sharedOwnerAvatarPath('x', 1), TypeError)
  assert.equal(sharedFilePath(share), `/api/v1/portfolio/shared/${share}/file`)
  await assert.rejects(getSharedPortfolio('../x', new AbortController().signal), ViewerError)
})

const pdfBytes = new TextEncoder().encode(['%PDF-1.7', '1 0 obj', '<<>>', 'endobj', '%%EOF', ''].join(String.fromCharCode(10)))

test('downloads the shared PDF through fetch with the contract file name and checks the bytes', async (t) => {
  const signal = new AbortController().signal
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/v1/portfolio/shared/' + share + '/file')
    assert.equal(options.credentials, 'same-origin')
    assert.equal(options.signal, signal)
    return new Response(pdfBytes, { status: 200, headers: { 'Content-Type': 'application/pdf' } })
  })
  const file = await downloadSharedPortfolioFile(share, signal)
  assert.equal(file.filename, 'portfolio.pdf')
  assert.equal(file.blob.size, pdfBytes.length)
})

test('a denied download throws the status and never turns the error body into a file', async (t) => {
  for (const [status, code] of [[401, 'UNAUTHENTICATED'], [403, 'PORTFOLIO_VIEWER_STATUS_REQUIRED'], [404, 'PORTFOLIO_NOT_FOUND']]) {
    t.mock.method(globalThis, 'fetch', async () => Response.json({ code }, { status }))
    await assert.rejects(downloadSharedPortfolioFile(share, new AbortController().signal),
      (error) => error instanceof ViewerError && error.status === status && error.code === code)
  }
})

test('a 200 that is not a valid PDF is rejected before anything can be saved', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ ok: true }))
  await assert.rejects(downloadSharedPortfolioFile(share, new AbortController().signal), TypeError)
  t.mock.method(globalThis, 'fetch', async () => new Response('not a pdf at all', { headers: { 'Content-Type': 'application/pdf' } }))
  await assert.rejects(downloadSharedPortfolioFile(share, new AbortController().signal), TypeError)
})
