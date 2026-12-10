import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { pool } from '../src/database/pool.js'
import { createCourseScheduleRepository } from '../src/modules/courses/course-schedule.repository.js'
import { createCourseAnnouncementsRepository } from '../src/modules/courses/course-announcements.repository.js'
import { createCourseDocumentsRepository } from '../src/modules/courses/course-documents.repository.js'
import { isReportPdf, MAX_REPORT_PDF_BYTES } from '../src/modules/reports/report-http.js'
import { DEVELOPMENT_USERS, REPORT_DEMO_ADVISOR, REPORT_DEMO_COURSE_MANAGER } from './seeds/development-users.js'
import { createHash } from 'node:crypto'

const projectId = '00000032-0000-4000-8000-000000000232'
const projectLabel = 'กลุ่มทดสอบ ENGSE212'
const student = DEVELOPMENT_USERS.find(({ roleCode }) => roleCode === 'student')
const manager = REPORT_DEMO_COURSE_MANAGER
const documentFiles = [
  ['คู่มือรายวิชาโครงงาน ฉบับคณะวิศวกรรมศาสตร์ 2568', 'guide', 'คู่มือปริญญานิพนธ์ 2568 (คณะวิศวกรรมศาสตร์).pdf'],
  ['ข้อเสนอแนวทางจัดทำปริญญานิพนธ์ หลักสูตรวิศวกรรมซอฟต์แวร์', 'guide', 'คู่มือปริญญานิพนธ์ วิศวกรรมซอฟต์แวร์.pdf'],
]

async function readCourseFiles(sourceDirectory, formsPdf) {
  const packet = JSON.parse(await readFile(new URL('../examples/engse212-calendar/semester-2-2569.json', import.meta.url)))
  const photo = await readFile(join(sourceDirectory, 'LINE_ALBUM_โครงงานวิศวกรรมซอฟต์แวร์ 22569_261114_1.jpg'))
  if (createHash('sha256').update(photo).digest('hex') !== packet.sourceSha256) {
    throw new Error('ภาพกำหนดการต่างจากต้นฉบับที่ถอดไว้ กรุณาตรวจวันอีกครั้ง')
  }
  const imageWebp = await sharp(photo, { limitInputPixels: 16000000 }).rotate()
    .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 }).toBuffer()
  const documents = await Promise.all([
    ...documentFiles.map(([title, category, name]) => ({ title, category, file: join(sourceDirectory, name) })),
    { title: 'แบบฟอร์มประเมินโครงงาน ENG.P.01–ENG.P.07', category: 'form', file: formsPdf },
  ].map(async ({ title, category, file }) => {
    const pdf = await readFile(file)
    if (pdf.length > MAX_REPORT_PDF_BYTES || !isReportPdf(pdf)) throw new Error('ไฟล์รายวิชาไม่ใช่ PDF ที่รองรับหรือเกิน 5 MiB')
    return { title, category, pdf }
  }))
  return { packet, imageWebp, documents }
}

