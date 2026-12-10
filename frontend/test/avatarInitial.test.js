import assert from 'node:assert/strict'
import test from 'node:test'
import { initialOf } from '../src/components/account/initial.ts'

test('uses the first whole character of the account name and a placeholder for blank names', () => {
  assert.equal(initialOf('  Somchai Jaidee '), 'S')
  assert.equal(initialOf('สมชาย ใจดี'), 'ส')
  assert.equal(initialOf('👩‍💻 dev'), '👩‍💻', 'a joined emoji is not split in the middle')
  assert.equal(initialOf('   '), '?')
})
