import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readLineConfig } from '../src/config/line.config.js'

const real = { P32_LINE_CHANNEL_SECRET: 'a'.repeat(32), P32_LINE_CHANNEL_ACCESS_TOKEN: 'token+/=', P32_LINE_OFFICIAL_ACCOUNT_ID: '@p32demo' }
const simulated = { P32_LINE_CHANNEL_SECRET: 'a'.repeat(32), P32_LINE_CHANNEL_ACCESS_TOKEN: 'token', P32_LINE_SIMULATOR_ORIGIN: 'http://127.0.0.1:5180' }

test('LINE stays off when nothing is configured', () => {
  assert.equal(readLineConfig({}, 'development'), null)
  assert.equal(readLineConfig(Object.fromEntries(Object.keys(real).map((name) => [name, ' '])), 'development'), null)
})

test('the real service is always api.line.me and shows how to add the account', () => {
  assert.deepEqual(readLineConfig(real, 'production'), {
    mode: 'on', apiOrigin: 'https://api.line.me', channelSecret: 'a'.repeat(32), accessToken: 'token+/=',
    account: { id: '@p32demo', url: 'https://line.me/R/ti/p/%40p32demo' },
  })
})

test('the simulator only runs on this computer and never in production', () => {
  const config = readLineConfig(simulated, 'development')
  assert.equal(config.mode, 'simulator')
  assert.equal(config.apiOrigin, 'http://127.0.0.1:5180')
  assert.equal(config.account.url, 'http://127.0.0.1:5180/')
  assert.throws(() => readLineConfig(simulated, 'production'), /P32_LINE_SIMULATOR_ORIGIN/)
  for (const origin of ['http://example.test:80', 'https://api.line.me', 'http://127.0.0.1:5180/path', 'http://127.0.0.1.example.test', 'nonsense']) {
    assert.throws(() => readLineConfig({ ...simulated, P32_LINE_SIMULATOR_ORIGIN: origin }, 'development'), /P32_LINE_SIMULATOR_ORIGIN/, origin)
  }
})

test('a half-finished or malformed setting stops the start without showing its value', () => {
  for (const [name, value] of [['P32_LINE_CHANNEL_SECRET', ''], ['P32_LINE_CHANNEL_SECRET', 'secret-value'], ['P32_LINE_CHANNEL_ACCESS_TOKEN', ''],
    ['P32_LINE_CHANNEL_ACCESS_TOKEN', 'secret value'], ['P32_LINE_OFFICIAL_ACCOUNT_ID', ''], ['P32_LINE_OFFICIAL_ACCOUNT_ID', 'secret-value']]) {
    assert.throws(() => readLineConfig({ ...real, [name]: value }, 'development'),
      (error) => error instanceof TypeError && error.message.includes(name) && !/secret.value/.test(error.message), name)
  }
})
