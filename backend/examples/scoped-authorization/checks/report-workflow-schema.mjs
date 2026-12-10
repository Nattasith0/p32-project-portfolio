import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { after, before, test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { createAuthorizationRepository } from '../../../src/modules/authorization/authorization.repository.js'
import { createAuthorizationService } from '../../../src/modules/authorization/authorization.service.js'
import { createProjectAccessRepository } from '../project-access.repository.js'
import { createReportAccessService } from '../report-access.service.js'

const id = (suffix) => `00000000-0000-4000-8000-${String(suffix).padStart(12, '0')}`
const [student, advisor, manager, otherStudent] = [1, 2, 3, 4].map(id)
const [groupA, groupB, nextTerm] = [21, 22, 23].map(id)
const database = new PGlite()
const { canAccessReport } = createReportAccessService({
  authorizationService: createAuthorizationService({
    authorizationRepository: createAuthorizationRepository(database),
  }),
  projectAccessRepository: createProjectAccessRepository(database),
})

before(async () => {
  for (const file of ['course-scope.sql', 'report-workflow.sql', 'report-workflow-data.sql']) {
    const sql = await readFile(new URL(`../fixtures/${file}`, import.meta.url), 'utf8')
    await database.exec(sql)
  }

  for (const [project, author] of [[groupA, student], [groupB, otherStudent], [nextTerm, student]]) {
    await database.query('INSERT INTO p32.report_rounds VALUES ($1, 1)', [project])
    for (const version of [1, 2, 3]) {
      await database.query(
        `INSERT INTO p32.report_versions
           (project_id, round_number, version_number, submitted_by, document_key)
         VALUES ($1, 1, $2, $3, $4)`,
        [project, version, author, `mock/${project}/${version}`],
      )
    }
  }
})

after(() => database.close())

function recordAdvisorDecision(project, version, decision, evidence) {
  return database.query(
    `INSERT INTO p32.report_reviews
       (project_id, round_number, version_number, review_stage, reviewed_by, decision, signature_evidence_ref)
     VALUES ($1, 1, $2, 'advisor', $3, $4, $5)`,
    [project, version, advisor, decision, evidence],
  )
}

test('fixture scopes student, advisor and manager to their assigned groups and terms', async () => {
  const access = (userId, projectId, action) => canAccessReport({ userId, projectId, action })
  assert.equal(await access(student, groupA, 'submit_report'), true)
  assert.equal(await access(student, groupB, 'submit_report'), false)
  assert.equal(await access(advisor, groupA, 'review_as_advisor'), true)
  assert.equal(await access(manager, groupA, 'review_as_course_manager'), true)
  assert.equal(await access(manager, groupB, 'review_as_course_manager'), true)
  assert.equal(await access(manager, nextTerm, 'review_as_course_manager'), false)
})

test('the data model rejects unsigned approvals, evidence on returns and reviews for missing versions', async () => {
  for (const evidence of [null, '   ']) {
    await assert.rejects(recordAdvisorDecision(groupA, 1, 'approved', evidence), { code: '23514' })
  }
  await assert.rejects(recordAdvisorDecision(groupA, 1, 'changes_requested', 'mock-evidence'), { code: '23514' })
  await assert.rejects(recordAdvisorDecision(groupA, 99, 'approved', 'mock-evidence'), { code: '23503' })
})

test('the proposed manager filter only returns signed versions in the assigned course offering', async () => {
  await recordAdvisorDecision(groupA, 1, 'approved', 'mock-evidence-a1')
  await recordAdvisorDecision(groupA, 3, 'changes_requested', null)
  await recordAdvisorDecision(groupB, 1, 'approved', 'mock-evidence-b1')
  await recordAdvisorDecision(nextTerm, 1, 'approved', 'mock-evidence-next-term')
  await assert.rejects(recordAdvisorDecision(groupA, 1, 'approved', 'mock-evidence-repeat'), { code: '23505' })

  const { rows } = await database.query(
    `SELECT v.project_id, v.version_number
     FROM p32.report_versions AS v
     JOIN p32.projects AS p ON p.project_id = v.project_id
     JOIN p32.course_manager_assignments AS m
       ON m.course_offering_id = p.course_offering_id AND m.user_id = $1
     JOIN p32.report_reviews AS r
       ON r.project_id = v.project_id
       AND r.round_number = v.round_number
       AND r.version_number = v.version_number
     WHERE r.review_stage = 'advisor'
       AND r.decision = 'approved'
       AND r.signature_evidence_ref IS NOT NULL
     ORDER BY v.project_id, v.version_number`,
    [manager],
  )

  assert.deepEqual(rows, [
    { project_id: groupA, version_number: 1 },
    { project_id: groupB, version_number: 1 },
  ])
})
