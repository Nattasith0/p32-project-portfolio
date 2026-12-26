export function createNotificationRepository(database) {
  const read = async (sql, values) => (await database.query(sql, values)).rows[0].value

  return {
    getMine: (actor) => read('SELECT p32.get_my_notification_settings($1::uuid) AS value', [actor]),
    setEmail: (actor, enabled) => read('SELECT p32.set_my_email_notifications($1::uuid, $2::boolean) AS value', [actor, enabled]),
    setLine: (actor, enabled) => read('SELECT p32.set_my_line_notifications($1::uuid, $2::boolean) AS value', [actor, enabled]),
    unlinkLine: (actor) => read('SELECT p32.unlink_my_line($1::uuid) AS value', [actor]),

    // คืนเวลาหมดอายุ หรือ null เมื่อบัญชีใช้งานไม่ได้
    saveLineCode: (actor, codeHash) => read('SELECT p32.save_line_link_code($1::uuid, $2::bytea) AS value', [actor, codeHash]),
    // คืน 'linked', 'in_use' หรือ 'invalid'
    confirmLineCode: (codeHash, lineUserId) => read('SELECT p32.confirm_line_link($1::bytea, $2::text) AS value', [codeHash, lineUserId]),
    async forgetLineUser(lineUserId, at) {
      await database.query('SELECT p32.forget_line_user($1::text, $2::timestamptz)', [lineUserId, at])
    },

    async claim(channel, limit) {
      const { rows } = await database.query('SELECT * FROM p32.claim_deliveries($1::text, $2::integer)', [channel, limit])
      return rows.map((row) => ({
        deliveryId: row.delivery_id, attempt: row.attempt_number, to: row.address, role: row.recipient_role, topic: row.topic, retryKey: row.retry_key,
      }))
    },
    // permanent: ลองใหม่ก็ไม่สำเร็จ จึงหยุดทันที
    async record(deliveryId, attempt, errorCode, permanent = false) {
      await database.query('SELECT p32.record_delivery_attempt($1::bigint, $2::smallint, $3::text, $4::boolean)', [deliveryId, attempt, errorCode, permanent])
    },
  }
}
