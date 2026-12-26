import { readSigningMaterial } from '../signature/signing-material.js'

const PAGE_SIZE = 20

const readPage = (items) => {
  const requests = items.slice(0, PAGE_SIZE)
  return { requests, nextCursor: items.length > PAGE_SIZE ? requests.at(-1).requestId : null }
}

const readFile = (file) => file ? { projectId: file.project_id, versionNumber: file.version_number, pdf: file.pdf } : null

export function createExamRequestRepository(database) {
  async function list(actor, role, project, after) {
    const { rows: [{ items }] } = await database.query(
      'SELECT p32.list_exam_requests($1::uuid, $2::text, $3::uuid, $4::uuid) AS items',
      [actor, role, project, after],
    )
    return items === null ? null : readPage(items)
  }

  // pendingOnly คือคิวรอที่ปรึกษาพิจารณา มิฉะนั้นคือทุกฉบับของโครงงานที่ได้รับมอบหมายปัจจุบัน
  async function listForAdvisor(actor, pendingOnly, after) {
    const { rows: [{ items }] } = await database.query(
      'SELECT p32.list_advisor_exam_requests($1::uuid, $2::boolean, $3::uuid) AS items', [actor, pendingOnly, after],
    )
    return readPage(items)
  }

  // kind: form, manuscript, supporting, certification (เอกสารที่ที่ปรึกษาลงนาม) หรือ evidence (ผลพิจารณาสิทธิ์สอบ)
  // คืน null เมื่อเปิดไม่ได้หรือยังไม่มีไฟล์
  async function getFile(actor, role, requestId, kind) {
    const { rows: [file] } = await database.query(
      'SELECT project_id, version_number, pdf FROM p32.get_exam_request_file($1::uuid, $2::text, $3::uuid, $4::text)',
      [actor, role, requestId, kind],
    )
    return readFile(file)
  }

  async function getSimilarityReport(actor, role, requestId, sequence) {
    const { rows: [file] } = await database.query(
      'SELECT project_id, version_number, pdf FROM p32.get_exam_similarity_pdf($1::uuid, $2::text, $3::uuid, $4::integer)',
      [actor, role, requestId, sequence],
    )
    return readFile(file)
  }

  async function recordAdvisorReview(actor, requestId, { outcome, note, signed = null }) {
    const { rows: [{ result }] } = await database.query(
      'SELECT p32.record_exam_advisor_review($1::uuid, $2::uuid, $3::text, $4::text, $5::bytea) AS result',
      [actor, requestId, outcome, note, signed],
    )
    return result
  }

  // ข้อมูลสำหรับลงลายเซ็น: แบบขอสอบของคำขอฉบับนี้ รูปลายเซ็นของผู้เรียกเอง ชื่อ และเวลาจากฐานข้อมูล
  async function getSigningMaterial({ userId, requestId }) {
    const { rows: [row] } = await database.query('SELECT * FROM p32.get_exam_signing_material($1::uuid, $2::uuid)', [userId, requestId])
    return readSigningMaterial(row)
  }

  async function certifyWithSignature({ userId, requestId, comment, pdf, reference, signedAt, signatureVersion }) {
    const { rows: [{ outcome }] } = await database.query(
      `SELECT p32.certify_exam_request_with_signature($1::uuid, $2::uuid, $3::text, $4::bytea,
         $5::uuid, $6::timestamptz, $7::timestamptz) AS outcome`,
      [userId, requestId, comment, pdf, reference, signedAt, signatureVersion],
    )
    return outcome
  }

  async function recordSimilarity(actor, requestId, { previous, similarityPercent, outcome, considerer, note, report }) {
    const { rows: [{ result }] } = await database.query(
      'SELECT p32.record_exam_similarity_check($1::uuid, $2::uuid, $3::integer, $4::numeric, $5::text, $6::text, $7::text, $8::bytea) AS result',
      [actor, requestId, previous, similarityPercent, outcome, considerer, note, report],
    )
    return result
  }

  async function submit(actor, project, { title, form, manuscript, supporting }) {
    const { rows: [saved] } = await database.query(
      'SELECT * FROM p32.submit_exam_request($1::uuid, $2::uuid, $3::text, $4::bytea, $5::bytea, $6::bytea)',
      [actor, project, title, form, manuscript, supporting],
    )
    return saved
  }

  async function revise(actor, project, previous, { title, form, manuscript, supporting }) {
    const { rows: [saved] } = await database.query(
      'SELECT * FROM p32.revise_exam_request($1::uuid, $2::uuid, $3::uuid, $4::text, $5::bytea, $6::bytea, $7::bytea)',
      [actor, project, previous, title, form, manuscript, supporting],
    )
    return saved
  }

  async function recordDocuments(actor, requestId, { outcome, note }) {
    const { rows: [{ result }] } = await database.query(
      'SELECT p32.record_exam_document_review($1::uuid, $2::uuid, $3::text, $4::text) AS result',
      [actor, requestId, outcome, note],
    )
    return result
  }

  async function recordEligibility(actor, requestId, { outcome, authority, note, evidence }) {
    const { rows: [{ result }] } = await database.query(
      'SELECT p32.record_exam_eligibility($1::uuid, $2::uuid, $3::text, $4::text, $5::text, $6::bytea) AS result',
      [actor, requestId, outcome, authority, note, evidence],
    )
    return result
  }

  async function saveSchedule(actor, requestId, { revision, examDate, startTime, room, committee, appointment }) {
    const { rows: [{ result }] } = await database.query(
      'SELECT p32.save_exam_schedule($1::uuid, $2::uuid, $3::integer, $4::date, $5::time, $6::text, $7::jsonb, $8::bytea) AS result',
      [actor, requestId, revision, examDate, startTime, room, JSON.stringify(committee), appointment],
    )
    return result
  }

  async function getAppointment(actor, role, requestId, revision) {
    const { rows: [{ pdf }] } = await database.query(
      'SELECT p32.get_exam_appointment_pdf($1::uuid, $2::text, $3::uuid, $4::integer) AS pdf',
      [actor, role, requestId, revision],
    )
    return pdf
  }

  // metadata ของหลักฐานแต่งตั้งทุกฉบับสำหรับนักศึกษา คืน null เมื่อเปิดคำขอไม่ได้
  async function listAppointments(actor, requestId, before) {
    const { rows: [{ history }] } = await database.query(
      'SELECT p32.list_exam_appointment_history($1::uuid, $2::uuid, $3::integer) AS history',
      [actor, requestId, before],
    )
    if (history === null) return null
    const revisions = history.revisions.slice(0, PAGE_SIZE)
    return {
      currentRevision: history.currentRevision, revisions,
      nextBefore: history.revisions.length > PAGE_SIZE ? revisions.at(-1).revision : null,
    }
  }

  async function listAssigned(actor, after) {
    const { rows: [{ items }] } = await database.query(
      'SELECT p32.list_assigned_exams($1::uuid, $2::uuid) AS items', [actor, after],
    )
    const exams = items.slice(0, PAGE_SIZE)
    return { exams, nextCursor: items.length > PAGE_SIZE ? exams.at(-1).requestId : null }
  }

  async function setResultRecorder(actor, requestId, revision, username) {
    const { rows: [{ result }] } = await database.query(
      'SELECT p32.set_exam_result_recorder($1::uuid, $2::uuid, $3::integer, $4::text) AS result',
      [actor, requestId, revision, username],
    )
    return result
  }

  async function recordExamResult(actor, role, requestId, { revision, outcome, note, assessment }) {
    const { rows: [{ result }] } = await database.query(
      'SELECT p32.record_exam_result($1::uuid, $2::text, $3::uuid, $4::integer, $5::text, $6::text, $7::bytea) AS result',
      [actor, role, requestId, revision, outcome, note, assessment],
    )
    return result
  }

  async function getAssessment(actor, role, requestId, revision) {
    const { rows: [{ pdf }] } = await database.query(
      'SELECT p32.get_exam_assessment_pdf($1::uuid, $2::text, $3::uuid, $4::integer) AS pdf',
      [actor, role, requestId, revision],
    )
    return pdf
  }

  return {
    list, listForAdvisor, getFile, getSimilarityReport, recordAdvisorReview, recordSimilarity, submit, revise, recordDocuments, recordEligibility, saveSchedule, getAppointment, listAppointments, listAssigned,
    setResultRecorder, recordExamResult, getAssessment, getSigningMaterial, certifyWithSignature,
  }
}
