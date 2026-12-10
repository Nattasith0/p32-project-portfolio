import assert from 'node:assert/strict'
import test from 'node:test'
import { isSessionExpiredMessage } from '../src/api/sessionExpiry.ts'
import { ExamResultError, examResultErrorMessage } from '../src/api/examResultApi.ts'
import { ExamScheduleError, scheduleErrorMessage } from '../src/api/examScheduleApi.ts'
import { PortfolioError, portfolioErrorMessage } from '../src/api/portfolioApi.ts'
import { SpecialCaseError, specialCaseErrorMessage } from '../src/api/specialCaseApi.ts'

test('every shared 401 message is recognised, so pages can add the login link', () => {
  for (const [Failure, message] of [[ExamResultError, examResultErrorMessage], [ExamScheduleError, scheduleErrorMessage], [PortfolioError, portfolioErrorMessage], [SpecialCaseError, specialCaseErrorMessage]]) {
    assert.equal(isSessionExpiredMessage(message(new Failure(401))), true, Failure.name)
    assert.equal(isSessionExpiredMessage(message(new Failure(403))), false, Failure.name)
    assert.equal(isSessionExpiredMessage(message(new Failure(503))), false, Failure.name)
  }
  assert.equal(isSessionExpiredMessage(''), false)
})
