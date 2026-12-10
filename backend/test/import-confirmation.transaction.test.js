import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import test from 'node:test'
import { createMockImportTransaction } from '../src/modules/imports/import-confirmation.transaction.js'

function setup({ commitCommand = 'COMMIT' } = {}) {
  const commands = []
  const releases = []
  const client = Object.assign(new EventEmitter(), {
    async query({ text, query_timeout: queryTimeout }) {
      commands.push(text)
      assert.equal(queryTimeout, 10000)
      return { command: text === 'COMMIT' ? commitCommand : text }
    },
    release(discard) {
      releases.push(discard)
    },
  })
  const withTransaction = createMockImportTransaction({ async connect() { return client } }, {})
  return { withTransaction, client, commands, releases }
}

test('runs the import lock and settings before the operation and releases after COMMIT', async () => {
  const { withTransaction, client, commands, releases } = setup()
  const result = await withTransaction(async () => {
    assert.deepEqual(commands, [
      'BEGIN ISOLATION LEVEL READ COMMITTED',
      "SET LOCAL statement_timeout = '5s'",
      "SET LOCAL lock_timeout = '2s'",
      "SET LOCAL idle_in_transaction_session_timeout = '15s'",
      'SELECT pg_advisory_xact_lock(32, 3)',
    ])
    return 'receipt'
  })
  assert.equal(result, 'receipt')
  assert.equal(commands.at(-1), 'COMMIT')
  assert.deepEqual(releases, [false])
  assert.equal(client.listenerCount('error'), 0)
})

test('rolls back a failed operation and discards the connection', async () => {
  const { withTransaction, commands, releases } = setup()
  const failure = new Error('Write failed')
  await assert.rejects(withTransaction(async () => { throw failure }), (error) => error === failure)
  assert.equal(commands.at(-1), 'ROLLBACK')
  assert.equal(commands.includes('COMMIT'), false)
  assert.deepEqual(releases, [true])
})

test('never returns a receipt if the server did not acknowledge COMMIT', async () => {
  const { withTransaction, commands, releases } = setup({ commitCommand: 'ROLLBACK' })
  await assert.rejects(withTransaction(async () => 'receipt'), /did not confirm COMMIT/)
  assert.deepEqual(commands.slice(-2), ['COMMIT', 'ROLLBACK'])
  assert.deepEqual(releases, [true])
})
