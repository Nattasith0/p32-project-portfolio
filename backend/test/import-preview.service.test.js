import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { previewImport } from '../src/modules/imports/import-preview.service.js'

async function readFixture(name) {
  const contents = await readFile(new URL(`../examples/import-preview/${name}.json`, import.meta.url), 'utf8')
  return JSON.parse(contents)
}

const [if01, if02, reference, if01Version2] = await Promise.all([
  readFixture('if01-mock'), readFixture('if02-mock'), readFixture('reference-snapshot'),
  readFixture('if01-mock-v2'),
])

test('PREVIEW-01 keeps both offerings in the same term as distinct targets', () => {
  const result = previewImport(if01, reference)
  assert.equal(result.canConfirm, true)
  assert.deepEqual(result.rows.map(({ targetId, status }) => [targetId, status]), [
    ['DEMO-OFFERING-A', 'ready'], ['DEMO-OFFERING-B', 'ready'],
  ])
})

test('PREVIEW-02 matches an approved project to its exact offering', () => {
  const result = previewImport({ ...if02, records: [if02.records[0]] }, reference)
  assert.equal(result.canConfirm, true)
  assert.equal(result.rows[0].matchedOfferingId, 'DEMO-OFFERING-A')
  assert.deepEqual(result.batch.period, if02.period)
  assert.equal(result.batch.referenceVersion, reference.referenceVersion)
})

test('PREVIEW-03 to PREVIEW-05 distinguish pending mapping and row errors', () => {
  const result = previewImport(if02, reference)
  assert.deepEqual(result.rows.slice(1, 6).map(({ status, issues }) => [status, issues]), [
    ['pending', ['COURSE_MAPPING_REQUIRED']],
    ['error', ['COURSE_OFFERING_NOT_FOUND']],
    ['error', ['COURSE_OFFERING_PERIOD_MISMATCH']],
    ['error', ['PROJECT_NOT_APPROVED']],
    ['error', ['UNKNOWN_PROJECT_MEMBER', 'UNKNOWN_PROJECT_ADVISOR']],
  ])
})

test('PREVIEW-06 distinguishes a replay from a conflict under the same version', () => {
  const original = if02.records.at(-1)
  const reordered = Object.fromEntries(Object.entries(original.data).reverse())
  const same = previewImport({ ...if02, records: [{ ...original, data: reordered }] }, reference)
  assert.equal(same.rows[0].status, 'already_imported')
  assert.equal(same.canConfirm, false)

  const changed = { ...original, data: { ...original.data, title: 'ชื่อเปลี่ยนในรุ่นเดิม' } }
  const conflict = previewImport({ ...if02, records: [changed] }, reference)
  assert.deepEqual(conflict.rows[0].issues, ['RECORD_VERSION_CONFLICT'])
  assert.equal(conflict.canConfirm, false)
})

test('PREVIEW-07 blocks a mixed batch and leaves both inputs unchanged', () => {
  const before = structuredClone({ if02, reference })
  const result = previewImport(if02, reference)
  assert.equal(result.canConfirm, false)
  assert.equal(result.rows[0].status, 'ready')
  assert.equal(result.rows.at(-1).status, 'already_imported')
  assert.deepEqual({ if02, reference }, before)
})

test('flags both copies of a duplicate project in one batch', () => {
  const first = if02.records[0]
  const second = { ...first, source_record_id: 'DEMO-DUPLICATE' }
  const result = previewImport({ ...if02, records: [first, second] }, reference)
  assert.equal(result.canConfirm, false)
  assert.ok(result.rows.every(({ issues }) => issues.includes('DUPLICATE_TARGET')))
})

test('fails closed for malformed mock envelopes and missing records', () => {
  assert.deepEqual(previewImport({ ...if02, schema_version: 'unknown' }, reference).issues, ['INVALID_MOCK_BATCH'])
  const result = previewImport({ ...if02, records: [null] }, reference)
  assert.equal(result.canConfirm, false)
  assert.deepEqual(result.rows[0].issues, ['INVALID_RECORD'])
})


test('a newer source version is ready and an exact older replay stays already imported', () => {
  const old = if01.records[0]
  const newer = if01Version2.records[0]
  const imported = (record) => ({ ...record, interface_id: 'IF01', source_system: 'P1P2', period: if01.period })
  const before = { ...reference, importedRecords: [imported(old)] }
  const preview = previewImport(if01Version2, before)
  assert.equal(preview.rows[0].sourceRecordVersion, 2)
  assert.equal(preview.rows[0].status, 'ready')
  assert.equal(preview.canConfirm, true)

  const after = { ...reference, importedRecords: [imported(old), imported(newer)] }
  const replay = previewImport({ ...if01, records: [old] }, after)
  assert.equal(replay.rows[0].status, 'already_imported')
  assert.equal(replay.canConfirm, false)
})

test('blocks an unseen lower source version under the same source identity', () => {
  const latest = {
    ...if01Version2.records[0], source_record_version: 3,
    interface_id: 'IF01', source_system: 'P1P2', period: if01.period,
  }
  const result = previewImport(if01Version2, { ...reference, importedRecords: [latest] })
  assert.equal(result.canConfirm, false)
  assert.deepEqual(result.rows[0].issues, ['RECORD_VERSION_OUTDATED'])
  const unrelated = previewImport(if01Version2, {
    ...reference, importedRecords: [{ ...latest, interface_id: 'IF02', source_system: 'P31' }],
  })
  assert.equal(unrelated.canConfirm, true)
})

test('blocks two versions of the same source record inside one mock package', () => {
  const older = if01.records[0]
  const newer = {
    ...if01Version2.records[0],
    data: { ...if01Version2.records[0].data, course_offering_id: 'DEMO-OTHER-OFFERING' },
  }
  const result = previewImport({ ...if01, records: [older, newer] }, reference)
  assert.equal(result.canConfirm, false)
  assert.ok(result.rows.every(({ issues }) => issues.includes('DUPLICATE_SOURCE_RECORD')))
})


test('matches the requested offering and period when an ID exists in multiple terms', () => {
  const batch = { ...if02, records: [if02.records[0]] }
  const sameIdOtherTerm = {
    course_offering_id: 'DEMO-OFFERING-A',
    period: { ...if02.period, term_id: '2' },
  }
  const snapshot = { ...reference, offerings: [...reference.offerings, sameIdOtherTerm] }
  const result = previewImport(batch, snapshot)
  assert.equal(result.canConfirm, true)
  assert.equal(result.rows[0].matchedOfferingId, 'DEMO-OFFERING-A')

  const mismatch = previewImport({ ...batch, period: { ...batch.period, term_id: '3' } }, snapshot)
  assert.deepEqual(mismatch.rows[0].issues, ['COURSE_OFFERING_PERIOD_MISMATCH'])
  assert.equal(mismatch.rows[0].matchedOfferingId, null)
})
