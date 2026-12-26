// ฐานสาธิตแยกจาก p32_dev: สร้างคลัสเตอร์ PostgreSQL ของตัวเอง ใส่บัญชีสมมติ แล้วเดินงานผ่าน API จริง
// ใช้: node demo.mjs reset | start | stop | send <ไฟล์แพ็ก>   (ดู README.md ในโฟลเดอร์นี้)
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, unlink, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { runner } from 'node-pg-migrate'
import { hashPassword } from '../../src/security/password.js'
import { runPartnerKeyCommand } from '../../scripts/partner-key.js'
import { createLineSimulator } from '../line-simulator/simulator.mjs'
import { createP1p2Simulator } from '../p1p2-simulator/simulator.mjs'

const backend = fileURLToPath(new URL('../../', import.meta.url))
const frontend = resolve(backend, '../frontend')
const home = resolve(process.env.P32_DEMO_DIR || join(homedir(), 'P32-Demo'))
const postgresBin = process.env.P32_PG_BIN || 'D:/PostgreSQL/bin'
const marker = join(home, '.p32-demo')
const dataDir = join(home, 'data')
const secretsFile = join(home, 'secrets.json')
const accountsFile = join(home, 'accounts.txt')

const DB_PORT = 55432
const API_PORT = 3003
const WEB_PORT = 5173
const LINE_PORT = 5180
const P1P2_PORT = 5181
const DATABASE = 'p32_demo'
const api = `http://127.0.0.1:${API_PORT}`
const web = `http://localhost:${WEB_PORT}`

const id = (n) => `00000032-0000-4000-9000-${String(n).padStart(12, '0')}`
// ชื่อ student_demo, advisor_report_demo, course_manager_report_demo ตรงกับกล่องบัญชีทดลองบนหน้า Login
const ACCOUNTS = [
  ['student_demo', 'student', 'นักศึกษาสมมติ ก1'],
  ['student_a2_demo', 'student', 'นักศึกษาสมมติ ก2'],
  ['student_b_demo', 'student', 'นักศึกษาสมมติ ข1'],
  ['student_b2_demo', 'student', 'นักศึกษาสมมติ ข2'],
  ['student_c_demo', 'student', 'นักศึกษาสมมติ ค'],
  ['student_d_demo', 'student', 'นักศึกษาสมมติ ง'],
  ['student_e_demo', 'student', 'นักศึกษาสมมติ จ'],
  ['student_f_demo', 'student', 'นักศึกษาสมมติ ฉ1'],
  ['student_f2_demo', 'student', 'นักศึกษาสมมติ ฉ2'],
  ['student_g_demo', 'student', 'นักศึกษาสมมติ ช'],
  ['advisor_report_demo', 'advisor', 'อาจารย์สมมติ ที่ปรึกษา 1'],
  ['advisor2_demo', 'advisor', 'อาจารย์สมมติ ที่ปรึกษา 2'],
  ['course_manager_report_demo', 'course_manager', 'ผู้ดูแลรายวิชาสมมติ'],
  ['examiner1_demo', 'examiner', 'กรรมการสมมติ 1'],
  ['examiner2_demo', 'examiner', 'กรรมการสมมติ 2'],
  ['examiner3_demo', 'examiner', 'กรรมการสมมติ 3'],
  ['admin_demo', 'system_admin', 'ผู้ดูแลระบบสมมติ'],
  // ผู้ชม Portfolio ต่อท้ายรายการเพื่อให้ userId ของบัญชีเดิมไม่เปลี่ยน
  ['viewer_demo', 'portfolio_viewer', 'นักศึกษาผู้ชมสมมติ (ยืนยันแล้ว)'],
  ['viewer_pending_demo', 'portfolio_viewer', 'นักศึกษาผู้ชมสมมติ (ยังไม่ยืนยัน)'],
].map(([username, role, displayName], index) => ({ username, role, displayName, userId: id(100 + index) }))

