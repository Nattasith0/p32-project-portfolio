// ทุกเมธอดรับ actor จาก session ที่ตรวจแล้วเท่านั้น ฟังก์ชัน SQL ไม่มีทางอ่านหรือเขียนของบัญชีอื่น
export function createPrivacyRepository(database) {
  const value = async (sql, values) => (await database.query(sql, values)).rows[0].value

  return {
    getNotice: () => value('SELECT p32.current_privacy_notice() AS value'),
    getMine: (actor) => value('SELECT p32.get_my_privacy($1) AS value', [actor]),
    acknowledge: (actor, version, requestId) =>
      value('SELECT p32.acknowledge_privacy_notice($1, $2, $3) AS value', [actor, version, requestId]),
    setConsent: (actor, purpose, granted, version, requestId) =>
      value('SELECT p32.set_my_consent($1, $2, $3, $4, $5) AS value', [actor, purpose, granted, version, requestId]),
  }
}
