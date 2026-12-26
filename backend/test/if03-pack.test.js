import assert from 'node:assert/strict'
import test from 'node:test'
import { buildIf03Pack } from '../src/modules/exports/if03-pack.js'
import { verifyReceipt } from '../src/modules/exports/if03-receipt.js'

const project = (extra = {}) => ({ projectId: 'p-1', groupLabel: 'กลุ่มสมมติ', projectRef: 'PRJ-1', latest: null,
  evidence: [{ milestone: 'thesis', evidenceId: 't-1', version: 2 }, { milestone: 'report_1', evidenceId: 'e-1', version: 1 }], ...extra })
const build = (projects, options) => buildIf03Pack({ academicYear: 2569, termCode: '2', projects }, options)

test('FR-16.02, CFR-01.05 the pack uses the shared envelope with references only', () => {
  const built = build([project()], { now: new Date('2026-12-25T03:00:00Z') })
  const pack = JSON.parse(built.body)
  assert.match(pack.batch_id, /^P32-IF03-2569-2-[0-9A-F]{12}$/)
  assert.deepEqual({ ...pack, batch_id: '' }, {
    schema_version: '1.0', interface_id: 'IF03', source_system: 'P32', target_system: 'P1P2', batch_id: '',
    exported_at: '2026-12-25T03:00:00.000Z', period: { academic_year_id: 'AY2569', term_id: '2' }, attachments: [],
    records: [{ source_record_id: 'p-1', source_record_version: 1, data: {
      approved_project_id: 'PRJ-1', milestone_total: 4, milestone_done: 2, evidence: [
        { source_system: 'P32', evidence_id: 'e-1', evidence_version: 1, type: 'progress', milestone: 'report_1' },
        { source_system: 'P32', evidence_id: 't-1', evidence_version: 2, type: 'output', milestone: 'thesis' },
      ] } }],
  })
  assert.ok(!built.body.includes('กลุ่มสมมติ'))
})

test('a record keeps its version while its content is the same and gets the next one when it changes', () => {
  const [first] = build([project()]).records
  const latest = { version: 1, digest: first.digest }
  assert.deepEqual(build([project({ latest })]).records, [first])
  assert.equal(build([project({ latest, evidence: [] })]).records[0].version, 2)
  assert.equal(build([project({ latest, projectRef: 'PRJ-2' })]).records[0].version, 2)
})

test('projects without a P3.1 reference are left out', () => {
  assert.deepEqual(build([project({ projectRef: null }), project({ projectId: 'p-2' })]).records.map((record) => record.projectId), ['p-2'])
})

const expected = { checksum: 'a'.repeat(64), recordCount: 2 }
const receipt = (extra = {}) => ({ import_batch_id: 'IMP-1', status: 'preview', accepted_count: 2, rejected_count: 0, checksum: expected.checksum, ...extra })

test('FR-16.06 only a receipt that matches the pack counts', () => {
  assert.equal(verifyReceipt(receipt(), expected).state, 'waiting')
  assert.equal(verifyReceipt(receipt({ status: 'committed' }), expected).state, 'accepted')
  assert.equal(verifyReceipt(receipt({ status: 'rejected' }), expected).state, 'rejected')
  assert.equal(verifyReceipt(receipt(), { ...expected, importBatchId: 'IMP-1' }).state, 'waiting')
  for (const [value, code] of [
    [receipt({ checksum: 'b'.repeat(64) }), 'RECEIPT_MISMATCH'], [receipt({ checksum: undefined }), 'RECEIPT_WITHOUT_CHECKSUM'],
    [receipt({ status: 'done' }), 'RECEIPT_INVALID'], [receipt({ import_batch_id: '' }), 'RECEIPT_INVALID'], [receipt({ accepted_count: '2' }), 'RECEIPT_INVALID'],
    [receipt({ status: 'committed', accepted_count: 1 }), 'RECEIPT_INVALID'], [receipt({ status: 'committed', rejected_count: 1 }), 'RECEIPT_INVALID'],
    [null, 'RECEIPT_INVALID'], [[], 'RECEIPT_INVALID'],
  ]) assert.deepEqual(verifyReceipt(value, expected), { state: 'unknown', code })
  assert.equal(verifyReceipt(receipt(), { ...expected, importBatchId: 'IMP-2' }).code, 'RECEIPT_MISMATCH')
})

test('a preview with bad rows is a refusal, and partner text is trimmed before it is stored', () => {
  const errors = [{ row: 1, field: 'x'.repeat(200), message: 'บรรทัด\n\u0000สอง', secret: 'no' }, 'junk', {}, ...Array(50).fill({ row: 2, message: 'm' })]
  const result = verifyReceipt(receipt({ accepted_count: 1, rejected_count: 1, errors }), expected)
  assert.equal(result.state, 'rejected')
  assert.deepEqual(result.errors[0], { row: 1, field: 'x'.repeat(100), message: 'บรรทัด สอง' })
  assert.ok(result.errors.length <= 20)
})
