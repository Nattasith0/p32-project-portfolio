const PAGE_SIZE = 20

export function createContinuationRepository(database) {
  async function list(actor, role, project, after) {
    const { rows: [{ items }] } = await database.query(
      'SELECT p32.list_continuation_requests($1::uuid, $2::text, $3::uuid, $4::uuid) AS items',
      [actor, role, project, after],
    )
    if (items === null) return null
    const requests = items.slice(0, PAGE_SIZE)
    return { requests, nextCursor: items.length > PAGE_SIZE ? requests.at(-1).requestId : null }
  }

  // kind: 'form' คือแบบคำขอที่กลุ่มส่ง, 'evidence' คือหลักฐานผลพิจารณา คืน null เมื่อเปิดไม่ได้
  async function getFile(actor, role, requestId, kind) {
    const { rows: [file] } = await database.query(
      'SELECT project_id, version_number, pdf FROM p32.get_continuation_file($1::uuid, $2::text, $3::uuid, $4::text)',
      [actor, role, requestId, kind],
    )
    return file ? { projectId: file.project_id, versionNumber: file.version_number, pdf: file.pdf } : null
  }

  async function submit(actor, project, previousRequestId, title, pdf) {
    const { rows: [saved] } = await database.query(
      'SELECT * FROM p32.submit_continuation_request($1::uuid, $2::uuid, $3::uuid, $4::text, $5::bytea)',
      [actor, project, previousRequestId, title, pdf],
    )
    return saved
  }

  async function record(actor, requestId, outcome, note, pdf) {
    const { rows: [{ result }] } = await database.query(
      'SELECT p32.record_continuation_decision($1::uuid, $2::uuid, $3::text, $4::text, $5::bytea) AS result',
      [actor, requestId, outcome, note, pdf],
    )
    return result
  }

  // PLAN-14: คิวประเมินของที่ปรึกษา และผลประเมิน/ข้อยกเว้นที่ผูกกับคำขอแต่ละฉบับ สิทธิ์ตรวจใน SQL
  async function listAdvisor(actor, after) {
    const { rows: [{ items }] } = await database.query(
      'SELECT p32.list_advisor_continuation_requests($1::uuid, $2::uuid) AS items', [actor, after],
    )
    const requests = items.slice(0, PAGE_SIZE)
    return { requests, nextCursor: items.length > PAGE_SIZE ? requests.at(-1).requestId : null }
  }

  async function getAdvisorForm(actor, requestId) {
    const { rows: [file] } = await database.query(
      'SELECT project_id, version_number, pdf FROM p32.get_advisor_continuation_form($1::uuid, $2::uuid)', [actor, requestId],
    )
    return file ? { projectId: file.project_id, versionNumber: file.version_number, pdf: file.pdf } : null
  }

  // kind: 'assessment' คือหลักฐานผลประเมิน, 'exception' คือหลักฐานข้อยกเว้นของผลประเมินลำดับนั้น
  async function getAssessmentFile(actor, role, requestId, sequence, kind) {
    const { rows: [file] } = await database.query(
      'SELECT project_id, version_number, pdf FROM p32.get_continuation_assessment_file($1::uuid, $2::text, $3::uuid, $4::integer, $5::text)',
      [actor, role, requestId, sequence, kind],
    )
    return file ? { projectId: file.project_id, versionNumber: file.version_number, pdf: file.pdf } : null
  }

  async function assess(actor, requestId, { previous, progressPercent, chapters, pdf }) {
    const { rows: [{ result }] } = await database.query(
      'SELECT p32.record_continuation_assessment($1::uuid, $2::uuid, $3::integer, $4::numeric, $5::boolean, $6::boolean, $7::boolean, $8::bytea) AS result',
      [actor, requestId, previous, progressPercent, ...chapters, pdf],
    )
    return result
  }

  async function recordException(actor, requestId, sequence, { outcome, reason, pdf }) {
    const { rows: [{ result }] } = await database.query(
      'SELECT p32.record_continuation_exception($1::uuid, $2::uuid, $3::integer, $4::text, $5::text, $6::bytea) AS result',
      [actor, requestId, sequence, outcome, reason, pdf],
    )
    return result
  }

  return { list, getFile, submit, record, listAdvisor, getAdvisorForm, getAssessmentFile, assess, recordException }
}
