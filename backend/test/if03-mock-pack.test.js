import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import { createMockIf03Pack } from '../src/modules/exports/if03-mock-pack.js'

const fixture = JSON.parse(await readFile(new URL('../examples/if03-export/evidence-fixture.json', import.meta.url), 'utf8'))
const pack = createMockIf03Pack(fixture)

test('counts the same output once across project members and includes one row per project', () => {
  assert.deepEqual(pack.summary, {
    projectCount: 2, evidenceCount: 3, evidenceByType: { proposal: 1, progress: 1, output: 1, feedback: 0 },
  })
  assert.deepEqual(pack.projects.map(({ projectId }) => projectId), ['DEMO-PROJECT-01', 'DEMO-PROJECT-02'])
  const output = pack.projects[0].evidence.find(({ type }) => type === 'output')
  assert.deepEqual(output, {
    sourceSystem: 'P32', evidenceRef: 'DEMO-OUTPUT-01', type: 'output',
    version: 1, milestoneRef: 'DEMO-FINAL', outcomeRefs: ['DEMO-PLO-02'],
  })
})

test('projects only approved evidence metadata independently of Portfolio preferences', () => {
  const input = {
    ...fixture,
    evidenceRows: fixture.evidenceRows.map((row) => ({
      ...row, shareWork: false, shareFile: false, memberEmail: 'student@example.test',
      fileUrl: '/private/feedback.pdf', score: 70, comments: 'Private text',
    })),
  }
  assert.deepEqual(createMockIf03Pack(input), pack)
  assert.ok(!JSON.stringify(pack).includes('DEMO-FEEDBACK-02'))
  assert.ok(!JSON.stringify(pack).includes('DEMO-MEMBER-01'))
  const empty = createMockIf03Pack({ ...fixture, evidenceRows: [] })
  assert.equal(empty.summary.projectCount, 0)
  assert.equal(empty.summary.evidenceCount, 0)
})

test('preserves batch identity and digest for repeats and detects a changed payload under the same version', () => {
  const reordered = {
    ...fixture,
    evidenceRows: fixture.evidenceRows.toReversed().map((row) => ({
      ...row, outcomeRefs: row.outcomeRefs ? [...row.outcomeRefs, ...row.outcomeRefs] : undefined,
    })),
  }
  assert.deepEqual(createMockIf03Pack(reordered), pack)
  const changed = createMockIf03Pack({ ...fixture, evidenceRows: fixture.evidenceRows.slice(0, 3) })
  assert.equal(changed.batchId, pack.batchId)
  assert.notEqual(changed.contentDigest, pack.contentDigest)
  assert.notEqual(createMockIf03Pack({ ...fixture, version: 2 }).batchId, pack.batchId)
  assert.notEqual(createMockIf03Pack({ ...fixture, termId: '2', evidenceRows: [] }).batchId, pack.batchId)
})

test('rejects conflicting evidence, cross-term inputs and missing explicit approval', () => {
  const add = (row) => createMockIf03Pack({ ...fixture, evidenceRows: [...fixture.evidenceRows, row] })
  const row = fixture.evidenceRows[1]
  assert.throws(() => add({ ...row, projectId: 'DEMO-DIFFERENT-PROJECT' }), /Conflicting IF03 evidence/)
  assert.throws(() => add({ ...row, termId: '2' }), /scope mismatch/)
  assert.throws(() => add({ ...row, courseOfferingId: 'DEMO-OFFERING-B' }), /scope mismatch/)
  assert.throws(() => add({ ...row, approvedForIf03: undefined }), /approval flag/)
  assert.throws(() => add({ ...row, type: 'unknown' }), /evidence type/)
  assert.throws(() => add({ ...row, evidenceRef: '/private/file.pdf' }), /evidence reference/)
  assert.throws(() => add({ ...row, version: '1' }), /evidence version/)
})

test('the local fixture command emits the same JSON pack as the builder', async () => {
  const script = fileURLToPath(new URL('../examples/if03-export/preview.js', import.meta.url))
  const { stdout } = await promisify(execFile)(process.execPath, [script])
  assert.deepEqual(JSON.parse(stdout), pack)
})
