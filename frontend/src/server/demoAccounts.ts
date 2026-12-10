export type DemoAccount = { role: 'student' | 'advisor' | 'course_manager'; username: string; password: string }
const expected = [
  ['student', 'student_demo'],
  ['advisor', 'advisor_report_demo'],
  ['course_manager', 'course_manager_report_demo'],
] as const

export function readDemoAccounts(env: Record<string, string | undefined>): DemoAccount[] {
  if (env.NODE_ENV !== 'development' || env.P32_ENABLE_DEMO_ACCOUNTS !== 'true') return []
  try {
    const accounts: unknown = JSON.parse(env.P32_DEMO_ACCOUNTS_JSON ?? '')
    if (!Array.isArray(accounts) || accounts.length !== expected.length) return []
    return expected.map(([role, username], index) => {
      const item = accounts[index]
      if (!item || typeof item !== 'object' || item.role !== role || item.username !== username ||
        typeof item.password !== 'string' || item.password.length < 15 || item.password.length > 1024 ||
        Object.keys(item).some(key => !['role', 'username', 'password'].includes(key))) {
        throw new Error('Invalid demo accounts')
      }
      return { role, username, password: item.password }
    })
  } catch { return [] }
}