const COURSE = id(1)
// [รหัสกลุ่ม, ชื่อกลุ่ม, สมาชิก, ที่ปรึกษา, สถานการณ์]
const GROUPS = [
  ['A', 'กลุ่ม ก ระบบจองห้องประชุม', ['student_demo', 'student_a2_demo'], 'advisor_report_demo', 'ยังไม่ส่งอะไร'],
  ['B', 'กลุ่ม ข แอปติดตามการบ้าน', ['student_b_demo', 'student_b2_demo'], 'advisor_report_demo', 'ส่งรายงานรอบ 1 แล้ว รอที่ปรึกษา'],
  ['C', 'กลุ่ม ค ระบบยืมคืนอุปกรณ์', ['student_c_demo'], 'advisor_report_demo', 'รายงานถูกส่งกลับให้แก้ (2 รุ่น)'],
  ['D', 'กลุ่ม ง เว็บร้านกาแฟชุมชน', ['student_d_demo'], 'advisor_report_demo', 'ที่ปรึกษารับรองแล้ว รอผู้ดูแลรายวิชา'],
  ['E', 'กลุ่ม จ ระบบคิวคลินิก', ['student_e_demo'], 'advisor_report_demo', 'ยื่นคำขอสอบแล้ว รอที่ปรึกษารับรอง'],
  ['F', 'กลุ่ม ฉ คลังข้อสอบออนไลน์', ['student_f_demo', 'student_f2_demo'], 'advisor_report_demo', 'สอบแล้ว ต้องแก้ภายใน 14 วัน'],
  ['G', 'กลุ่ม ช ระบบแจ้งซ่อมหอพัก', ['student_g_demo'], 'advisor2_demo', 'ยื่นคำขอทำโครงงานต่อ รอพิจารณา'],
].map(([code, label, members, advisor, scenario], index) => ({ code, label, members, advisor, scenario, projectId: id(200 + index) }))
const P = Object.fromEntries(GROUPS.map((group) => [group.code, group.projectId]))

const children = []
const secret = () => randomBytes(24).toString('hex')

function pgRun(file, args, allowFailure = false) {
  const result = spawnSync(join(postgresBin, file), args, { stdio: 'ignore', windowsHide: true })
  if (!allowFailure && result.status !== 0) {
    throw new Error(`${file} ไม่สำเร็จ (ดู ${join(home, 'postgres.log')} หรือตั้ง P32_PG_BIN ให้ตรงกับ PostgreSQL ในเครื่อง)`)
  }
  return result.status
}
const clusterRunning = () => existsSync(dataDir) && pgRun('pg_ctl', ['-D', dataDir, 'status'], true) === 0
const startCluster = () => pgRun('pg_ctl', ['-D', dataDir, '-l', join(home, 'postgres.log'), '-w', '-o', `-h 127.0.0.1 -p ${DB_PORT}`, 'start'])
const stopCluster = () => { if (clusterRunning()) pgRun('pg_ctl', ['-D', dataDir, '-w', '-m', 'fast', 'stop'], true) }

function portFree(port, host = '127.0.0.1') {
  return new Promise((done, fail) => {
    const server = createServer()
    server.once('error', () => fail(new Error(`พอร์ต ${port} ถูกใช้อยู่ ปิด Backend/Frontend หรือฐานสาธิตที่เปิดค้างก่อน`)))
    server.listen(port, host, () => server.close(done))
  })
}

async function connect(user, password, database) {
  const client = new pg.Client({ host: '127.0.0.1', port: DB_PORT, user, password, database, ssl: false })
  await client.connect()
  return client
}

function appEnv(secrets, extra = {}) {
  const inherited = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(PG|P32_)/i.test(name)))
  return {
    ...inherited, NODE_ENV: 'development', P32_WEB_ORIGIN: web,
    P32_JWT_SECRET_HEX: secrets.jwt, P32_CSRF_SECRET_HEX: secrets.csrf, P32_ENABLE_REPORT_SUBMISSION: 'true',
    PGHOST: '127.0.0.1', PGPORT: String(DB_PORT), PGDATABASE: DATABASE, PGUSER: 'p32_app', PGPASSWORD: secrets.app,
    ...extra,
  }
}

function launch(args, cwd, env, stdio) {
  const child = spawn(process.execPath, args, { cwd, env, windowsHide: true, stdio })
  children.push(child)
  return child
}
function stopChildren() {
  for (const child of children) {
    if (child.exitCode !== null) continue
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore', windowsHide: true })
    else child.kill('SIGTERM')
  }
}

async function waitForApi(child) {
  for (const end = Date.now() + 60000; Date.now() < end; await new Promise((done) => setTimeout(done, 300))) {
    if (child.exitCode !== null) throw new Error('Backend ปิดตัวระหว่างเริ่ม')
    try { if ((await fetch(`${api}/api/health`)).ok) return } catch { /* ยังไม่พร้อม */ }
  }
  throw new Error('Backend ไม่พร้อมใน 60 วินาที')
}

