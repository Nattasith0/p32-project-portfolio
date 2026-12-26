import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readMailConfig } from '../src/config/mail.config.js'

const settings = { P32_MAIL_USER: 'sender@example.test', P32_MAIL_APP_PASSWORD: 'abcd efgh ijkl mnop', P32_MAIL_TEST_RECIPIENT: 'inbox@example.test' }

test('email stays off when nothing is configured', () => {
  assert.equal(readMailConfig({}, 'development'), null)
  assert.equal(readMailConfig({ P32_MAIL_USER: '', P32_MAIL_APP_PASSWORD: ' ', P32_MAIL_TEST_RECIPIENT: '' }, 'development'), null)
})

test('the App Password works with or without the spaces Google shows', () => {
  assert.deepEqual(readMailConfig(settings, 'development'),
    { host: 'smtp.gmail.com', user: 'sender@example.test', password: 'abcdefghijklmnop', testRecipient: 'inbox@example.test' })
})

test('development always needs a test inbox, so real people never receive test email', () => {
  const { P32_MAIL_TEST_RECIPIENT: _, ...rest } = settings
  assert.throws(() => readMailConfig(rest, 'development'), /P32_MAIL_TEST_RECIPIENT/)
  assert.equal(readMailConfig(rest, 'production').testRecipient, null)
})

test('a half-finished or malformed setting stops the start without showing its value', () => {
  for (const [name, value] of [['P32_MAIL_USER', 'secret-value'], ['P32_MAIL_APP_PASSWORD', ''], ['P32_MAIL_TEST_RECIPIENT', 'secret-value'], ['P32_MAIL_HOST', 'secret value']]) {
    assert.throws(() => readMailConfig({ ...settings, [name]: value }, 'development'),
      (error) => error instanceof TypeError && error.message.includes(name) && !error.message.includes('secret'))
  }
})
