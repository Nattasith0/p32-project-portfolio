export function createThesisReviewRepository(database) {
  async function list(actor, role, after) {
    const query = role === 'course_manager'
      ? 'SELECT p32.list_course_manager_theses($1::uuid, $2::uuid) AS items'
      : 'SELECT p32.list_advisor_theses($1::uuid, $2::uuid) AS items'
    const { rows: [{ items }] } = await database.query(query, [actor, after])
    return { requests: items.slice(0, 20), nextCursor: items.length > 20 ? items[19].requestId : null }
  }

  async function get(actor, role, requestId, before) {
    const { rows: [{ thesis }] } = await database.query(
      'SELECT p32.get_thesis($1::uuid, $2::text, $3::uuid, $4::integer) AS thesis', [actor, role, requestId, before],
    )
    if (thesis === null) return null
    const { versions } = thesis
    return { ...thesis, versions: versions.slice(0, 10), nextBefore: versions.length > 10 ? versions[9].version : null }
  }

  async function getPdf(actor, role, requestId, version) {
    const { rows: [{ pdf }] } = await database.query(
      'SELECT p32.get_thesis_pdf($1::uuid, $2::text, $3::uuid, $4::integer) AS pdf', [actor, role, requestId, version],
    )
    return pdf
  }

  async function submit(actor, requestId, { previous, pdf }) {
    const { rows: [{ version }] } = await database.query(
      'SELECT p32.submit_thesis($1::uuid, $2::uuid, $3::integer, $4::bytea) AS version', [actor, requestId, previous, pdf],
    )
    return version
  }

  // revision คือรุ่นเช็กลิสต์ที่ผู้ตรวจเห็นก่อนบันทึก ผู้เรียกเดิมที่ไม่ส่งมาใช้รุ่นปัจจุบัน
  async function review(actor, requestId, version, items, revision) {
    const { rows: [{ result }] } = await database.query(
      revision === null
        ? 'SELECT p32.review_thesis($1::uuid, $2::uuid, $3::integer, $4::jsonb) AS result'
        : 'SELECT p32.review_thesis_for_revision($1::uuid, $2::uuid, $3::integer, $4::jsonb, $5::text) AS result',
      [actor, requestId, version, JSON.stringify(items), ...(revision === null ? [] : [revision])],
    )
    return result
  }

  async function recordBindingDecision(actor, requestId, version, outcome, note) {
    const { rows: [{ result }] } = await database.query(
      'SELECT p32.record_thesis_binding_decision($1::uuid, $2::uuid, $3::integer, $4::text, $5::text) AS result',
      [actor, requestId, version, outcome, note],
    )
    return result
  }

  async function getReceipts(actor, role, requestId, before) {
    const { rows: [{ receipts }] } = await database.query(
      'SELECT p32.get_thesis_receipts($1::uuid, $2::text, $3::uuid, $4::integer) AS receipts', [actor, role, requestId, before],
    )
    if (receipts === null) return null
    const { submissions } = receipts
    return { ...receipts, submissions: submissions.slice(0, 10), nextBefore: submissions.length > 10 ? submissions[9].sequence : null }
  }

  async function getReceiptPdf(actor, role, requestId, sequence) {
    const { rows: [{ pdf }] } = await database.query(
      'SELECT p32.get_thesis_receipt_pdf($1::uuid, $2::text, $3::uuid, $4::integer) AS pdf', [actor, role, requestId, sequence],
    )
    return pdf
  }

  async function submitReceipt(actor, requestId, { thesisVersion, previous, pdf }) {
    const { rows: [{ result }] } = await database.query(
      'SELECT p32.submit_thesis_receipt($1::uuid, $2::uuid, $3::integer, $4::integer, $5::bytea) AS result',
      [actor, requestId, thesisVersion, previous, pdf],
    )
    return result
  }

  async function reviewReceipt(actor, requestId, sequence, outcome, reason) {
    const { rows: [{ result }] } = await database.query(
      'SELECT p32.review_thesis_receipt($1::uuid, $2::uuid, $3::integer, $4::text, $5::text) AS result',
      [actor, requestId, sequence, outcome, reason],
    )
    return result
  }

  return { list, get, getPdf, submit, review, recordBindingDecision, getReceipts, getReceiptPdf, submitReceipt, reviewReceipt }
}