async function setupCourse(client, { courseCode, academicYear, termCode }) {
  await client.query(
    'INSERT INTO p32.course_offerings (course_code, academic_year, term_code) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
    [courseCode, academicYear, termCode],
  )
  const { rows: [{ course_offering_id: offeringId }] } = await client.query(
    'SELECT course_offering_id FROM p32.course_offerings WHERE course_code = $1 AND academic_year = $2 AND term_code = $3 FOR UPDATE',
    [courseCode, academicYear, termCode],
  )
  const roleStatus = await client.query(
    'SELECT 1 FROM p32.users AS u JOIN p32.user_roles AS r USING (user_id) WHERE u.user_id = $1 AND u.username = $2 AND r.role_code = $3 AND u.is_active AND u.email_verified_at IS NOT NULL',
    [manager.userId, manager.username, manager.roleCode],
  )
  if (!roleStatus.rowCount) throw new Error('กรุณาเตรียมบัญชีทดสอบรายงานด้วย db:seed:reports ก่อน')
  await client.query(
    'INSERT INTO p32.course_manager_assignments (course_offering_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [offeringId, manager.userId],
  )
  await client.query(
    'INSERT INTO p32.projects (project_id, course_offering_id, group_label) VALUES ($1, $2, $3) ON CONFLICT (project_id) DO NOTHING',
    [projectId, offeringId, projectLabel],
  )
  const project = await client.query(
    'SELECT 1 FROM p32.projects WHERE project_id = $1 AND course_offering_id = $2 AND group_label = $3',
    [projectId, offeringId, projectLabel],
  )
  if (!project.rowCount) throw new Error('รหัสกลุ่มสาธิตซ้ำกับข้อมูลเดิม')
  await client.query(
    "INSERT INTO p32.project_participants (project_id, user_id, relationship) VALUES ($1, $2, 'student'), ($1, $3, 'advisor') ON CONFLICT DO NOTHING",
    [projectId, student.userId, REPORT_DEMO_ADVISOR.userId],
  )
  return offeringId
}

async function publishSchedule(client, offeringId, items) {
  const repo = createCourseScheduleRepository(client)
  let created = 0
  for (const item of items) {
    const { rows } = await client.query(
      'SELECT title, kind, details, starts_on::text AS "startsOn", ends_on::text AS "endsOn", report_round_number AS "reportRound", cancelled FROM p32.course_schedule_events WHERE course_offering_id = $1 AND (title = $2 OR (report_round_number = $3 AND NOT cancelled))',
      [offeringId, item.title, item.reportRound],
    )
    if (rows.length === 1 && !rows[0].cancelled && Object.keys(item).every((key) => rows[0][key] === item[key])) continue
    if (rows.length) throw new Error('พบกำหนดการเดิมที่ต่างกัน กรุณาทวนรายการ ' + item.title)
    const result = await repo.write({ ...item, actorId: manager.userId, offeringId, eventId: null, revision: null, action: 'create' })
    if (result.outcome !== 'saved') throw new Error('บันทึกกำหนดการไม่สำเร็จ ' + item.title)
    created++
  }
  return created
}

async function publishDocuments(client, offeringId, documents) {
  const repo = createCourseDocumentsRepository(client)
  let created = 0
  for (const document of documents) {
    const { rows } = await client.query(
      'SELECT r.pdf, r.category, d.archived_at FROM p32.course_documents AS d JOIN p32.course_document_revisions AS r ON r.document_id = d.document_id AND r.revision = d.current_revision WHERE d.course_offering_id = $1 AND r.title = $2',
      [offeringId, document.title],
    )
    if (rows.length === 1 && rows[0].archived_at === null && rows[0].category === document.category && rows[0].pdf.equals(document.pdf)) continue
    if (rows.length) throw new Error('พบเอกสารเดิมที่ต่างกัน กรุณาทวนรายการ ' + document.title)
    const result = await repo.write({ ...document, actorId: manager.userId, offeringId, documentId: null, revision: null, action: 'publish' })
    if (result.outcome !== 'saved') throw new Error('เพิ่มเอกสารรายวิชาไม่สำเร็จ ' + document.title)
    created++
  }
  return created
}

