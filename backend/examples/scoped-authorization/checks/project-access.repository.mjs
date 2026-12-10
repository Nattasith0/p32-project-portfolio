import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { after, before, test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { createAuthorizationRepository } from '../../../src/modules/authorization/authorization.repository.js'
import { createAuthorizationService } from '../../../src/modules/authorization/authorization.service.js'
import { createProjectAccessRepository } from '../project-access.repository.js'
import { createReportAccessService } from '../report-access.service.js'

const id = (suffix) => `00000000-0000-4000-8000-${String(suffix).padStart(12, '0')}`
const manager = id(1)
const inactiveManager = id(2)
const student = id(3)
const offering = id(11)
const nextTermOffering = id(12)
const otherCourseOffering = id(13)
const groupA = id(21)
const groupB = id(22)
const nextTermProject = id(23)
const otherCourseProject = id(24)
const database = new PGlite()
const { canAccessReport } = createReportAccessService({
  authorizationService: createAuthorizationService({
    authorizationRepository: createAuthorizationRepository(database),
  }),
  projectAccessRepository: createProjectAccessRepository(database),
})

before(async () => {
  const schema = await readFile(new URL('../fixtures/course-scope.sql', import.meta.url), 'utf8')
  await database.exec(schema)
  for (const [userId, active] of [[manager, true], [inactiveManager, false], [student, true]]) {
    await database.query('INSERT INTO p32.users VALUES ($1, $2, now())', [userId, active])
  }
  for (const [userId, role] of [
    [manager, 'course_manager'], [manager, 'advisor'], [inactiveManager, 'course_manager'], [student, 'student'],
  ]) {
    await database.query('INSERT INTO p32.user_roles VALUES ($1, $2)', [userId, role])
  }
  for (const row of [
    [offering, 'PROJECT', 2569, '1'],
    [nextTermOffering, 'PROJECT', 2569, '2'],
    [otherCourseOffering, 'OTHER', 2569, '1'],
  ]) {
    await database.query('INSERT INTO p32.course_offerings VALUES ($1, $2, $3, $4)', row)
  }
  for (const row of [
    [groupA, offering, 'A'], [groupB, offering, 'B'],
    [nextTermProject, nextTermOffering, 'A'], [otherCourseProject, otherCourseOffering, 'A'],
  ]) {
    await database.query('INSERT INTO p32.projects VALUES ($1, $2, $3)', row)
  }
  for (const userId of [manager, inactiveManager, student]) {
    await database.query('INSERT INTO p32.course_manager_assignments VALUES ($1, $2)', [offering, userId])
  }
  await database.query(
    "INSERT INTO p32.project_participants VALUES ($1, $2, 'advisor'), ($1, $3, 'student')",
    [groupA, manager, student],
  )
})

after(() => database.close())

const canReviewCourse = (userId, projectId) => canAccessReport({
  userId, projectId, action: 'review_as_course_manager',
})

test('manager can check both groups in the assigned course offering', async () => {
  assert.equal(await canReviewCourse(manager, groupA), true)
  assert.equal(await canReviewCourse(manager, groupB), true)
})

test('manager cannot access a different term, a different course or an unknown project', async () => {
  for (const projectId of [nextTermProject, otherCourseProject, id(99)]) {
    assert.equal(await canReviewCourse(manager, projectId), false)
  }
})

test('advisor and student scope remains tied to the assigned project', async () => {
  for (const [userId, action] of [[manager, 'review_as_advisor'], [student, 'submit_report']]) {
    assert.equal(await canAccessReport({ userId, projectId: groupA, action }), true)
    assert.equal(await canAccessReport({ userId, projectId: groupB, action }), false)
  }
})

test('a course assignment alone cannot grant rights to an inactive account or to a student', async () => {
  assert.equal(await canReviewCourse(inactiveManager, groupA), false)
  assert.equal(await canReviewCourse(student, groupA), false)
})

test('revoking a course assignment removes scope on the next check', async () => {
  await database.transaction(async (transaction) => {
    await transaction.query(
      'DELETE FROM p32.course_manager_assignments WHERE course_offering_id = $1 AND user_id = $2',
      [offering, manager],
    )
    const service = createReportAccessService({
      authorizationService: createAuthorizationService({
        authorizationRepository: createAuthorizationRepository(transaction),
      }),
      projectAccessRepository: createProjectAccessRepository(transaction),
    })
    assert.equal(await service.canAccessReport({ userId: manager, projectId: groupA, action: 'review_as_course_manager' }), false)
    await transaction.rollback()
  })
  assert.equal(await canReviewCourse(manager, groupA), true)
})
