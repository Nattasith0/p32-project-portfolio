import { createHash } from 'node:crypto'

export function sendPrivateFile(response, { filename, contentType, bytes }) {
  const body = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes)
  const digest = createHash('sha256').update(body).digest('base64')
  if (filename) response.attachment(filename)
  response.type(contentType)
  response.set({
    'Cache-Control': 'no-store, no-transform',
    'Content-Length': String(body.length),
    'Repr-Digest': 'sha-256=:' + digest + ':',
    'X-Content-Type-Options': 'nosniff',
  })
  return response.end(body)
}
