// ทุกเมธอดรับ actor จาก session ที่ตรวจแล้วเท่านั้น ฟังก์ชัน SQL ไม่มีทางอ่านหรือแก้บัญชีอื่น
export function createProfileRepository(database) {
  const firstRow = async (sql, values) => (await database.query(sql, values)).rows[0]

  async function get(actor) {
    return (await firstRow('SELECT p32.get_my_profile($1) AS profile', [actor])).profile
  }

  async function getAvatarVersion(actor) {
    return (await firstRow('SELECT p32.get_my_avatar_version($1) AS version', [actor])).version
  }

  async function getAvatar(actor) {
    return (await firstRow('SELECT image FROM p32.get_my_avatar($1)', [actor]))?.image ?? null
  }

  async function updateDisplayName(actor, revision, displayName) {
    return (await firstRow('SELECT p32.update_my_display_name($1, $2, $3) AS result', [actor, revision, displayName])).result
  }

  async function setAvatar(actor, revision, image) {
    return (await firstRow('SELECT p32.set_my_avatar($1, $2, $3) AS result', [actor, revision, image])).result
  }

  return { get, getAvatarVersion, getAvatar, updateDisplayName, setAvatar }
}
