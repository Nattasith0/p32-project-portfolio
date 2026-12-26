import assert from 'node:assert/strict'
import test from 'node:test'
import { PortfolioError, portfolioErrorMessage, savePortfolioSharing } from '../src/api/portfolioApi.ts'
import { acknowledgeNotice, getMyPrivacy, getPrivacyNotice, PrivacyError, privacyErrorMessage, setConsent } from '../src/api/privacyApi.ts'

const notice = {
  version: '0.1', publishedAt: '2026-12-22T00:00:00Z',
  content: {
    title: 'ประกาศ', label: 'ฉบับร่าง', acknowledge: 'รับทราบ',
    sections: [{ heading: '1', body: 'ก' }],
    consents: { avatar: 'ยินยอมรูป', portfolio_share: 'ยินยอมแชร์', signature: 'ยินยอมลายเซ็น' },
  },
}
const privacy = {
  noticeVersion: '0.1', acknowledgedAt: null,
  consents: { avatar: { granted: false, at: null }, portfolio_share: { granted: true, at: '2026-12-22T01:00:00Z' }, signature: { granted: false, at: null } },
}
const csrf = 'A'.repeat(43)
const signal = () => new AbortController().signal

function mockFetch(t, handler) {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    calls.push({ url, options })
    if (url === '/api/v1/auth/csrf') return Response.json({ csrfToken: csrf })
    return handler(url, options)
  })
  return calls
}

test('reads the notice and the own privacy state without caching', async (t) => {
  const calls = mockFetch(t, (url) => Response.json(url.endsWith('/notice') ? { notice } : { privacy }))
  assert.deepEqual(await getPrivacyNotice(signal()), notice)
  assert.deepEqual(await getMyPrivacy(signal()), privacy)
  assert.deepEqual(calls.map((call) => call.url), ['/api/v1/privacy/notice', '/api/v1/privacy/me'])
  for (const call of calls) {
    assert.equal(call.options.cache, 'no-store')
    assert.equal(call.options.credentials, 'same-origin')
  }
})

test('rejects responses that do not have the expected shape', async (t) => {
  mockFetch(t, (url) => Response.json(url.endsWith('/notice')
    ? { notice: { ...notice, content: { ...notice.content, sections: 'x' } } }
    : { privacy: { ...privacy, consents: { avatar: privacy.consents.avatar } } }))
  await assert.rejects(getPrivacyNotice(signal()), TypeError)
  await assert.rejects(getMyPrivacy(signal()), TypeError)
})

test('acknowledges and changes consent with the session CSRF token and the shown version', async (t) => {
  const calls = mockFetch(t, () => Response.json({ privacy }))
  await acknowledgeNotice('0.1', signal())
  let write = calls.at(-1)
  assert.equal(write.url, '/api/v1/privacy/acknowledgement')
  assert.equal(write.options.method, 'POST')
  assert.equal(write.options.headers['X-CSRF-Token'], csrf)
  assert.deepEqual(JSON.parse(write.options.body), { version: '0.1' })

  await setConsent('avatar', false, '0.1', signal())
  write = calls.at(-1)
  assert.equal(write.url, '/api/v1/privacy/consents/avatar')
  assert.equal(write.options.method, 'PUT')
  assert.deepEqual(JSON.parse(write.options.body), { granted: false, version: '0.1' })
})

test('keeps the server code so a new notice version can be handled', async (t) => {
  mockFetch(t, () => Response.json({ code: 'PRIVACY_NOTICE_CHANGED', message: 'มีฉบับใหม่' }, { status: 409 }))
  await assert.rejects(acknowledgeNotice('0.1', signal()), (error) => {
    assert.ok(error instanceof PrivacyError)
    assert.equal(error.status, 409)
    assert.equal(error.code, 'PRIVACY_NOTICE_CHANGED')
    assert.equal(privacyErrorMessage(error), 'มีฉบับใหม่')
    return true
  })
  assert.equal(privacyErrorMessage(new PrivacyError(401)), 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง')
  assert.equal(privacyErrorMessage(new Error('x')), 'ดำเนินการไม่สำเร็จ กรุณาลองอีกครั้ง')
})

test('a sharing save refused for missing consent is not reported as lost project access', async (t) => {
  mockFetch(t, () => Response.json({ code: 'CONSENT_REQUIRED', message: 'ต้องให้ความยินยอมก่อนเปิดแชร์' }, { status: 403 }))
  await assert.rejects(
    savePortfolioSharing('10000000-0000-4000-8000-000000000001', 1, { shareWork: true, shareFile: false }, signal()),
    (error) => {
      assert.ok(error instanceof PortfolioError)
      assert.equal(error.code, 'CONSENT_REQUIRED')
      assert.equal(portfolioErrorMessage(error), 'ต้องให้ความยินยอมก่อนเปิดแชร์')
      return true
    })
})
