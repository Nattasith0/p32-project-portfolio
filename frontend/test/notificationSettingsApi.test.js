import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import {
  emailModeNote, getEmailSettings, getLineSettings, lineModeNote, notificationSettingsErrorMessage, requestLineCode, setEmailEnabled, setLineEnabled, unlinkLine,
} from '../src/api/notificationSettingsApi.ts'

const realFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = realFetch })
const signal = new AbortController().signal
const email = { address: 'student@example.test', enabled: false, mode: 'test' }

test('reads the settings and rejects an unknown shape', async () => {
  globalThis.fetch = async () => Response.json({ email })
  assert.deepEqual(await getEmailSettings(signal), email)
  for (const bad of [{}, { email: { ...email, enabled: 'yes' } }, { email: { ...email, mode: 'toString' } }]) {
    globalThis.fetch = async () => Response.json(bad)
    await assert.rejects(getEmailSettings(signal), TypeError)
  }
})

test('saves only the choice, with the CSRF token', async () => {
  const calls = []
  globalThis.fetch = async (path, options) => {
    calls.push([path, options])
    return path.endsWith('/csrf') ? Response.json({ csrfToken: 'a'.repeat(43) }) : Response.json({ email: { ...email, enabled: true } })
  }
  assert.equal((await setEmailEnabled(true, signal)).enabled, true)
  const [path, options] = calls.at(-1)
  assert.equal(path, '/api/v1/notification-settings/email')
  assert.equal(options.method, 'PUT')
  assert.equal(options.body, '{"enabled":true}')
  assert.equal(options.headers['X-CSRF-Token'], 'a'.repeat(43))
})

test('explains an expired session and is honest while sending is off or in trial', async () => {
  globalThis.fetch = async () => Response.json({ code: 'UNAUTHENTICATED', message: 'x' }, { status: 401 })
  const error = await getEmailSettings(signal).catch((failure) => failure)
  assert.match(notificationSettingsErrorMessage(error), /เซสชันหมดอายุ/)
  assert.match(emailModeNote.off, /ยังไม่ได้เปิดส่ง/)
  assert.match(emailModeNote.test, /กล่องทดลอง/)
})

const line = { linked: true, enabled: true, mode: 'simulator', account: { id: 'ตัวจำลอง LINE', url: 'http://127.0.0.1:5180/' } }

test('reads the LINE state and refuses an account address that is not a web link', async () => {
  globalThis.fetch = async () => Response.json({ email, line })
  assert.deepEqual(await getLineSettings(signal), line)
  globalThis.fetch = async () => Response.json({ email, line: { ...line, linked: false, mode: 'off', account: null } })
  assert.equal((await getLineSettings(signal)).account, null)
  for (const change of [{ linked: 'yes' }, { mode: 'toString' }, { account: undefined }, { account: { id: '@x', url: 'javascript:alert(1)' } }]) {
    globalThis.fetch = async () => Response.json({ line: { ...line, ...change } })
    await assert.rejects(getLineSettings(signal), TypeError)
  }
  assert.match(lineModeNote.simulator, /ไม่ได้ส่งไปที่ LINE จริง/)
  assert.match(lineModeNote.off, /ยังไม่ได้เปิดส่ง/)
})

test('LINE changes carry the CSRF token and a code is only accepted when it was created', async () => {
  const calls = []
  const reply = (body, status) => { globalThis.fetch = async (path, options) => {
    if (path.endsWith('/csrf')) return Response.json({ csrfToken: 'a'.repeat(43) })
    calls.push([options.method, path, options.body, options.headers['X-CSRF-Token'].length])
    return Response.json(body, { status })
  } }
  reply({ line }, 200)
  await setLineEnabled(false, signal)
  await unlinkLine(signal)
  reply({ code: 'ABCD-2345', expiresAt: '2026-12-25T00:00:00Z' }, 201)
  assert.equal((await requestLineCode(signal)).code, 'ABCD-2345')
  assert.deepEqual(calls, [
    ['PUT', '/api/v1/notification-settings/line', '{"enabled":false}', 43],
    ['DELETE', '/api/v1/notification-settings/line/link', undefined, 43],
    ['POST', '/api/v1/notification-settings/line/link-code', undefined, 43],
  ])
  reply({ code: 'x', expiresAt: 'soon' }, 201)
  await assert.rejects(requestLineCode(signal), TypeError)
  reply({ message: 'ระบบยังไม่ได้เปิดใช้การแจ้งเตือนทาง LINE' }, 409)
  assert.match(notificationSettingsErrorMessage(await requestLineCode(signal).catch((error) => error)), /ยังไม่ได้เปิดใช้/)
})
