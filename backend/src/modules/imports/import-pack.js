import { isUuid, readText } from '../courses/course-http.js'
import { readCalendarDate } from '../project-requests/calendar-date.js'
import { digestJson } from './import-digest.js'

// ซองข้อมูลกลางรุ่น 1.0 (CFR-01.05) ชื่อช่องใน data ตามไฟล์ตัวอย่างของเอกสารกลาง รอคู่ทีมยืนยัน (TBD-01)
export const MAX_IMPORT_RECORDS = 5000
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024
const MAX_MEMBERS = 20
const SOURCES = { IF01: 'P1P2', IF02: 'P31' }
const REF_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,99}$/

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const isRef = (value) => typeof value === 'string' && REF_PATTERN.test(value)
const isVersion = (value) => Number.isInteger(value) && value > 0 && value <= 2147483647
const optional = (value) => value === undefined || value === null

function readYear(value) {
  const year = typeof value === 'string' ? /^(?:AY)?(2[45]\d\d)$/.exec(value)?.[1] : undefined
  return year ? Number(year) : null
}

// คืนชื่อช่องแรกที่ผิดพร้อมคำอธิบาย เพื่อบอกผู้ส่งว่าต้องแก้จุดใด
function envelopeProblem(pack, interfaceId) {
  if (!isObject(pack)) return 'ไฟล์ต้องเป็น JSON ตามซองข้อมูลกลางรุ่น 1.0'
  if (pack.schema_version !== '1.0') return 'schema_version ต้องเป็น "1.0"'
  if (pack.interface_id !== interfaceId) return `interface_id ของหน้านี้ต้องเป็น "${interfaceId}"`
  if (pack.source_system !== SOURCES[interfaceId]) return `source_system ต้องเป็น "${SOURCES[interfaceId]}"`
  if (pack.target_system !== 'P32') return 'target_system ต้องเป็น "P32" แพ็กนี้ไม่ได้ส่งถึงระบบนี้'
  if (!isRef(pack.batch_id)) return 'batch_id ต้องเป็นรหัสที่ไม่มีช่องว่าง ยาวไม่เกิน 100 ตัวอักษร'
  if (typeof pack.exported_at !== 'string' || !/^\d{4}-\d\d-\d\dT/.test(pack.exported_at) || Number.isNaN(Date.parse(pack.exported_at))) {
    return 'exported_at ต้องเป็นวันเวลาแบบ ISO 8601'
  }
  if (readYear(pack.period?.academic_year_id) === null || !isRef(pack.period?.term_id)) {
    return 'period ต้องมี academic_year_id เช่น "AY2569" และ term_id'
  }
  if (!Array.isArray(pack.records) || pack.records.length === 0 || pack.records.length > MAX_IMPORT_RECORDS) {
    return `records ต้องมี 1–${MAX_IMPORT_RECORDS} รายการ`
  }
  return Array.isArray(pack.attachments) ? null : 'attachments ต้องเป็นรายการ ใช้ [] เมื่อไม่มีไฟล์'
}

function readCourse(data, issues) {
  const check = (valid, code) => { if (!valid) issues.push(code) }
  check(isRef(data.programme_id), 'INVALID_PROGRAMME_ID')
  check(isRef(data.reference_version), 'INVALID_REFERENCE_VERSION')
  const hasCourse = !optional(data.course_offering_id) || !optional(data.course_code)
  if (hasCourse) {
    check(isRef(data.course_offering_id), 'INVALID_COURSE_REF')
    check(isRef(data.course_code), 'INVALID_COURSE_CODE')
  }
  return {
    programmeRef: data.programme_id, referenceVersion: data.reference_version,
    courseRef: data.course_offering_id ?? null, courseCode: data.course_code ?? null,
  }
}

function readProject(data, issues) {
  const check = (valid, code) => { if (!valid) issues.push(code) }
  const members = Array.isArray(data.member_refs) ? data.member_refs : []
  const title = optional(data.title) ? null : readText(data.title, 300)
  check(isRef(data.approved_project_id), 'INVALID_PROJECT_ID')
  check(data.approval_status === 'approved', 'PROJECT_NOT_APPROVED')
  check(isVersion(data.proposal_version), 'INVALID_PROPOSAL_VERSION')
  check(optional(data.title) || title !== null, 'INVALID_TITLE')
  check(optional(data.approval_date) || readCalendarDate(data.approval_date) !== null, 'INVALID_APPROVAL_DATE')
  check(optional(data.approved_document_ref) || isRef(data.approved_document_ref), 'INVALID_DOCUMENT_REF')
  check(members.length > 0 && members.length <= MAX_MEMBERS && members.every(isRef) && new Set(members).size === members.length, 'INVALID_MEMBERS')
  check(isRef(data.advisor_ref), 'INVALID_ADVISOR')
  check(optional(data.course_offering_id) || isRef(data.course_offering_id), 'INVALID_COURSE_REF')
  return {
    projectRef: data.approved_project_id, proposalVersion: data.proposal_version, title,
    approvalDate: data.approval_date ?? null, documentRef: data.approved_document_ref ?? null,
    members, advisor: data.advisor_ref, courseRef: data.course_offering_id ?? null,
  }
}

