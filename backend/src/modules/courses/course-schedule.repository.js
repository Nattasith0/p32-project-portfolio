const PAGE_SIZE = 20

export function createCourseScheduleRepository(database) {
  async function list(actorId, offeringId, all, after) {
    const { rows: [{ page }] } = await database.query(
      'SELECT p32.list_course_schedule($1::uuid, $2::uuid, $3::boolean, $4::uuid) AS page',
      [actorId, offeringId, all, after],
    )
    if (page === null) return null

    const events = page.events.slice(0, PAGE_SIZE)
    return {
      canManage: page.canManage,
      today: page.today,
      events,
      nextCursor: page.events.length > PAGE_SIZE ? events.at(-1).eventId : null,
    }
  }

  async function write({ actorId, offeringId, eventId, revision, action, kind, title, details, startsOn, endsOn, reportRound }) {
    const { rows: [result] } = await database.query(
      `SELECT * FROM p32.write_course_schedule(
        $1::uuid, $2::uuid, $3::uuid, $4::integer, $5::text, $6::text, $7::text, $8::text, $9::date, $10::date,
        $11::smallint, $12::boolean
      )`,
      [actorId, offeringId, eventId, revision, action, kind, title, details, startsOn, endsOn, reportRound ?? null, reportRound !== undefined],
    )
    return result
  }

  async function calendarMonth(actorId, offeringId, month, day, after) {
    const { rows: [{ page }] } = await database.query(
      'SELECT p32.get_course_calendar_month($1::uuid, $2::uuid, $3::date, $4::date, $5::uuid) AS page',
      [actorId, offeringId, month, day, after],
    )
    if (page === null) return null
    const events = page.events.slice(0, PAGE_SIZE)
    return { days: page.days, events, nextCursor: page.events.length > PAGE_SIZE ? events.at(-1).eventId : null }
  }

  return { list, write, calendarMonth }
}
