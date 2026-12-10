// ผู้ชมอ่านผ่านฟังก์ชัน SQL ที่ตรวจสถานะ บทบาท การแชร์ล่าสุด และความเป็นสมาชิกของเจ้าของใหม่ทุกครั้ง
export function createPortfolioViewerRepository(database) {
  const firstRow = async (sql, values) => (await database.query(sql, values)).rows[0]

  async function status(actor) {
    return (await firstRow('SELECT p32.get_portfolio_viewer_status($1) AS status', [actor])).status
  }

  async function list(actor, after) {
    const { items } = await firstRow('SELECT p32.list_shared_portfolios($1, $2) AS items', [actor, after])
    return { items: items.slice(0, 20), nextCursor: items.length > 20 ? items[19].shareId : null }
  }

  async function get(actor, shareId) {
    return (await firstRow('SELECT p32.get_shared_portfolio($1, $2) AS portfolio', [actor, shareId])).portfolio
  }

  async function getFile(actor, shareId) {
    return (await firstRow('SELECT pdf FROM p32.get_shared_portfolio_attachment($1, $2)', [actor, shareId]))?.pdf ?? null
  }

  async function getOwnerAvatar(actor, shareId) {
    return (await firstRow('SELECT image FROM p32.get_shared_portfolio_owner_avatar($1, $2)', [actor, shareId]))?.image ?? null
  }

  return { status, list, get, getFile, getOwnerAvatar }
}
