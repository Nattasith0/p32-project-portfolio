import { attachReportReceipts } from '../reports/report-receipts.js'

// อ่านรายการเอกสารรวมจากฟังก์ชันใน migration 1794412800000 สิทธิ์ทุกประเภทตัดสินในฐานข้อมูล
const PROJECT_PAGE_SIZE = 20

export function createDocumentHubRepository(database) {
  async function listProjects(actor, role, after) {
    const { rows: [{ items }] } = await database.query(
      'SELECT p32.list_document_projects($1::uuid, $2::text, $3::uuid) AS items', [actor, role, after],
    )
    const projects = items.slice(0, PROJECT_PAGE_SIZE)
    return { projects, nextCursor: items.length > PROJECT_PAGE_SIZE ? projects.at(-1).projectId : null }
  }

  // cursor คือ { key, seen } ของหน้าก่อน คืน null เมื่อเปิดโครงงานไม่ได้ และ { changed: true } เมื่อรายการก่อน cursor เปลี่ยน
  async function listDocuments(actor, role, project, type, cursor) {
    const { rows: [{ page }] } = await database.query(
      'SELECT p32.list_project_documents($1::uuid, $2::text, $3::uuid, $4::text, $5::text, $6::text) AS page',
      [actor, role, project, type, cursor?.key ?? null, cursor?.seen ?? null],
    )
    if (page === null || page.changed) return page
    const documents = await attachReportReceipts(database, { userId: actor, role }, page.documents, (item) => item.type === 'report'
      ? { projectId: item.projectId, roundNumber: item.round, versionNumber: item.version }
      : null)
    return { documents, nextCursor: page.next ? `${page.next.seen}.${page.next.key}` : null }
  }

  return { listProjects, listDocuments }
}
