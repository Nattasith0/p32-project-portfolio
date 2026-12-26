import assert from 'node:assert/strict'
import test from 'node:test'
import { readPartnerConfig } from '../src/config/partner.config.js'

const apiKey = 'k'.repeat(32)
const read = (origin, key = apiKey, environment = 'development') => readPartnerConfig({ P32_P1P2_API_ORIGIN: origin, P32_P1P2_API_KEY: key }, environment)

test('no partner settings means sending through the API is off', () => {
  assert.equal(readPartnerConfig({}, 'production'), null)
  assert.equal(readPartnerConfig({ P32_P1P2_API_ORIGIN: ' ', P32_P1P2_API_KEY: '' }, 'development'), null)
})

test('the key only travels over https, or to this machine outside production', () => {
  assert.deepEqual(read('https://p1p2.example', apiKey, 'production'), { mode: 'on', origin: 'https://p1p2.example', apiKey })
  assert.equal(read('http://127.0.0.1:3001').mode, 'local')
  for (const origin of ['http://p1p2.example', 'http://127.0.0.1.evil.example', 'https://p1p2.example/', 'https://user:pass@p1p2.example', 'https://p1p2.example/api', 'ftp://127.0.0.1', '', 'p1p2']) {
    assert.throws(() => read(origin), /P32_P1P2_API_ORIGIN/, origin)
  }
  assert.throws(() => read('http://127.0.0.1:3001', apiKey, 'production'), /https/)
})

test('CFR-01.04 a bad key stops the start without printing it', () => {
  for (const key of ['', 'short', 'has space in the middle', 'กุญแจภาษาไทยยาวพอสมควร']) {
    assert.throws(() => read('https://p1p2.example', key), (error) => /P32_P1P2_API_KEY/.test(error.message) && (!key || !error.message.includes(key)))
  }
})
