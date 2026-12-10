export function createReportWindowRepository(database) {
  if (typeof database?.query !== 'function') {
    throw new TypeError('A database query executor is required')
  }

  async function list(actorId, offeringId) {
    const { rows: [row] } = await database.query(
      'SELECT p32.list_report_windows($1::uuid, $2::uuid) AS page', [actorId, offeringId],
    )
    return row?.page ?? null
  }

  async function write({ actorId, offeringId, roundNumber, revision, opensAt, closesAt }) {
    const { rows: [result] } = await database.query(
      'SELECT * FROM p32.write_report_window($1::uuid, $2::uuid, $3::smallint, $4::integer, $5::timestamptz, $6::timestamptz)',
      [actorId, offeringId, roundNumber, revision, opensAt, closesAt],
    )
    return result
  }

  return { list, write }
}