async function publishAnnouncement(client, offeringId, imageWebp) {
  const title = 'กำหนดการรายวิชาโครงงาน ENGSE212 ภาคเรียน 2/2569'
  const content = [
    'เริ่มชี้แจงรายวิชา 20 พ.ย. 2569 ส่งรายงานความก้าวหน้า 18 ธ.ค. 2569, 8 ม.ค. 2570 และ 12 ก.พ. 2570',
    'ถอนรายวิชาภายใน 29 ม.ค. 2570 โดยได้รับความเห็นชอบจากที่ปรึกษา',
    'วันสุดท้ายของการอนุมัติขอสอบ 26 ก.พ. 2570 โดยที่ปรึกษาและอาจารย์ประจำวิชา ประกาศผู้มีสิทธิ์สอบ 5 มี.ค. 2570 และสอบ 8–12 มี.ค. 2570',
    'ตรวจวันรายรายการได้ในปฏิทิน วัน เวลา ห้อง และกรรมการของแต่ละกลุ่มดูจากกำหนดสอบที่ได้รับมอบหมาย',
  ].join('\n\n')
  const alt = 'ภาพกำหนดการ ENGSE212 ภาคเรียน 2/2569 ตั้งแต่ชี้แจงรายวิชาถึงช่วงสอบ ดูวันที่ทั้งหมดจากข้อความประกาศและปฏิทิน'
  const { rows } = await client.query(
    'SELECT a.archived, r.content, i.alt, i.image_webp FROM p32.course_announcements AS a JOIN p32.course_announcement_revisions AS r ON r.announcement_id = a.announcement_id AND r.revision = a.current_revision LEFT JOIN p32.course_announcement_images AS i ON i.announcement_id = r.announcement_id AND i.image_id = r.image_id WHERE a.course_offering_id = $1 AND r.title = $2',
    [offeringId, title],
  )
  if (rows.length === 1 && !rows[0].archived && rows[0].content === content &&
      rows[0].alt === alt && rows[0].image_webp?.equals(imageWebp)) return 0
  if (rows.length) throw new Error('พบประกาศเดิมที่ต่างกัน กรุณาทวนประกาศก่อนนำเข้า')
  const result = await createCourseAnnouncementsRepository(client).write({
    actorId: manager.userId, offeringId, announcementId: null, revision: null,
    action: 'publish', title, content, imageWebp, imageAlt: alt,
  })
  if (result.outcome !== 'saved') throw new Error('เพิ่มประกาศรายวิชาไม่สำเร็จ')
  return 1
}

const [sourceDirectory, formsPdf, mode = '--check'] = process.argv.slice(2)
let client
try {
  if (!sourceDirectory || !formsPdf || !['--check', '--apply'].includes(mode)) {
    throw new Error('ระบุโฟลเดอร์เอกสาร ไฟล์แบบประเมิน PDF และ --check หรือ --apply')
  }
  const files = await readCourseFiles(sourceDirectory, formsPdf)
  if (!['127.0.0.1', 'localhost', '::1'].includes(process.env.PGHOST) ||
      process.env.PGDATABASE !== 'p32_dev' || process.env.PGUSER !== 'p32_migrator') {
    throw new Error('สคริปต์นี้ใช้กับ p32_dev ในเครื่องเดียวเท่านั้น')
  }
  client = await pool.connect()
  const { rows: [target] } = await client.query(
    'SELECT current_user AS role, current_database() AS database, rolsuper FROM pg_catalog.pg_roles WHERE rolname = current_user',
  )
  if (target.role !== 'p32_migrator' || target.database !== 'p32_dev' || target.rolsuper) {
    throw new Error('ฐานข้อมูลหรือบทบาทไม่ตรงกับค่าที่อนุญาต')
  }
  await client.query('BEGIN')
  const offeringId = await setupCourse(client, files.packet)
  const schedule = await publishSchedule(client, offeringId, files.packet.items)
  const documents = await publishDocuments(client, offeringId, files.documents)
  const announcements = await publishAnnouncement(client, offeringId, files.imageWebp)
  await client.query(mode === '--apply' ? 'COMMIT' : 'ROLLBACK')
  console.log(JSON.stringify({ mode, offeringId, projectId, created: { schedule, documents, announcements } }))
} catch (error) {
  if (client) await client.query('ROLLBACK').catch(() => {})
  console.error('ENGSE212 import failed:', error.code ?? error.message)
  process.exitCode = 1
} finally {
  if (client) client.release()
  await pool.end()
}
