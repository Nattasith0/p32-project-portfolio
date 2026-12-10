import assert from 'node:assert/strict'
import test from 'node:test'
import { avatarPath, getAvatarInputError, getProfile, profileErrorMessage, ProfileError, updateDisplayName, uploadAvatar } from '../src/api/profileApi.ts'

const profile = { username: 'student_demo', email: 'student@example.test', displayName: 'สมชาย', accountStatus: 'active',
  roles: [{ roleCode: 'student', roleName: 'นักศึกษาในโครงงาน' }], revision: 2, avatarVersion: null }
const csrf = 'A'.repeat(43)

function mockFetch(t, handlers) {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    calls.push({ url, options })
    if (url === '/api/v1/auth/csrf') return Response.json({ csrfToken: csrf })
    return handlers(url, options)
  })
  return calls
}

test('reads only the own profile with cookies, never cached', async (t) => {
  const signal = new AbortController().signal
  const calls = mockFetch(t, () => Response.json({ profile }))
  assert.deepEqual(await getProfile(signal), profile)
  assert.equal(calls[0].url, '/api/v1/profile')
  assert.equal(calls[0].options.credentials, 'same-origin')
  assert.equal(calls[0].options.cache, 'no-store')
  assert.equal(calls[0].options.signal, signal)
})

test('rejects a malformed or oversized-field profile response instead of showing it', async (t) => {
  mockFetch(t, () => Response.json({ profile: { ...profile, avatarVersion: 'x' } }))
  await assert.rejects(getProfile(new AbortController().signal), TypeError)
})

test('sends the name with the session CSRF token and the revision, and returns the saved profile', async (t) => {
  const calls = mockFetch(t, () => Response.json({ profile: { ...profile, displayName: 'ชื่อใหม่', revision: 3 } }))
  const saved = await updateDisplayName(2, 'ชื่อใหม่', new AbortController().signal)
  assert.equal(saved.displayName, 'ชื่อใหม่')
  const write = calls.at(-1)
  assert.equal(write.options.method, 'PUT')
  assert.equal(write.options.headers.get('X-CSRF-Token'), csrf)
  assert.deepEqual(JSON.parse(write.options.body), { revision: 2, displayName: 'ชื่อใหม่' })
})

test('uploads the picture as multipart with only the revision and the image', async (t) => {
  const calls = mockFetch(t, () => Response.json({ profile: { ...profile, avatarVersion: 1 } }))
  await uploadAvatar(2, new File([new Uint8Array([1, 2, 3])], 'me.png', { type: 'image/png' }), new AbortController().signal)
  const body = calls.at(-1).options.body
  assert.deepEqual([...body.keys()].sort(), ['image', 'revision'])
  assert.equal(body.get('revision'), '2')
  assert.equal(calls.at(-1).options.headers.has('Content-Type'), false, 'the browser sets the multipart boundary')
})

test('maps failures to messages that explain what to do', () => {
  assert.match(profileErrorMessage(new ProfileError(401)), /^เซสชันหมดอายุ/)
  assert.match(profileErrorMessage(new ProfileError(409)), /โหลดข้อมูลล่าสุด/)
  assert.match(profileErrorMessage(new ProfileError(413)), /2 MiB/)
  assert.match(profileErrorMessage(new ProfileError(400, 'INVALID_AVATAR_IMAGE', 'ใช้รูปนี้ไม่ได้ ตัวอย่าง')), /ตัวอย่าง/)
  assert.match(profileErrorMessage(new ProfileError(400, 'INVALID_PROFILE')), /1–80/)
  assert.match(profileErrorMessage(new Error('x')), /ลองอีกครั้ง/)
})

test('checks picture type and size before upload and builds a versioned picture URL', () => {
  assert.notEqual(getAvatarInputError(null), '')
  assert.notEqual(getAvatarInputError(new File(['x'], 'a.gif', { type: 'image/gif' })), '')
  assert.notEqual(getAvatarInputError(new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'a.png', { type: 'image/png' })), '')
  assert.notEqual(getAvatarInputError(new File([], 'a.png', { type: 'image/png' })), '')
  assert.equal(getAvatarInputError(new File(['x'], 'a.webp', { type: 'image/webp' })), '')
  assert.equal(avatarPath(3), '/api/v1/profile/avatar?v=3')
})
