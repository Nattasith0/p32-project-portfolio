export function createDataExportRepository(database) {
  const call = async (text, values) => (await database.query(text, values)).rows[0].result
  return {
    overview: (actor) => call('SELECT p32.get_export_overview($1) AS result', [actor]),
    source: (actor, offering) => call('SELECT p32.if03_source($1, $2) AS result', [actor, offering]),
    // คำสั่งเดียวคือ transaction เดียว ล้มเหลวกลางทางจึงไม่เหลือแพ็กบางส่วน
    save: (actor, offering, fingerprint, { batchId, body, checksum, records }) => call(
      'SELECT p32.save_export($1, $2, $3, $4, $5, $6, $7::jsonb) AS result',
      [actor, offering, fingerprint, batchId, body, checksum, JSON.stringify(records)]),
    read: (actor, exportId) => call('SELECT p32.read_export($1, $2) AS result', [actor, exportId]),
    start: (actor, exportId, channel) => call('SELECT p32.start_export_attempt($1, $2, $3) AS result', [actor, exportId, channel]),
    record: (attemptId, { state, code = null, importBatchId = null, errors = [] }) => call(
      'SELECT p32.record_export_attempt($1, $2, $3, $4, $5::jsonb) AS result', [attemptId, state, code, importBatchId, JSON.stringify(errors)]),
  }
}
