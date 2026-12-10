import test from 'node:test'
import assert from 'node:assert/strict'
import { readDemoAccounts } from '../src/server/demoAccounts.ts'
import { GET } from '../src/app/demo-accounts/route.ts'

const accounts = [
  { role: 'student', username: 'student_demo', password: 'student-FIXTURE-ONLY' },
  { role: 'advisor', username: 'advisor_report_demo', password: 'advisor-FIXTURE-ONLY' },
  { role: 'course_manager', username: 'course_manager_report_demo', password: 'manager-FIXTURE-ONLY' },
]
const env = { NODE_ENV: 'development', P32_ENABLE_DEMO_ACCOUNTS: 'true', P32_DEMO_ACCOUNTS_JSON: JSON.stringify(accounts) }

test('demo credentials require explicit development opt-in', () => {
  assert.deepEqual(readDemoAccounts(env), accounts)
  for (const NODE_ENV of ['production', 'test', undefined]) assert.deepEqual(readDemoAccounts({ ...env, NODE_ENV }), [])
  for (const flag of [undefined, 'false', 'TRUE', '1']) assert.deepEqual(readDemoAccounts({ ...env, P32_ENABLE_DEMO_ACCOUNTS: flag }), [])
})
test('rejects malformed, incomplete or non-demo account payloads', () => {
  for (const value of ['', '{', 'null', '{}', '[]', JSON.stringify(accounts.slice(0, 2)),
    JSON.stringify([{ ...accounts[0], username: 'admin_demo' }, ...accounts.slice(1)]),
    JSON.stringify([{ ...accounts[0], role: 'system_admin' }, ...accounts.slice(1)]),
    JSON.stringify([{ ...accounts[0], extra: 'secret' }, ...accounts.slice(1)]),
    JSON.stringify([{ ...accounts[0], password: '' }, ...accounts.slice(1)])]) {
    assert.deepEqual(readDemoAccounts({ ...env, P32_DEMO_ACCOUNTS_JSON: value }), [])
  }
})
test('demo endpoint returns 404 without opt-in and disables caching', () => {
  const response = GET()
  assert.equal(response.status, 404)
  assert.match(response.headers.get('Cache-Control'), /no-store/)
})
