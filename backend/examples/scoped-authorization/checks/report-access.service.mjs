import assert from 'node:assert/strict'
import test from 'node:test'
import { createAuthorizationService } from '../../../src/modules/authorization/authorization.service.js'
import { createReportAccessService } from '../report-access.service.js'

const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const projectId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const otherProjectId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'

function setup(roles, findAccessForProject = async () => null) {
  const roleCalls = []
  const scopeCalls = []
  const authorizationService = createAuthorizationService({
    authorizationRepository: {
      async findRoleCodesByUserId(id) {
        roleCalls.push(id)
        return roles
      },
    },
  })
  const service = createReportAccessService({
    authorizationService,
    projectAccessRepository: {
      async findAccessForProject(target) {
        scopeCalls.push(target)
        return findAccessForProject(target)
      },
    },
  })

  return { ...service, roleCalls, scopeCalls }
}

test('student can submit for their own project but cannot submit for another project', async () => {
  const { canAccessReport, roleCalls, scopeCalls } = setup(['student'], async (target) => ({
    ...target,
    isProjectMember: target.projectId === projectId,
  }))

  assert.equal(await canAccessReport({ userId: userId.toUpperCase(), projectId: projectId.toUpperCase(), action: 'submit_report' }), true)
  assert.equal(await canAccessReport({ userId, projectId: otherProjectId, action: 'submit_report' }), false)
  assert.deepEqual(roleCalls, [userId, userId])
  assert.deepEqual(scopeCalls, [{ userId, projectId }, { userId, projectId: otherProjectId }])
})

test('advisor may review only the project they advise', async () => {
  const { canAccessReport } = setup(['advisor'], async (target) => ({
    ...target,
    isProjectAdvisor: target.projectId === projectId,
    managesProjectCourse: true,
  }))

  assert.equal(await canAccessReport({ userId, projectId, action: 'review_as_advisor' }), true)
  assert.equal(await canAccessReport({ userId, projectId: otherProjectId, action: 'review_as_advisor' }), false)
})

test('an account holding both roles must match the scope for the specific action', async () => {
  const { canAccessReport } = setup(['advisor', 'course_manager'], async (target) => ({
    ...target,
    isProjectAdvisor: target.projectId === projectId,
    managesProjectCourse: target.projectId === otherProjectId,
  }))

  assert.equal(await canAccessReport({ userId, projectId, action: 'review_as_advisor' }), true)
  assert.equal(await canAccessReport({ userId, projectId, action: 'review_as_course_manager' }), false)
  assert.equal(await canAccessReport({ userId, projectId: otherProjectId, action: 'review_as_advisor' }), false)
  assert.equal(await canAccessReport({ userId, projectId: otherProjectId, action: 'review_as_course_manager' }), true)
})

test('role mismatch denies access before fetching scope, including system admin', async () => {
  const { canAccessReport, scopeCalls } = setup(['system_admin'])
  for (const action of ['submit_report', 'review_as_advisor', 'review_as_course_manager']) {
    assert.equal(await canAccessReport({ userId, projectId, action }), false)
  }
  assert.deepEqual(scopeCalls, [])
})

test('scope flags supplied to the service do not replace repository data', async () => {
  const { canAccessReport } = setup(['student'], async (target) => ({ ...target, isProjectMember: false }))
  assert.equal(await canAccessReport({ userId, projectId, action: 'submit_report', isProjectMember: true }), false)
})

test('missing project denies access and mismatched or malformed scope data throws', async () => {
  const input = { userId, projectId, action: 'submit_report' }
  assert.equal(await setup(['student']).canAccessReport(input), false)

  for (const changes of [{ userId: otherProjectId }, { projectId: otherProjectId }, { isProjectMember: 'true' }]) {
    const { canAccessReport } = setup(['student'], async (target) => ({ ...target, isProjectMember: true, ...changes }))
    await assert.rejects(canAccessReport(input), /Invalid project access result/)
  }
})

test('invalid action and identifiers stop before loading relationships', async () => {
  const { canAccessReport, roleCalls, scopeCalls } = setup(['student'])
  const input = { userId, projectId, action: 'submit_report' }
  for (const changes of [{ action: 'constructor' }, { projectId: 'missing' }, { userId: 'missing' }]) {
    await assert.rejects(canAccessReport({ ...input, ...changes }), TypeError)
  }
  assert.deepEqual(roleCalls, [])
  assert.deepEqual(scopeCalls, [])
})

test('database errors propagate instead of granting access', async () => {
  const { canAccessReport } = setup(['student'], async () => { throw new Error('Database unavailable') })
  await assert.rejects(canAccessReport({ userId, projectId, action: 'submit_report' }), /Database unavailable/)
})
