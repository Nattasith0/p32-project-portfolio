// บันทึกตรวจสอบระบบของผู้ดูแลระบบ อ่านอย่างเดียวจาก /admin/logs
export const logKinds = { errors: 'ข้อผิดพลาดของระบบ', logins: 'การเข้าสู่ระบบ', roles: 'การเปลี่ยนบทบาท' } as const
export type LogKind = keyof typeof logKinds
export type LogFilters = { kind: LogKind; from: string; to: string; account: string; requestId: string }

type LogBase = { at: string; key: string; requestId: string; username: string | null; displayName: string | null }
export type ErrorLog = LogBase & { method: string; path: string; status: number; errorCode: string | null; source: string | null }
export type LoginLog = LogBase & { outcome: 'success' | 'invalid_credentials' }
export type RoleLog = LogBase & {
  action: 'assign' | 'revoke'; roleCode: string; reason: string; actorUsername: string; actorDisplayName: string
}
export type LogRow = ErrorLog | LoginLog | RoleLog
export type LogPage = { items: LogRow[]; nextCursor: string | null }

export class SystemLogError extends Error {
  constructor(readonly status: number) { super('System log request failed') }
}

const text = (value: unknown) => typeof value === 'string'
const optionalText = (value: unknown) => value === null || typeof value === 'string'

function readRow(kind: LogKind, value: unknown): LogRow {
  const row = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  const valid = text(row.at) && text(row.key) && text(row.requestId) && optionalText(row.username) && optionalText(row.displayName) && (
    kind === 'errors'
      ? text(row.method) && text(row.path) && typeof row.status === 'number' && optionalText(row.errorCode) && optionalText(row.source)
      : kind === 'logins'
        ? row.outcome === 'success' || row.outcome === 'invalid_credentials'
        : (row.action === 'assign' || row.action === 'revoke') && text(row.roleCode) && text(row.reason) &&
          text(row.actorUsername) && text(row.actorDisplayName))
  if (!valid) throw new TypeError('Invalid system log row')
  return row as unknown as LogRow
}

export async function loadSystemLogs(filters: LogFilters, cursor: string | null, signal: AbortSignal): Promise<LogPage> {
  const query = new URLSearchParams({ kind: filters.kind })
  for (const key of ['from', 'to', 'account', 'requestId'] as const) {
    const value = filters[key].trim()
    if (value) query.set(key, value)
  }
  if (cursor) query.set('cursor', cursor)
  const response = await fetch(`/api/v1/admin/logs?${query}`, {
    credentials: 'same-origin', cache: 'no-store', redirect: 'error', headers: { Accept: 'application/json' }, signal,
  })
  if (response.status !== 200) throw new SystemLogError(response.status)
  const data = await response.json() as { items?: unknown; nextCursor?: unknown }
  signal.throwIfAborted()
  if (!Array.isArray(data.items) || !optionalText(data.nextCursor)) throw new TypeError('Invalid system log response')
  return { items: data.items.map((row) => readRow(filters.kind, row)), nextCursor: data.nextCursor as string | null }
}
