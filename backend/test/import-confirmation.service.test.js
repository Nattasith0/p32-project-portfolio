import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createImportConfirmationService } from '../src/modules/imports/import-confirmation.service.js'
import { digestImportPackage, digestImportRecord, fingerprintImportPreview } from '../src/modules/imports/import-digest.js'
import { previewImport } from '../src/modules/imports/import-preview.service.js'

const read = async (name) => JSON.parse(await readFile(new URL(`../examples/import-preview/${name}.json`, import.meta.url), 'utf8'))
const [if01, if02, reference] = await Promise.all([read('if01-mock'), read('if02-mock'), read('reference-snapshot')])
const actorUserId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const receiptId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

function setup(overrides = {}) {
  const calls = []
  const repository = {
    async hasActiveSystemAdmin(actor) {
      calls.push('authorize')
      assert.equal(actor, actorUserId)
      return true
    },
    async findReceipt() { calls.push('find'); return null },
    async readSnapshot() { calls.push('snapshot'); return reference },
    async insertConfirmation(payload) {
      calls.push('insert')
      assert.equal(payload.actorUserId, actorUserId)
      assert.equal(payload.packageDigest, digestImportPackage(if01))
      assert.equal(payload.records.length, 2)
      assert.equal(payload.records[0].recordDigest, digestImportRecord(if01.period, if01.records[0].data))
      return receiptId
    },
    ...overrides,
  }
  const service = createImportConfirmationService({
    async withTransaction(operation) {
      calls.push('transaction')
      return operation(repository)
    },
  })
  return { calls, ...service }
}

function input(batch = if01) {
  return { actorUserId, batch, previewFingerprint: fingerprintImportPreview(batch, previewImport(batch, reference)) }
}

test('confirms a ready batch by rechecking and passing all new records to one transaction', async () => {
  const { confirmImport, calls } = setup()
  assert.deepEqual(await confirmImport(input()), { receiptId, replayed: false })
  assert.deepEqual(calls, ['transaction', 'authorize', 'find', 'snapshot', 'insert'])
})

test('denies an actor whose system-admin access was revoked after preview', async () => {
  const { confirmImport, calls } = setup({ async hasActiveSystemAdmin() { return false } })
  await assert.rejects(confirmImport(input()), { code: 'FORBIDDEN' })
  assert.deepEqual(calls, ['transaction'])
})

test('blocks a batch when the reference revision has changed since preview', async () => {
  const { confirmImport, calls } = setup({
    async readSnapshot() { return { ...reference, referenceVersion: 'DEMO-REF-02' } },
  })
  await assert.rejects(confirmImport(input()), { code: 'PREVIEW_CHANGED' })
  assert.ok(!calls.includes('insert'))
})

test('blocks a mixed batch and an otherwise ready batch with a stale fingerprint', async () => {
  const { confirmImport, calls } = setup()
  await assert.rejects(confirmImport(input(if02)), { code: 'IMPORT_NOT_READY' })
  const changed = structuredClone(if01)
  changed.records[0].data.course_code = 'DEMO-CHANGED'
  await assert.rejects(confirmImport({ ...input(), batch: changed }), { code: 'PREVIEW_CHANGED' })
  assert.ok(!calls.includes('insert'))
})

test('returns the original receipt for an exact replay and rejects a changed batch under the same ID', async () => {
  const { confirmImport, calls } = setup({
    async findReceipt() { return { receiptId, packageDigest: digestImportPackage(if01) } },
  })
  const reordered = Object.fromEntries(Object.entries(if01).reverse())
  assert.deepEqual(await confirmImport(input(reordered)), { receiptId, replayed: true })
  const changed = structuredClone(if01)
  changed.records[0].data.course_code = 'DEMO-CHANGED'
  await assert.rejects(confirmImport(input(changed)), { code: 'BATCH_ID_CONFLICT' })
  assert.ok(!calls.includes('snapshot'))
  assert.ok(!calls.includes('insert'))
})

test('only writes newly ready records and blocks conflicting persisted versions', async () => {
  const first = if01.records[0]
  const historical = {
    interface_id: 'IF01', source_system: 'P1P2',
    source_record_id: first.source_record_id, source_record_version: first.source_record_version,
    record_digest: digestImportRecord(if01.period, first.data),
  }
  const snapshot = { ...reference, importedRecords: [historical] }
  const { confirmImport } = setup({
    async readSnapshot() { return snapshot },
    async insertConfirmation({ records }) {
      assert.deepEqual(records.map((record) => record.sourceRecordId), [if01.records[1].source_record_id])
      return receiptId
    },
  })
  const previewFingerprint = fingerprintImportPreview(if01, previewImport(if01, snapshot))
  assert.deepEqual(await confirmImport({ ...input(), previewFingerprint }), { receiptId, replayed: false })
  const changed = structuredClone(if01)
  changed.records[0].data.course_code = 'DEMO-CHANGED'
  await assert.rejects(confirmImport(input(changed)), { code: 'IMPORT_NOT_READY' })
})

test('does not report success when the transaction fails after preparing a receipt', async () => {
  const service = createImportConfirmationService({
    async withTransaction(operation) {
      await operation({
        async hasActiveSystemAdmin() { return true },
        async findReceipt() { return null },
        async readSnapshot() { return reference },
        async insertConfirmation() { return receiptId },
      })
      throw new Error('Transaction did not commit')
    },
  })
  await assert.rejects(service.confirmImport(input()), /Transaction did not commit/)
})

test('rejects a missing server actor and malformed input before transaction', async () => {
  const { confirmImport, calls } = setup()
  await assert.rejects(confirmImport({ ...input(), actorUserId: 'not-a-user' }), TypeError)
  await assert.rejects(confirmImport({ ...input(), previewFingerprint: 'not-a-digest' }), { code: 'INVALID_CONFIRMATION_INPUT' })
  await assert.rejects(confirmImport({ ...input(), batch: {} }), { code: 'INVALID_CONFIRMATION_INPUT' })
  assert.deepEqual(calls, [])
})
