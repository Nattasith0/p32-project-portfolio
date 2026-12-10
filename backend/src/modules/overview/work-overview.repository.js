// สิทธิ์และสถานะทุกช่องตัดสินใน p32.list_work_overview (migration 1794445200000)
const PROJECT_PAGE_SIZE = 20

export function createWorkOverviewRepository(database) {
  async function listProjects(actor, role, after) {
    const { rows: [{ items }] } = await database.query(
      'SELECT p32.list_work_overview($1::uuid, $2::text, $3::uuid) AS items', [actor, role, after],
    )
    const projects = items.slice(0, PROJECT_PAGE_SIZE)
    return { projects, nextCursor: items.length > PROJECT_PAGE_SIZE ? projects.at(-1).projectId : null }
  }

  return { listProjects }
}
