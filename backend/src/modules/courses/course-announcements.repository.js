const PAGE_SIZE = 20

function paginate(rows, key) {
  const items = rows.slice(0, PAGE_SIZE)
  return { items, nextCursor: rows.length > PAGE_SIZE ? items.at(-1)[key] : null }
}

export function createCourseAnnouncementsRepository(database) {
  async function listOfferings(actorId, after) {
    const { rows } = await database.query(
      'SELECT * FROM p32.list_course_content_offerings($1::uuid, $2::uuid)',
      [actorId, after],
    )
    const { items, nextCursor } = paginate(rows, 'course_offering_id')
    return {
      offerings: items.map((row) => ({
        offeringId: row.course_offering_id,
        courseCode: row.course_code,
        academicYear: row.academic_year,
        termCode: row.term_code,
        canManage: row.can_manage,
      })),
      nextCursor,
    }
  }

  async function listAnnouncements(actorId, offeringId, after) {
    const { rows: [{ page }] } = await database.query(
      'SELECT p32.list_course_announcements_with_images($1::uuid, $2::uuid, $3::uuid) AS page',
      [actorId, offeringId, after],
    )
    if (page === null) return null
    const { items, nextCursor } = paginate(page.announcements, 'announcementId')
    return { canManage: page.canManage, announcements: items, nextCursor }
  }

  async function write({
    actorId, offeringId, announcementId, revision, action, title, content,
    imageWebp = null, imageAlt = null, removeImage = false,
  }) {
    const { rows: [result] } = await database.query(
      `SELECT * FROM p32.write_course_announcement_image(
        $1::uuid, $2::uuid, $3::uuid, $4::integer, $5::text, $6::text, $7::text, $8::bytea, $9::text, $10::boolean
      )`,
      [actorId, offeringId, announcementId, revision, action, title, content, imageWebp, imageAlt, removeImage],
    )
    return result
  }

  async function getImage(actorId, offeringId, announcementId, revision) {
    const { rows: [{ image }] } = await database.query(
      'SELECT p32.get_course_announcement_image($1::uuid, $2::uuid, $3::uuid, $4::integer) AS image',
      [actorId, offeringId, announcementId, revision],
    )
    return image
  }

  return { listOfferings, listAnnouncements, write, getImage }
}