// ---------------------------------------------------------------- คำขอ HTTP แบบเดียวกับหน้าเว็บ

async function login(username, password) {
  const jar = new Map()
  const call = async (path, { method = 'GET', headers = {}, body } = {}) => {
    const response = await fetch(api + path, {
      method, body,
      headers: { Origin: web, Cookie: [...jar].map(([name, value]) => `${name}=${value}`).join('; '), ...headers },
    })
    for (const line of response.headers.getSetCookie()) {
      const [pair] = line.split(';')
      const at = pair.indexOf('=')
      jar.set(pair.slice(0, at), pair.slice(at + 1))
    }
    const text = await response.text()
    assert.ok(response.ok, `${username} ${method} ${path} → ${response.status} ${text.slice(0, 300)}`)
    return response.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text
  }
  const challenge = await call('/api/v1/auth/login-csrf')
  await call('/api/v1/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': challenge.csrfToken },
    body: JSON.stringify({ username, password }),
  })
  const { csrfToken } = await call('/api/v1/auth/csrf')
  const write = (method, path, body, headers = {}) => call(path, { method, body, headers: { 'X-CSRF-Token': csrfToken, ...headers } })
  return {
    get: (path) => call(path),
    json: (path, value, method = 'POST') => write(method, path, JSON.stringify(value), { 'Content-Type': 'application/json' }),
    form: (path, fields, method = 'POST') => {
      const form = new FormData()
      for (const [name, value] of Object.entries(fields)) {
        if (Buffer.isBuffer(value)) form.set(name, new Blob([value], { type: 'application/pdf' }), `${name}.pdf`)
        else form.set(name, String(value))
      }
      return write(method, path, form)
    },
    pdf: (path, bytes, headers) => write('POST', path, bytes, { 'Content-Type': 'application/pdf', ...headers }),
  }
}

