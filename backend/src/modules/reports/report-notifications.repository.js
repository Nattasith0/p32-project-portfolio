const PAGE_SIZE = 20

export function createReportNotificationsRepository(database) {
  async function listUnread(actorId) {
    const { rows } = await database.query(
      'SELECT * FROM p32.list_unread_report_notifications($1::uuid)', [actorId],
    )
    return {
      notifications: rows.slice(0, PAGE_SIZE).map((row) => ({
        projectId: row.project_id,
        groupLabel: row.group_label,
        roundNumber: row.round_number,
        versionNumber: row.version_number,
        kind: row.event_kind,
        occurredAt: row.occurred_at,
      })),
      hasMore: rows.length > PAGE_SIZE,
    }
  }

  async function markRead(actorId, projectId, round, version, kind) {
    const { rows: [{ marked }] } = await database.query(
      'SELECT p32.mark_report_notification_read($1::uuid, $2::uuid, $3::smallint, $4::integer, $5::text) AS marked',
      [actorId, projectId, round, version, kind],
    )
    return marked
  }

  return { listUnread, markRead }
}
