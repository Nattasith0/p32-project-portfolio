// ทุกเมธอดรับ actor จาก session ที่ตรวจแล้วเท่านั้น ฟังก์ชัน SQL ไม่มีทางอ่านหรือแก้รูปของบัญชีอื่น
export function createSignatureRepository(database) {
  return {
    async getUploadedAt(actor) {
      return (await database.query('SELECT uploaded_at FROM p32.get_my_signature($1)', [actor])).rows[0]?.uploaded_at ?? null
    },
    async getImage(actor) {
      return (await database.query('SELECT image FROM p32.get_my_signature($1)', [actor])).rows[0]?.image ?? null
    },
    // image เป็น null คือลบรูป
    async setImage(actor, image) {
      return (await database.query('SELECT p32.set_my_signature($1, $2) AS result', [actor, image])).rows[0].result
    },
  }
}