// PDF หน้าเดียว ข้อความภาษาอังกฤษ เพราะฟอนต์มาตรฐานของ PDF ไม่มีอักษรไทย
function pdf(label) {
  const stream = `BT /F1 16 Tf 48 750 Td (P32 DEMO ONLY - ${label.replace(/[^a-zA-Z0-9 -]/g, ' ')}) Tj ET`
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`]
  let data = '%PDF-1.7\n'
  const offsets = []
  objects.forEach((object, index) => { offsets.push(data.length); data += `${index + 1} 0 obj\n${object}\nendobj\n` })
  const xref = data.length
  data += `xref\n0 6\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}`
  data += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(data)
}

const DAY = 24 * 60 * 60 * 1000
const isoAfter = (days) => new Date(Date.now() + days * DAY).toISOString()
const thaiDate = (days) => new Date(Date.now() + days * DAY).toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' })

// ---------------------------------------------------------------- เดินสถานการณ์

async function playScenarios(password) {
  const as = {}
  for (const username of ['student_b_demo', 'student_c_demo', 'student_d_demo', 'student_e_demo', 'student_f_demo',
    'student_g_demo', 'advisor_report_demo', 'advisor2_demo', 'course_manager_report_demo']) {
    as[username] = await login(username, password)
  }
  const advisor = as.advisor_report_demo
  const manager = as.course_manager_report_demo

  console.log('ตั้งช่วงรับรายงาน 3 รอบ')
  for (const [round, opens, closes] of [[1, -7, 60], [2, 61, 120], [3, 121, 180]]) {
    await manager.json(`/api/v1/courses/${COURSE}/report-windows/${round}`,
      { opensAt: isoAfter(opens), closesAt: isoAfter(closes), revision: 0 }, 'PUT')
  }

  const versions = (code) => `${P[code]}/report-rounds/1/versions`
  const submit = (student, code, suffix, label) => as[student].form(`/api/v1/projects/${versions(code)}${suffix}`, {
    progressSummary: `[ข้อมูลสมมติ] ${label}: ออกแบบหน้าจอและฐานข้อมูลแล้ว กำลังพัฒนาส่วนหลัก`,
    nextSteps: '[ข้อมูลสมมติ] ทดสอบระบบและเขียนเอกสารบทที่ 4',
    pdf: pdf(`group ${code} report ${label}`),
  })
  const sendBack = (code, version, feedback) =>
    advisor.json(`/api/v1/advisor/reports/${versions(code)}/${version}/request-changes`, { feedback })

  console.log('กลุ่ม ข, ค, ง: รายงานรอบ 1')
  await submit('student_b_demo', 'B', '', 'version 1')
  await submit('student_c_demo', 'C', '', 'version 1')
  await sendBack('C', 1, '[ข้อมูลสมมติ] เพิ่มผลทดสอบการแนบ PDF')
  await submit('student_c_demo', 'C', '/1/revisions', 'version 2')
  await sendBack('C', 2, '[ข้อมูลสมมติ] เพิ่มผลทดสอบบนหน้าจอมือถือ')
  await submit('student_d_demo', 'D', '', 'version 1')
  await advisor.pdf(`/api/v1/advisor/reports/${versions('D')}/1/signed-approval`, pdf('group D signed version 1'),
    { 'X-P32-Signed-PDF-Confirmed': 'true' })

  console.log('กลุ่ม จ, ฉ: คำขอสอบ')
  const requestExam = async (student, code, title) => (await as[student].form(`/api/v1/student/exam-requests/projects/${P[code]}`, {
    title, form: pdf(`group ${code} exam form`), manuscript: pdf(`group ${code} draft thesis`), supporting: pdf(`group ${code} supporting`),
  })).requestId
  await requestExam('student_e_demo', 'E', 'ระบบคิวคลินิก')
  const exam = await requestExam('student_f_demo', 'F', 'คลังข้อสอบออนไลน์')

  console.log('กลุ่ม ฉ: รับรอง สิทธิ์สอบ กำหนดสอบ ผลสอบ และรายการแก้')
  const managed = (area) => `/api/v1/course-manager/${area}/${exam}`
  await advisor.form(`/api/v1/advisor/exam-requests/${exam}/certification`,
    { confirmed: 'true', note: '', signed: pdf('group F signed exam form') })
  await manager.json(`${managed('exam-requests')}/document-review`, { outcome: 'documents_complete', note: '[ข้อมูลสมมติ] เอกสารครบ' })
  await manager.form(`${managed('exam-requests')}/similarity-checks`, {
    previous: 0, similarityPercent: '12.5', outcome: 'acceptable', considerer: 'ผู้พิจารณาสมมติ',
    note: '[ข้อมูลสมมติ] ผลตรวจจากระบบภายนอก', report: pdf('group F similarity report'),
  })
  await manager.form(`${managed('exam-requests')}/eligibility`,
    { outcome: 'eligible', note: '[ข้อมูลสมมติ] ผ่านเกณฑ์', authority: 'คณะกรรมการรายวิชาสมมติ', evidence: pdf('group F eligibility') })
  await manager.form(managed('exam-schedules'), {
    examDate: thaiDate(-10), startTime: '09:00', room: 'ห้องสมมติ 401', revision: 0, confirmed: 'true',
    appointment: pdf('group F committee appointment'),
    committee: JSON.stringify([
      ['chair', 'กรรมการสมมติ 1', 'examiner1_demo'], ['member', 'กรรมการสมมติ 2', 'examiner2_demo'],
      ['member', 'กรรมการสมมติ 3', 'examiner3_demo'], ['advisor', 'อาจารย์สมมติ ที่ปรึกษา 1', 'advisor_report_demo'],
    ].map(([role, name, username]) => ({ role, name, username, affiliation: 'internal_program' }))),
  })
  await manager.form(`${managed('exam-schedules')}/result`, {
    outcome: 'passed_with_revisions', note: '[ข้อมูลสมมติ] ผ่านโดยมีรายการแก้', revision: 1, confirmed: 'true',
    assessment: pdf('group F assessment'),
  })
  await manager.json(`${managed('exam-corrections')}/items`,
    { items: ['เพิ่มแผนภาพลำดับการทำงาน', 'แก้ตารางผลทดสอบในบทที่ 4'] })
  await manager.form(`${managed('exam-corrections')}/announcements`,
    { previous: 0, announcedOn: thaiDate(-3), note: '[ข้อมูลสมมติ] ประกาศผลสอบ', pdf: pdf('group F announcement') })

  console.log('กลุ่ม ช: คำขอทำโครงงานต่อ')
  await as.student_g_demo.form(`/api/v1/student/continuation/projects/${P.G}`,
    { title: 'ระบบแจ้งซ่อมหอพัก', pdf: pdf('group G continuation form') })

  console.log('Portfolio: ผลงานตัวอย่างของกลุ่ม ข, ค, ฉ เปิดให้ผู้ชมภายใน ส่วนของกลุ่ม ง ยังไม่เปิด')
  const portfolio = async (student, code, work, share) => {
    const path = `/api/v1/student/portfolio/projects/${P[code]}`
    const revision = async () => (await as[student].get(path)).draft.revision
    await as[student].json(path, { revision: 0, ...work }, 'PUT')
    if (share === 'none') return
    await as[student].json('/api/v1/privacy/consents/portfolio_share', { granted: true, version: '0.5' }, 'PUT')
    if (share === 'work+file') {
      await as[student].form(path + '/attachment', { revision: await revision(), rightsConfirmed: 'true', pdf: pdf(`group ${code} portfolio`) }, 'PUT')
    }
    await as[student].json(path + '/sharing', { revision: await revision(), shareWork: true, shareFile: share === 'work+file' }, 'PUT')
  }
  await portfolio('student_b_demo', 'B', {
    title: 'แอปติดตามการบ้าน', summary: '[ข้อมูลสมมติ] แอปบันทึกการบ้านและแจ้งเตือนก่อนถึงกำหนดส่ง',
    contribution: 'ออกแบบหน้าจอและเขียนส่วนแจ้งเตือน', skills: ['React', 'UX/UI Design'], collaborators: 'นักศึกษาสมมติ ข2',
  }, 'work+file')
  await portfolio('student_c_demo', 'C', {
    title: 'ระบบยืมคืนอุปกรณ์', summary: '[ข้อมูลสมมติ] ระบบยืมคืนอุปกรณ์ของภาควิชา พร้อมรายงานของค้างคืน',
    contribution: 'ออกแบบฐานข้อมูลและ API', skills: ['Node.js', 'PostgreSQL', 'REST API'], collaborators: null,
  }, 'work')
  await portfolio('student_f_demo', 'F', {
    title: 'คลังข้อสอบออนไลน์', summary: '[ข้อมูลสมมติ] คลังข้อสอบที่สุ่มชุดข้อสอบและเก็บคะแนนอัตโนมัติ',
    contribution: 'พัฒนาส่วนสุ่มข้อสอบและทดสอบระบบ', skills: ['TypeScript', 'Software Testing'], collaborators: 'นักศึกษาสมมติ ฉ2',
  }, 'work+file')
  await portfolio('student_d_demo', 'D', {
    title: 'เว็บร้านกาแฟชุมชน', summary: '[ข้อมูลสมมติ] เว็บสั่งกาแฟล่วงหน้าของร้านในชุมชน',
    contribution: 'ทำหน้ารายการเมนูและตะกร้า', skills: ['Next.js'], collaborators: null,
  }, 'none')

  // ---------------- ตรวจว่าแต่ละบทบาทเห็นสถานะตามตารางจริง
  const sees = async (who, path, projectId, label) => {
    const body = JSON.stringify(await who.get(path))
    assert.ok(body.includes(projectId), `ตรวจไม่ผ่าน: ${label}`)
    console.log('  ตรวจแล้ว:', label)
  }
  const hidden = async (who, path, projectId, label) => {
    const body = JSON.stringify(await who.get(path))
    assert.ok(!body.includes(projectId), `ตรวจไม่ผ่าน: ${label}`)
    console.log('  ตรวจแล้ว:', label)
  }
  await sees(advisor, '/api/v1/advisor/reports?round=1', P.B, 'ข อยู่ในคิวตรวจของที่ปรึกษา 1')
  await sees(advisor, '/api/v1/report-notifications', P.B, 'ข ขึ้นกระดิ่งของที่ปรึกษา 1')
  await sees(as.student_c_demo, '/api/v1/report-notifications', P.C, 'ค ขึ้นกระดิ่งของนักศึกษา')
  await sees(manager, '/api/v1/course-manager/reports?round=1', P.D, 'ง อยู่ในคิวผู้ดูแลรายวิชา')
  await sees(advisor, '/api/v1/advisor/exam-requests', P.E, 'จ อยู่ในคิวรับรองคำขอสอบ')
  await sees(as.student_f_demo, `/api/v1/student/exam-corrections/${exam}`, 'เพิ่มแผนภาพ', 'ฉ เห็นรายการแก้หลังสอบ')
  await sees(manager, '/api/v1/course-manager/continuation', P.G, 'ช อยู่ในคำขอทำต่อ')
  await sees(as.advisor2_demo, '/api/v1/advisor/work-overview', P.G, 'ที่ปรึกษา 2 เห็นกลุ่ม ช')
  await hidden(advisor, '/api/v1/advisor/work-overview', P.G, 'ที่ปรึกษา 1 ไม่เห็นกลุ่ม ช')

  const viewer = await login('viewer_demo', password)
  const shared = JSON.stringify(await viewer.get('/api/v1/portfolio/shared'))
  for (const title of ['แอปติดตามการบ้าน', 'ระบบยืมคืนอุปกรณ์', 'คลังข้อสอบออนไลน์']) {
    assert.ok(shared.includes(title), `ตรวจไม่ผ่าน: ผู้ชมเห็น ${title}`)
  }
  assert.ok(!shared.includes('เว็บร้านกาแฟชุมชน'), 'ตรวจไม่ผ่าน: ผลงานที่ยังไม่เปิดต้องไม่ขึ้น')
  console.log('  ตรวจแล้ว: ผู้ชมที่ยืนยันแล้วเห็น 3 ผลงานที่เปิด และไม่เห็นผลงานที่ยังไม่เปิด')
  const pending = await login('viewer_pending_demo', password)
  await assert.rejects(pending.get('/api/v1/portfolio/shared'), /403/, 'ตรวจไม่ผ่าน: ผู้ชมที่ยังไม่ยืนยันต้องได้ 403')
  console.log('  ตรวจแล้ว: ผู้ชมที่ยังไม่ยืนยันสถานะถูกปฏิเสธ (403)')
}

async function reset() {
  if (existsSync(home) && !existsSync(marker)) {
    throw new Error(`${home} มีอยู่แล้วแต่ไม่ใช่โฟลเดอร์ฐานสาธิต จึงไม่ลบ เลือกที่อื่นด้วย P32_DEMO_DIR`)
  }
  await portFree(API_PORT)
  await portFree(WEB_PORT, 'localhost')
  stopCluster()
  await portFree(DB_PORT)
  await rm(home, { recursive: true, force: true })
  await mkdir(home, { recursive: true })
  await writeFile(marker, 'P32 demo data. demo.mjs reset removes this folder.\n')

  const secrets = { owner: secret(), migrator: secret(), app: secret(), jwt: randomBytes(32).toString('hex'), csrf: randomBytes(32).toString('hex') }
  const password = `demo-${randomBytes(9).toString('base64url')}`
  await writeFile(secretsFile, JSON.stringify(secrets))

  console.log('สร้างฐานข้อมูลสาธิตที่', home)
  const passwordFile = join(home, 'init.txt')
  await writeFile(passwordFile, `${secrets.owner}\n`)
  pgRun('initdb', ['-D', dataDir, '-U', 'p32_owner', '--auth=scram-sha-256', '--encoding=UTF8', '--locale=C', '--pwfile', passwordFile])
  await unlink(passwordFile)
  startCluster()

  const owner = await connect('p32_owner', secrets.owner, 'postgres')
  await owner.query(`CREATE ROLE p32_migrator LOGIN PASSWORD '${secrets.migrator}'`)
  await owner.query(`CREATE ROLE p32_app LOGIN PASSWORD '${secrets.app}'`)
  await owner.query(`CREATE DATABASE ${DATABASE}`)
  await owner.query(`GRANT CREATE, CONNECT ON DATABASE ${DATABASE} TO p32_migrator`)
  await owner.query(`GRANT CONNECT ON DATABASE ${DATABASE} TO p32_app`)
  await owner.end()

  const migrator = await connect('p32_migrator', secrets.migrator, DATABASE)
  const applied = await runner({
    dbClient: migrator, dir: join(backend, 'migrations'), direction: 'up', schema: 'p32', migrationsSchema: 'p32_meta',
    migrationsTable: 'schema_migrations', createSchema: false, createMigrationsSchema: true, checkOrder: true,
    singleTransaction: true, logger: { info() {}, warn() {}, error: console.error },
  })
  await migrator.end()
  console.log('ลง migration', applied.length, 'รายการ')

  const database = await connect('p32_owner', secrets.owner, DATABASE)
  const passwordHash = await hashPassword(password)
  const userIds = {}
  const adminId = ACCOUNTS.find((account) => account.role === 'system_admin').userId
  // ผู้ดูแลระบบต้องสร้างก่อน เพราะเป็นผู้มอบบทบาทให้บัญชีอื่น
  const adminFirst = [...ACCOUNTS.filter((account) => account.userId === adminId), ...ACCOUNTS.filter((account) => account.userId !== adminId)]
  for (const { userId, username, role, displayName } of adminFirst) {
    userIds[username] = userId
    await database.query(`INSERT INTO p32.users (user_id, username, email, display_name, password_hash, is_active, email_verified_at)
      VALUES ($1, $2, $3, $4, $5, TRUE, now())`, [userId, username, `${username}@example.test`, displayName, passwordHash])
    await database.query('INSERT INTO p32.user_roles (user_id, role_code, assigned_by) VALUES ($1, $2, $3)', [userId, role, adminId])
  }
  await database.query("INSERT INTO p32.course_offerings VALUES ($1, 'ENGSE212', 2569, '2')", [COURSE])
  await database.query('INSERT INTO p32.course_manager_assignments VALUES ($1, $2)', [COURSE, userIds.course_manager_report_demo])
  for (const group of GROUPS) {
    await database.query('INSERT INTO p32.projects VALUES ($1, $2, $3)', [group.projectId, COURSE, group.label])
    for (const member of group.members) {
      await database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'student')", [group.projectId, userIds[member]])
    }
    await database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'advisor')", [group.projectId, userIds[group.advisor]])
    // กลุ่ม ช ไม่มีรหัสจาก P3.1 ไว้แสดงว่าโครงงานแบบนี้ยังส่ง IF03 ไม่ได้
    if (group.code !== 'G') {
      await database.query(`INSERT INTO p32.project_sources (project_id, source_system, project_ref, source_record_id, proposal_version)
        VALUES ($1, 'P31', $2, $2, 1)`, [group.projectId, `P31-DEMO-${group.code}`])
    }
  }
  // สถานะนักศึกษาภายในของผู้ชม: เปิดแหล่ง fixture เฉพาะฐานสาธิตนี้ (ระบบจริงรอแหล่งจากคู่ทีม TBD-03)
  // viewer_pending_demo ไม่มีผล verified จึงเห็นข้อความว่ายังไม่ผ่านการยืนยัน
  await database.query("UPDATE p32.internal_student_status_sources SET enabled = TRUE WHERE source = 'fixture'")
  await database.query("INSERT INTO p32.internal_student_statuses (user_id, source, status) VALUES ($1, 'fixture', 'verified')", [userIds.viewer_demo])
  await database.end()

  const server = launch(['src/server.js'], backend, appEnv(secrets), ['ignore', 'ignore', 'inherit'])
  await waitForApi(server)
  await playScenarios(password)

  const lines = [
    'P32 บัญชีสาธิต (ข้อมูลสมมติทั้งหมด ใช้ได้เฉพาะฐานสาธิตในเครื่องนี้)',
    '', `รหัสผ่านเดียวกันทุกบัญชี: ${password}`, `เปิดเว็บ: ${web}`, '', 'บัญชี',
    ...ACCOUNTS.map((account) => `  ${account.username.padEnd(28)} ${account.displayName}`),
    '', 'กลุ่ม',
    ...GROUPS.map((group) => `  ${group.label} | ${group.members.join(', ')} | ${group.advisor} | ${group.scenario}`),
  ]
  await writeFile(accountsFile, `﻿${lines.join('\r\n')}\r\n`)
  console.log('เสร็จแล้ว บัญชีและรหัสผ่านอยู่ที่', accountsFile)
}

async function start() {
  if (!existsSync(marker) || !existsSync(secretsFile)) throw new Error('ยังไม่มีฐานสาธิต ให้รัน reset ก่อน')
  await portFree(API_PORT)
  await portFree(WEB_PORT, 'localhost')
  await portFree(LINE_PORT)
  await portFree(P1P2_PORT)
  const secrets = JSON.parse(await readFile(secretsFile, 'utf8'))
  const password = /รหัสผ่านเดียวกันทุกบัญชี: (\S+)/.exec(await readFile(accountsFile, 'utf8'))?.[1]
  if (!password) throw new Error('อ่านรหัสผ่านสาธิตไม่ได้ ให้รัน reset ใหม่')
  if (!clusterRunning()) startCluster()

  const stop = (code) => { stopChildren(); stopCluster(); process.exit(code) }
  process.on('SIGINT', () => stop(0))
  process.on('SIGTERM', () => stop(0))

  // LINE ในฐานสาธิตใช้ตัวจำลองเสมอ กุญแจสุ่มใหม่ทุกครั้งที่เริ่ม
  const line = { channelSecret: randomBytes(16).toString('hex'), accessToken: randomBytes(16).toString('hex') }
  const simulator = createLineSimulator({ ...line, webhookUrl: `${api}/api/v1/line/webhook` })
  // P1P2 ในฐานสาธิตก็เป็นตัวจำลองเสมอ ใช้ทดลองส่ง IF03
  const p1p2Key = secret()
  const p1p2 = createP1p2Simulator({ apiKey: p1p2Key })
  // ค่าตั้งอีเมลใช้ไฟล์เดียวกับระบบหลัก อ่านเฉพาะตอน start จึงไม่มีการส่งระหว่างสร้างข้อมูลสาธิต
  const server = launch(['--env-file-if-exists=.env.mail', 'src/server.js'], backend, appEnv(secrets, {
    P32_LINE_SIMULATOR_ORIGIN: await simulator.listen(LINE_PORT), P32_LINE_CHANNEL_SECRET: line.channelSecret, P32_LINE_CHANNEL_ACCESS_TOKEN: line.accessToken,
    P32_P1P2_API_ORIGIN: await p1p2.listen(P1P2_PORT), P32_P1P2_API_KEY: p1p2Key,
  }), 'inherit')
  await waitForApi(server)
  const demoAccounts = [['student', 'student_demo'], ['advisor', 'advisor_report_demo'], ['course_manager', 'course_manager_report_demo']]
    .map(([role, username]) => ({ role, username, password }))
  const inherited = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(PG|P32_)/i.test(name)))
  const webServer = launch([join(frontend, 'server.mjs'), 'dev', '--hostname', 'localhost', '--port', String(WEB_PORT)],
    frontend, { ...inherited, P32_API_ORIGIN: api, P32_ENABLE_DEMO_ACCOUNTS: 'true', P32_DEMO_ACCOUNTS_JSON: JSON.stringify(demoAccounts) }, 'inherit')
  for (const child of [server, webServer]) child.on('exit', (code) => stop(code || 1))
  console.log(`\nฐานสาธิตพร้อมที่ ${web}  บัญชีอยู่ที่ ${accountsFile}  กด Ctrl+C เพื่อหยุด\n`)
  console.log(`ตัวจำลอง LINE: http://127.0.0.1:${LINE_PORT}`)
  console.log(`P1P2 จำลอง: http://127.0.0.1:${P1P2_PORT}\n`)
}

