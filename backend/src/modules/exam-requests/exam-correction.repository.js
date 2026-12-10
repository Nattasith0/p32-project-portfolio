export function createExamCorrectionRepository(database) {
  async function listAdvisor(actor, after) {
    const { rows: [{ items }] } = await database.query(
      'SELECT p32.list_advisor_exam_corrections($1::uuid, $2::uuid) AS items', [actor, after],
    )
    return { requests: items.slice(0, 20), nextCursor: items.length > 20 ? items[19].requestId : null }
  }

  async function get(actor, role, requestId, before) {
    const { rows: [{ corrections }] } = await database.query(
      'SELECT p32.get_exam_corrections($1::uuid, $2::text, $3::uuid, $4::integer) AS corrections',
      [actor, role, requestId, before],
    )
    if (corrections === null) return null
    const { versions } = corrections
    return { ...corrections, versions: versions.slice(0, 10), nextBefore: versions.length > 10 ? versions[9].version : null }
  }

  async function getPdf(actor, role, requestId, version) {
    const { rows: [{ pdf }] } = await database.query(
      'SELECT p32.get_exam_correction_pdf($1::uuid, $2::text, $3::uuid, $4::integer) AS pdf',
      [actor, role, requestId, version],
    )
    return pdf
  }

  async function setItems(actor, role, requestId, items) {
    const { rows: [{ result }] } = await database.query(
      'SELECT p32.set_exam_correction_items($1::uuid, $2::text, $3::uuid, $4::text[]) AS result', [actor, role, requestId, items],
    )
    return result
  }

  async function submit(actor, requestId, { previous, note, pdf }) {
    const { rows: [{ version }] } = await database.query(
      'SELECT p32.submit_exam_correction($1::uuid, $2::uuid, $3::integer, $4::text, $5::bytea) AS version',
      [actor, requestId, previous, note, pdf],
    )
    return version
  }

  async function review(actor, requestId, version, items) {
    const { rows: [{ result }] } = await database.query(
      'SELECT p32.review_exam_correction($1::uuid, $2::uuid, $3::integer, $4::jsonb) AS result',
      [actor, requestId, version, JSON.stringify(items)],
    )
    return result
  }

  // PLAN-14: วันประกาศผลจริงใช้นับกรอบแก้ปกติ 14 วัน บันทึกและเปิดหลักฐานได้เฉพาะผู้ดูแลรายวิชา
  async function announce(actor, requestId, { previous, announcedOn, note, pdf }) {
    const { rows: [{ result }] } = await database.query(
      'SELECT p32.record_exam_result_announcement($1::uuid, $2::uuid, $3::integer, $4::date, $5::text, $6::bytea) AS result',
      [actor, requestId, previous, announcedOn, note, pdf],
    )
    return result
  }

  async function getAnnouncementPdf(actor, requestId, sequence) {
    const { rows: [file] } = await database.query(
      'SELECT pdf FROM p32.get_exam_result_announcement_pdf($1::uuid, $2::uuid, $3::integer)', [actor, requestId, sequence],
    )
    return file?.pdf ?? null
  }

  return { listAdvisor, get, getPdf, setItems, submit, review, announce, getAnnouncementPdf }
}
