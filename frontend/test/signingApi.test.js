import assert from 'node:assert/strict'
import test from 'node:test'
import {
  examSigningPath, fieldSize, getSigningLayout, getSigningPreview, moveFields, reportSigningPath, signDocument, signingErrorMessage,
} from '../src/api/signingApi.ts'

const csrf = 'A'.repeat(43)
const projectId = '00000000-0000-4000-8000-000000000001'
const path = reportSigningPath({ projectId, roundNumber: 2, versionNumber: 3 })
const fields = {
  signature: { page: 1, x: 0.5, y: 0.7, width: 0.2 }, comment: { page: 1, x: 0.12, y: 0.6 },
  evaluation: { page: 1, x: 0.46, y: 0.65 }, date: { page: 1, x: 0.46, y: 0.8 },
}
const sizes = { comment: { width: 0.7, height: 0.05 }, evaluation: { width: 0.38, height: 0.02 }, date: { width: 0.3, height: 0.02 } }
const layout = { pages: [{ width: 595, height: 842 }, { width: 842, height: 595 }], fields, sizes }
const input = { fields, comment: 'ดี', evaluation: 'good' }
const signal = () => new AbortController().signal

function mockFetch(t, handler) {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    calls.push({ url, options })
    return url === '/api/v1/auth/csrf' ? Response.json({ csrfToken: csrf }) : handler(url, options)
  })
  return calls
}

test('CFR-07.08 reads the starting positions of ENG.P.01 and ENG.P.03 and refuses a broken layout', async (t) => {
  let reply = layout
  const calls = mockFetch(t, () => Response.json(reply))
  assert.deepEqual(await getSigningLayout(path, signal()), layout)
  assert.equal(calls[0].url, `/api/v1/advisor/reports/${projectId}/report-rounds/2/versions/3/signature-layout`)
  const { evaluation, ...examFields } = fields
  assert.ok(evaluation)
  reply = { ...layout, fields: examFields }
  assert.deepEqual((await getSigningLayout(examSigningPath(projectId), signal())).fields, examFields)
  assert.equal(calls[1].url, `/api/v1/advisor/exam-requests/${projectId}/signature-layout`)
  assert.throws(() => examSigningPath('../x'), TypeError)
  for (const wrong of [
    null, { ...layout, pages: [] }, { ...layout, sizes: {} }, { ...layout, fields: { ...fields, date: undefined } },
    { ...layout, fields: { ...fields, comment: { page: 3, x: 0, y: 0 } } }, { ...layout, fields: { ...fields, signature: { page: 1, x: 0, y: 0 } } },
  ]) {
    reply = wrong
    await assert.rejects(getSigningLayout(path, signal()), TypeError)
  }
})

test('CFR-07.07 the preview sends the comment in the body, never in the address', async (t) => {
  const calls = mockFetch(t, () => new Response('%PDF-1.7'))
  assert.equal((await getSigningPreview(path, 1, input, signal())).type, 'application/pdf')
  assert.equal(calls.at(-1).url, path + '/signature-preview')
  assert.deepEqual(JSON.parse(calls.at(-1).options.body), { ...input, page: 1 })
})

test('CFR-07.08 fields moved together keep their distance and stay on the page', () => {
  const names = ['signature', 'comment', 'evaluation', 'date']
  const moved = moveFields(layout, names, 0, -0.1)
  assert.deepEqual(names.map((name) => moved[name].y), [0.6, 0.5, 0.55, 0.7])
  const low = moveFields(layout, names, 1, 1)
  assert.equal(low.date.y, 0.98)
  assert.equal(low.signature.y, 0.88, 'the lowest field stops the whole group')
  assert.equal(low.evaluation.x, 0.62)
  const alone = moveFields(layout, ['signature'], 1, 1)
  assert.deepEqual(alone.comment, fields.comment)
  assert.ok(alone.signature.y + fieldSize(layout, 'signature').height <= 1.0001)
  assert.deepEqual(moveFields(layout, ['comment'], -1, -1).comment, { page: 1, x: 0, y: 0 })
})

test('CFR-07.03 sends the password only in the body and explains a refusal', async (t) => {
  let reply = () => Response.json({ reference: 'ref-1' })
  const calls = mockFetch(t, () => reply())
  assert.equal(await signDocument(path, input, 'secret', signal()), 'ref-1')
  const { url, options } = calls.at(-1)
  assert.equal(url, path + '/signature-approval')
  assert.equal(options.headers['X-CSRF-Token'], csrf)
  assert.deepEqual(JSON.parse(options.body), { ...input, password: 'secret' })
  for (const [status, code, text] of [[403, 'PASSWORD_INCORRECT', /รหัสผ่านไม่ถูกต้อง/], [401, 'AUTH_REQUIRED', /เซสชันหมดอายุ/], [403, 'OTHER', /สิทธิ์/]]) {
    reply = () => Response.json({ code }, { status })
    await assert.rejects(signDocument(path, input, 'wrong', signal()), (error) => {
      assert.match(signingErrorMessage(error), text)
      return true
    })
  }
  assert.equal(signingErrorMessage(new Error('x')), null)
})
