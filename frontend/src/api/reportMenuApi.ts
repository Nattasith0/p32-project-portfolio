const ROLE_CODES = ['student', 'advisor', 'course_manager', 'examiner', 'portfolio_viewer', 'system_admin'] as const
const MENU_ITEMS = ['student-report', 'advisor-review', 'course-manager-review', 'advisor-overview', 'manager-overview', 'course-announcements', 'student-continuation', 'advisor-continuation', 'manager-continuation', 'student-exam-request', 'advisor-exam-requests', 'manager-exam-requests', 'assigned-exams', 'advisor-exam-corrections', 'advisor-thesis-review', 'manager-thesis-binding', 'document-history', 'special-cases', 'student-portfolio', 'portfolio-viewer', 'account-profile', 'manager-imports', 'manager-exports', 'admin-reference-imports', 'mock-import-preview'] as const

export type ReportMenuItem = typeof MENU_ITEMS[number]

export type WorkspaceRole = typeof ROLE_CODES[number]
export type WorkspaceAccess = { roles: WorkspaceRole[]; items: ReportMenuItem[] }

function readKnownValues<T extends string>(value: unknown, known: readonly T[]): T[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new TypeError('Invalid workspace access list')
  }
  const assigned = new Set(value as string[])
  return known.filter((item) => assigned.has(item))
}

export class WorkspaceAccessError extends Error {
  constructor(readonly status: number) { super('Could not load workspace access') }
}

export async function getWorkspaceAccess(signal?: AbortSignal): Promise<WorkspaceAccess> {
  const response = await fetch('/api/v1/report-menu', {
    credentials: 'same-origin',
    cache: 'no-store',
    redirect: 'error',
    headers: { Accept: 'application/json' },
    signal,
  })
  if (response.status !== 200) throw new WorkspaceAccessError(response.status)

  const data: unknown = await response.json()
  if (typeof data !== 'object' || data === null || !('roles' in data) || !('items' in data)) {
    throw new TypeError('Invalid workspace access response')
  }
  return {
    roles: readKnownValues(data.roles, ROLE_CODES),
    items: readKnownValues(data.items, MENU_ITEMS),
  }
}
