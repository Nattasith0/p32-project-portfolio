export function createPortfolioRepository(database) {
  async function get(actor, projectId) {
    const { rows: [{ result, sharing }] } = await database.query(
      `SELECT p32.get_portfolio_editor_draft($1, $2) AS result,
        p32.get_portfolio_sharing($1, $2) AS sharing`,
      [actor, projectId],
    )
    if (result?.draft) result.draft = { ...result.draft, ...sharing }
    return result
  }

  async function save(actor, projectId, { revision, title, summary, contribution, skills, collaborators }) {
    const { rows: [{ result }] } = await database.query(
      'SELECT p32.save_portfolio_draft($1, $2, $3, $4, $5, $6, $7, $8) AS result',
      [actor, projectId, revision, title, summary, contribution, skills, collaborators],
    )
    return result
  }

  async function list(actor, after, selectedOnly) {
    const { rows: [{ projects }] } = await database.query(
      'SELECT p32.list_portfolio_projects($1, $2, $3) AS projects', [actor, after, selectedOnly],
    )
    const page = projects.slice(0, 20)
    // เพิ่มสถานะเปิดชมต่อผลงานให้เจ้าของเห็นในรายการ ฟิลด์เดิมไม่เปลี่ยน
    const { rows: [{ states }] } = await database.query(
      'SELECT p32.list_portfolio_sharing_states($1, $2) AS states', [actor, page.map((project) => project.projectId)],
    )
    for (const project of page) if (project.draft) Object.assign(project.draft, states[project.projectId])
    return { projects: page, nextCursor: projects.length > 20 ? projects[19].projectId : null }
  }

  async function select(actor, projectId, revision, showInPreview) {
    const { rows: [{ result }] } = await database.query(
      'SELECT p32.select_portfolio_project($1, $2, $3, $4) AS result', [actor, projectId, revision, showInPreview],
    )
    return result
  }

  async function getAttachment(actor, projectId) {
    const { rows } = await database.query(
      'SELECT pdf FROM p32.get_portfolio_attachment($1, $2, TRUE)', [actor, projectId],
    )
    return rows[0]?.pdf ?? null
  }

  async function setAttachment(actor, projectId, revision, pdf, rightsConfirmed) {
    const { rows: [{ result }] } = await database.query(
      'SELECT p32.set_portfolio_attachment($1, $2, $3, $4, $5) AS result',
      [actor, projectId, revision, pdf, rightsConfirmed],
    )
    return result
  }

  async function setSharing(actor, projectId, revision, shareWork, shareFile) {
    const { rows: [{ result }] } = await database.query(
      'SELECT p32.set_portfolio_sharing($1, $2, $3, $4, $5) AS result',
      [actor, projectId, revision, shareWork, shareFile],
    )
    return result
  }

  return { get, save, list, select, getAttachment, setAttachment, setSharing }
}
