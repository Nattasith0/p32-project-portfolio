import assert from 'node:assert/strict'
import test from 'node:test'
import { getSignature, getSignatureInputError, removeSignature, SignatureError, signatureErrorMessage, signaturePath, uploadSignature } from '../src/api/signatureApi.ts'

const csrf = 'A'.repeat(43)
const uploadedAt = '2026-12-24T02:00:00.000Z'
const signal = () => new AbortController().signal

function mockFetch(t, handler) {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    calls.push({ url, options })
    return url === '/api/v1/auth/csrf' ? Response.json({ csrfToken: csrf }) : handler(url, options)
  })
  return calls
}

test('CFR-07.01 reads, uploads and removes the own signature with the session CSRF token', async (t) => {
  const calls = mockFetch(t, (url, { method }) => Response.json({ signature: { uploadedAt: method === 'DELETE' ? null : uploadedAt } }))
  assert.equal(await getSignature(signal()), uploadedAt)
  assert.equal(calls[0].options.cache, 'no-store')

  const file = new File(['x'], 'sign.png', { type: 'image/png' })
  assert.equal(await uploadSignature(file, signal()), uploadedAt)
  const put = calls.at(-1)
  assert.equal(put.url, '/api/v1/signature/image')
  assert.equal(put.options.method, 'PUT')
  assert.equal(put.options.headers['X-CSRF-Token'], csrf)
  assert.deepEqual([...put.options.body.keys()], ['image'])

  assert.equal(await removeSignature(signal()), null)
  assert.equal(calls.at(-1).options.method, 'DELETE')
  assert.equal(calls.at(-1).options.headers['X-CSRF-Token'], csrf)
  assert.equal(signaturePath(uploadedAt), '/api/v1/signature/image?v=' + Date.parse(uploadedAt))
})

test('CFR-07.01 explains rejected files and refuses malformed responses', async (t) => {
  let reply = () => Response.json({ code: 'INVALID_SIGNATURE_IMAGE', message: 'ใช้รูปนี้ไม่ได้' }, { status: 400 })
  mockFetch(t, () => reply())
  await assert.rejects(uploadSignature(new File(['x'], 'a.png'), signal()), (error) => {
    assert.ok(error instanceof SignatureError)
    assert.equal(signatureErrorMessage(error), 'ใช้รูปนี้ไม่ได้')
    return true
  })
  reply = () => new Response('proxy error', { status: 502 })
  await assert.rejects(getSignature(signal()), (error) => signatureErrorMessage(error) === 'ดำเนินการไม่สำเร็จ กรุณาลองอีกครั้ง')
  reply = () => Response.json({ signature: { uploadedAt: 'เมื่อวาน' } })
  await assert.rejects(getSignature(signal()), TypeError)
  assert.match(signatureErrorMessage(new SignatureError(401)), /เซสชันหมดอายุ/)
})

test('CFR-07.01 checks type and size before sending', () => {
  const file = (size, type) => ({ size, type })
  assert.equal(getSignatureInputError(file(1024 * 1024, 'image/png')), '')
  assert.match(getSignatureInputError(file(1024 * 1024 + 1, 'image/png')), /1 MiB/)
  assert.match(getSignatureInputError(file(10, 'image/jpeg')), /PNG/)
  assert.match(getSignatureInputError(file(0, 'image/png')), /ว่างเปล่า/)
})
