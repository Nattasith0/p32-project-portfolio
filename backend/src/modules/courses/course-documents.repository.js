const PAGE_SIZE = 20

export function createCourseDocumentsRepository(database) {
  async function listDocuments(actorId, offeringId, after) {
    const { rows: [{ page }] } = await database.query(
      'SELECT p32.list_course_documents($1::uuid, $2::uuid, $3::uuid) AS page',
      [actorId, offeringId, after],
    )
    if (page === null) return null
    const documents = page.documents.slice(0, PAGE_SIZE)
    const nextCursor = page.documents.length > PAGE_SIZE ? documents.at(-1).documentId : null
    return { canManage: page.canManage, documents, nextCursor }
  }

  async function getPdf(actorId, offeringId, documentId, revision) {
    const { rows: [{ pdf }] } = await database.query(
      'SELECT p32.get_course_document_pdf($1::uuid, $2::uuid, $3::uuid, $4::integer) AS pdf',
      [actorId, offeringId, documentId, revision],
    )
    return pdf
  }

  async function write({ actorId, offeringId, documentId, revision, action, title = null, category = null, pdf = null }) {
    const { rows: [result] } = await database.query(
      'SELECT * FROM p32.write_course_document($1::uuid, $2::uuid, $3::uuid, $4::integer, $5::text, $6::text, $7::text, $8::bytea)',
      [actorId, offeringId, documentId, revision, action, title, category, pdf],
    )
    return result
  }

  async function canReadEngse212Forms(actorId) {
    const { rows: [{ allowed }] } = await database.query(
      'SELECT p32.can_read_engse212_forms($1::uuid) AS allowed',
      [actorId],
    )
    return allowed
  }

  return { listDocuments, getPdf, write, canReadEngse212Forms }
}
