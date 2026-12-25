import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { appendClientAddress } from '../client-address.mjs'

const forwarded = (remoteAddress, header) => {
  const request = { headers: header === undefined ? {} : { 'x-forwarded-for': header }, socket: { remoteAddress } }
  appendClientAddress(request)
  return request.headers['x-forwarded-for']
}

test('CFR-04.11 forwards the connecting address and keeps it after any value the client sent', () => {
  assert.equal(forwarded('198.51.100.1'), '198.51.100.1')
  assert.equal(forwarded('::ffff:198.51.100.1'), '198.51.100.1')
  assert.equal(forwarded('2001:db8::1'), '2001:db8::1')
  assert.equal(forwarded('198.51.100.1', '203.0.113.9'), '203.0.113.9, 198.51.100.1')
})

test('CFR-04.11 refuses to run the web app without the server that adds the address', () => {
  const directory = fileURLToPath(new URL('..', import.meta.url))
  const env = { ...process.env }
  delete env.P32_WEB_SERVER
  const code = "import('./next.config.ts').then(({ default: d }) => { const f = d.default ?? d; f('phase-production-build'); try { f(process.argv[1]); process.exit(3) } catch { process.exit(0) } })"
  for (const phase of ['phase-development-server', 'phase-production-server']) {
    assert.equal(spawnSync(process.execPath, ['--import', 'tsx', '-e', code, phase], { cwd: directory, env }).status, 0, phase)
  }
})
