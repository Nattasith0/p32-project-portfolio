import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { after, before, beforeEach, test } from 'node:test'
import { createLineClient } from '../src/modules/notifications/line-client.js'
import { describeDeliveryError } from '../src/modules/notifications/delivery-worker.js'

const user = 'U' + 'a'.repeat(32)
const retryKey = '123e4567-e89b-42d3-a456-426614174000'
let server, client, apiOrigin, seen, status

before(async () => {
  server = createServer(async (request, response) => {
    let body = ''
    for await (const chunk of request) body += chunk
    seen.push({ path: request.url, method: request.method, headers: request.headers, body: JSON.parse(body) })
    if (status === 'hang') return
    response.writeHead(status, { 'Content-Type': 'application/json', Location: '/elsewhere' }).end(JSON.stringify({ message: 'secret ' + user }))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  apiOrigin = `http://127.0.0.1:${server.address().port}`
  client = createLineClient({ apiOrigin, accessToken: 'token' })
})
beforeEach(() => { seen = []; status = 200 })
after(() => { server.closeAllConnections(); server.close() })

const failure = (sender = client) => sender.push({ to: user, text: 'x', retryKey }).then(() => null, (error) => error)

test('a push carries the token and the key that stops LINE from sending it twice', async () => {
  await client.push({ to: user, text: 'สวัสดี', retryKey })
  const [{ path, method, headers, body }] = seen
  assert.deepEqual([path, method, headers.authorization, headers['x-line-retry-key']], ['/v2/bot/message/push', 'POST', 'Bearer token', retryKey])
  assert.deepEqual(body, { to: user, messages: [{ type: 'text', text: 'สวัสดี' }] })
})

test('a reply uses the reply token and no retry key, which LINE rejects there', async () => {
  await client.reply({ replyToken: 'reply', text: 'x' })
  assert.equal(seen[0].path, '/v2/bot/message/reply')
  assert.equal(seen[0].headers['x-line-retry-key'], undefined)
  assert.deepEqual(seen[0].body, { replyToken: 'reply', messages: [{ type: 'text', text: 'x' }] })
})

test('409 means LINE already accepted this message, so it counts as sent', async () => {
  status = 409
  assert.equal(await failure(), null)
})

test('only failures that LINE says may pass later are retried, and no answer text is kept', async () => {
  for (const [code, permanent] of [[500, false], [503, false], [429, false], [400, true], [401, true], [403, true], [302, true]]) {
    status = code
    const error = await failure()
    assert.equal(Boolean(error?.permanent), permanent, String(code))
    assert.equal(describeDeliveryError(error), 'LINE_' + code)
    assert.doesNotMatch(error.message, /secret|Uaaa/)
  }
  assert.equal(seen.length, 7, 'redirects are not followed')
})

test('a silent or unreachable service is a failure that can be retried', async () => {
  status = 'hang'
  const slow = await failure(createLineClient({ apiOrigin, accessToken: 'token', timeoutMs: 100 }))
  assert.deepEqual([describeDeliveryError(slow), Boolean(slow.permanent)], ['LINE_TIMEOUT', false])
  const gone = await failure(createLineClient({ apiOrigin: 'http://127.0.0.1:1', accessToken: 'token' }))
  assert.deepEqual([describeDeliveryError(gone), Boolean(gone.permanent)], ['LINE_UNREACHABLE', false])
})