// เล่นบทระบบเพื่อน: ออกกุญแจชั่วคราวในฐานสาธิต ส่งไฟล์แพ็กผ่านหน้าเว็บด้วย X-API-Key แล้วเพิกถอนกุญแจ ส่งไฟล์เดิมซ้ำเพื่อดูสถานะล่าสุดได้
async function send(file) {
  if (!file) throw new Error('ระบุไฟล์แพ็ก เช่น backend/examples/data-import/if02-projects.json')
  if (!existsSync(marker) || !clusterRunning()) throw new Error('ฐานสาธิตยังไม่เปิด ให้รัน demo:start ก่อน')
  const body = await readFile(resolve(process.env.INIT_CWD ?? '.', file), 'utf8')
  const system = JSON.parse(body).source_system
  const migrator = await connect('p32_migrator', JSON.parse(await readFile(secretsFile, 'utf8')).migrator, DATABASE)
  try {
    const lines = []
    if (!await runPartnerKeyCommand(migrator, ['issue', system, '1'], (line) => lines.push(line))) throw new Error('source_system ในไฟล์ต้องเป็น P1P2 หรือ P31')
    const [keyId] = /[0-9a-f-]{36}/.exec(lines.join('\n'))
    try {
      const response = await fetch(`${web}/api/v1/import-batches`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-API-Key': /p32_\S+/.exec(lines.join('\n'))[0] }, body,
      })
      console.log(`${system} ได้คำตอบ ${response.status}\n${JSON.stringify(await response.json(), null, 2)}`)
    } finally { await runPartnerKeyCommand(migrator, ['revoke', keyId], () => {}) }
  } finally { await migrator.end() }
}

const command = process.argv[2]
try {
  if (command === 'reset') {
    try { await reset() } finally { stopChildren(); stopCluster() }
  } else if (command === 'start') {
    await start()
  } else if (command === 'send') {
    await send(process.argv[3])
  } else if (command === 'stop') {
    stopCluster()
    console.log('หยุดฐานสาธิตแล้ว')
  } else {
    console.error('ใช้: node demo.mjs reset | start | stop | send <ไฟล์แพ็ก>')
    process.exitCode = 1
  }
} catch (error) {
  console.error('ไม่สำเร็จ:', error.message)
  stopChildren()
  if (command === 'start') stopCluster()
  process.exitCode = 1
}
