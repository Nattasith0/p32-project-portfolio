// สิทธิ์อ่านและรูปแบบรายการตัดสินใน p32.list_system_logs (migration 1794448800000)
export function createSystemLogRepository(database) {
  async function recordLogin({ username, outcome, requestId }) {
    await database.query('SELECT p32.record_login_event($1::text, $2::text, $3::uuid)', [username, outcome, requestId])
  }

  async function recordError({ requestId, method, path, status, errorCode, source, userId }) {
    await database.query(
      'SELECT p32.record_system_error($1::uuid, $2::text, $3::text, $4::integer, $5::text, $6::text, $7::uuid)',
      [requestId, method, path, status, errorCode, source, userId],
    )
  }

  // คืน null เมื่อฐานข้อมูลไม่ยอมรับว่าผู้เรียกเป็นผู้ดูแลระบบ
  async function list(actor, { kind, from, to, account, requestId, before }) {
    const { rows: [{ result }] } = await database.query(
      'SELECT p32.list_system_logs($1::uuid, $2::text, $3::date, $4::date, $5::text, $6::uuid, $7::text) AS result',
      [actor, kind, from, to, account, requestId, before],
    )
    return result
  }

  return { recordLogin, recordError, list }
}