function markDuplicates(rows, keyOf, code) {
  const seen = new Map()
  for (const row of rows) {
    const key = keyOf(row)
    if (key !== null) seen.set(key, [...(seen.get(key) ?? []), row])
  }
  for (const same of seen.values()) if (same.length > 1) for (const row of same) row.issues.push(code)
}

// จุดที่ผิดสำหรับตอบระบบผู้ส่ง หน้าเว็บมีข้อความของตัวเองสำหรับผู้ใช้
const ISSUES = {
  INVALID_RECORD: ['source_record_id', 'source_record_id, source_record_version หรือ data ไม่ถูกต้อง'],
  INVALID_PROJECT_ID: ['data.approved_project_id', 'รหัสไม่ถูกต้อง'], PROJECT_NOT_APPROVED: ['data.approval_status', 'ต้องเป็น "approved"'],
  INVALID_PROPOSAL_VERSION: ['data.proposal_version', 'ต้องเป็นจำนวนเต็มตั้งแต่ 1'], INVALID_TITLE: ['data.title', 'ว่างหรือยาวเกิน 300 ตัวอักษร'],
  INVALID_APPROVAL_DATE: ['data.approval_date', 'ต้องเป็นวันที่จริงแบบ YYYY-MM-DD ค.ศ.'], INVALID_DOCUMENT_REF: ['data.approved_document_ref', 'รหัสไม่ถูกต้อง'],
  INVALID_MEMBERS: ['data.member_refs', `ต้องมี 1–${MAX_MEMBERS} รหัสและไม่ซ้ำ`], INVALID_ADVISOR: ['data.advisor_ref', 'รหัสไม่ถูกต้อง'],
  INVALID_COURSE_REF: ['data.course_offering_id', 'รหัสไม่ถูกต้อง'], INVALID_COURSE_CODE: ['data.course_code', 'รหัสไม่ถูกต้อง'],
  INVALID_PROGRAMME_ID: ['data.programme_id', 'รหัสไม่ถูกต้อง'], INVALID_REFERENCE_VERSION: ['data.reference_version', 'รหัสไม่ถูกต้อง'],
  DUPLICATE_RECORD: ['source_record_id', 'ซ้ำในแพ็กเดียวกัน'], DUPLICATE_TARGET: ['data', 'รหัสโครงงานหรือรายวิชาซ้ำในแพ็กเดียวกัน'],
}
export const describeImportIssue = (code) => ({ field: ISSUES[code][0], message: ISSUES[code][1] })

/** ตรวจรูปแบบแพ็กและตัดให้เหลือเฉพาะช่องที่ตกลงกัน การเทียบกับข้อมูลเดิมและสิทธิ์อยู่ในฐานข้อมูล */
export function readImportPack(pack, interfaceId) {
  const problem = envelopeProblem(pack, interfaceId)
  if (problem) return { problem }

  const readData = interfaceId === 'IF01' ? readCourse : readProject
  const rows = pack.records.map((record) => {
    const valid = isRef(record?.source_record_id) && isVersion(record.source_record_version) && isObject(record.data)
    const issues = valid ? [] : ['INVALID_RECORD']
    const data = valid ? readData(record.data, issues) : null
    return {
      recordId: isRef(record?.source_record_id) ? record.source_record_id : null,
      version: isVersion(record?.source_record_version) ? record.source_record_version : null,
      digest: valid ? digestJson(['import-record-1.0', pack.period, record.data]) : null, issues, data,
    }
  })
  markDuplicates(rows, (row) => row.recordId, 'DUPLICATE_RECORD')
  const target = interfaceId === 'IF01' ? 'courseRef' : 'projectRef'
  markDuplicates(rows, (row) => isRef(row.data?.[target]) ? row.data[target] : null, 'DUPLICATE_TARGET')
  // ค่าที่ไม่ผ่านการตรวจไม่ส่งต่อไปที่ฐานข้อมูล แสดงเพียงรหัสที่อ่านได้
  for (const row of rows) if (row.issues.length > 0) row.data = isRef(row.data?.[target]) ? { [target]: row.data[target] } : {}

  const { exported_at: _exportedAt, ...content } = pack
  return {
    ignoredAttachments: pack.attachments.length,
    rows,
    batch: {
      interfaceId, sourceSystem: pack.source_system, batchId: pack.batch_id, digest: digestJson(['import-pack-1.0', content]),
      academicYear: readYear(pack.period.academic_year_id), termCode: pack.period.term_id,
    },
  }
}

export function readImportOptions(body) {
  const { courseOfferingId = null, managers = {} } = body ?? {}
  if (courseOfferingId !== null && !isUuid(courseOfferingId)) return null
  if (!isObject(managers) || Object.keys(managers).length > MAX_IMPORT_RECORDS ||
      Object.entries(managers).some(([ref, username]) => !isRef(ref) || readText(username, 100) !== username)) return null
  return { courseOfferingId, managers }
}
