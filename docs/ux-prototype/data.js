// ข้อมูลสมมติทั้งหมด ชื่อคน กลุ่ม วันเวลา และผลพิจารณาไม่ใช่ข้อมูลจริง
const PROJECT = { code: 'CP-07', name: 'ระบบจองห้องปฏิบัติการ (สมมติ)', course: 'ENGSE212', term: '2/2569' }

// บทบาทตามรหัสในระบบ (backend ROLE_CODES) และป้ายคำที่เสนอให้ใช้เหมือนกันทุกหน้า
const WORKSPACES = {
  student: { label: 'นักศึกษาในโครงงาน', code: 'student' },
  advisor: { label: 'อาจารย์ที่ปรึกษา', code: 'advisor' },
  manager: { label: 'ผู้ดูแลรายวิชา', code: 'course_manager' },
  examiner: { label: 'กรรมการสอบ', code: 'examiner' },
  admin: { label: 'ผู้ดูแลระบบ', code: 'system_admin' },
  viewer: { label: 'ผู้ชม Portfolio ภายใน', code: 'portfolio_viewer' },
}

const PERSONAS = {
  student: { name: 'นักศึกษา ตัวอย่างหนึ่ง', workspaces: ['student'] },
  multi: { name: 'อาจารย์ ตัวอย่างหลายบทบาท', workspaces: ['advisor', 'manager', 'examiner'] },
  advisor: { name: 'อาจารย์ ตัวอย่างที่ปรึกษา', workspaces: ['advisor'] },
  manager: { name: 'อาจารย์ ตัวอย่างผู้ดูแลวิชา', workspaces: ['manager'] },
  examiner: { name: 'อาจารย์ ตัวอย่างกรรมการ', workspaces: ['examiner'] },
  admin: { name: 'เจ้าหน้าที่ ตัวอย่างดูแลระบบ', workspaces: ['admin'] },
  viewer: { name: 'นักศึกษา ตัวอย่างผู้ชม', workspaces: ['viewer'] },
}

// เมนูจัดตามงาน route คือเส้นทางจริงใน frontend/src/app
const MENUS = {
  student: [
    ['', [['home', 'งานของฉัน', 'home', '/']]],
    ['ส่งและติดตามงาน', [['reports', 'รายงานโครงงาน 3 รอบ', 'reports', '/student/reports'], ['continuation', 'คำขอทำโครงงานต่อ', 'documents', '/student/continuation'], ['exam', 'คำขอสอบและขั้นหลังสอบ', 'graduation', '/student/exam-requests']]],
    ['เอกสาร', [['documents', 'เอกสารย้อนหลัง', 'history', '/documents'], ['courses', 'แบบฟอร์มและคู่มือ', 'download', '/courses']]],
    ['ผลงาน', [['portfolio', 'Portfolio ของฉัน', 'portfolio', '/student/portfolio']]],
  ],
  advisor: [
    ['', [['home', 'งานรอฉัน', 'home', '/']]],
    ['คิวพิจารณา', [['reports', 'ตรวจรายงานและข้อยกเว้น', 'reports', '/advisor/reports'], ['exam', 'รับรองคำขอสอบ', 'graduation', '/advisor/exam-requests'], ['corrections', 'ตรวจแก้ไขหลังสอบ', 'check', '/advisor/exam-corrections'], ['theses', 'ตรวจและรับรองเล่ม', 'book', '/advisor/theses']]],
    ['การสอบ', [['schedules', 'กำหนดสอบที่ได้รับมอบหมาย', 'calendar', '/examiner/exam-schedules']]],
    ['เอกสารและกรณี', [['documents', 'เอกสารย้อนหลัง', 'history', '/documents'], ['courses', 'แบบฟอร์มและคู่มือ', 'download', '/courses'], ['special', 'กรณีพิเศษที่ได้รับมอบหมาย', 'flag', '/special-cases']]],
  ],
  manager: [
    ['', [['home', 'ภาพรวมรายวิชา', 'home', '/']]],
    ['คิวพิจารณา', [['reports', 'รายงานที่รับรองแล้ว', 'reports', '/course-manager/reports'], ['continuation', 'คำขอทำโครงงานต่อ', 'documents', '/course-manager/continuation'], ['exam', 'คำขอสอบและกำหนดสอบ', 'graduation', '/course-manager/exam-requests'], ['theses', 'อนุมัติเข้าเล่ม', 'book', '/course-manager/theses']]],
    ['ตั้งค่ารายวิชา', [['setup', 'ช่วงรับ ประกาศ ปฏิทิน', 'calendar', '/courses/manage'], ['courses', 'แบบฟอร์มและคู่มือ', 'download', '/courses']]],
    ['เอกสารและกรณี', [['documents', 'เอกสารย้อนหลัง', 'history', '/documents'], ['special', 'กรณีพิเศษ', 'flag', '/special-cases']]],
  ],
  examiner: [
    ['', [['home', 'งานสอบของฉัน', 'calendar', '/examiner/exam-schedules']]],
    ['เอกสารและกรณี', [['documents', 'เอกสารย้อนหลัง', 'history', '/documents'], ['special', 'กรณีพิเศษที่ได้รับมอบหมาย', 'flag', '/special-cases']]],
  ],
  admin: [
    ['', [['home', 'บัญชีและบทบาท', 'team', '/admin/roles']]],
    ['เครื่องมือพัฒนา', [['imports', 'ตรวจแพ็กจำลอง IF01/IF02', 'upload', '/admin/imports']]],
  ],
  viewer: [['', [['home', 'ชมผลงาน (ยังไม่พัฒนา)', 'eye', 'ยังไม่มี route']]]],
}

const ICONS = {
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  reports: '<rect x="5" y="5" width="14" height="16" rx="2"/><path d="M9 5V3h6v2M8 11l1 1 2-2M13 11h3M8 16l1 1 2-2M13 16h3"/>',
  documents: '<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6M9 16h6"/>',
  graduation: '<path d="m2 9 10-5 10 5-10 5Z"/><path d="M6 11v6c4 3 8 3 12 0v-6M22 9v8"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l4 2"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  upload: '<path d="M12 15V3M7 8l5-5 5 5M4 16v4h16v-4"/>',
  portfolio: '<path d="m3 7 9-5 9 5-9 5ZM3 12l9 5 9-5M3 17l9 5 9-5"/>',
  check: '<path d="M4 4h16v16H4zM8 12l3 3 5-6"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2zM4 19V5M9 7h7"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18"/>',
  flag: '<path d="M5 21V4h12l-2 4 2 4H5"/>',
  team: '<circle cx="12" cy="7" r="3"/><path d="M6 21v-2a6 6 0 0 1 12 0v2M19 5a3 3 0 0 1 0 6M5 5a3 3 0 0 0 0 6"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
}

const EXAM_FILES = [['form', 'แบบขอสอบ ENG.P.03'], ['manuscript', 'ร่างปริญญานิพนธ์'], ['supporting', 'เอกสารประกอบ']]
const THESIS_ITEMS = ['ส่วนนำและสารบัญ', 'เนื้อหาบทที่ 1–5', 'การอ้างอิงและบรรณานุกรม', 'ภาคผนวกและประวัติผู้เขียน', 'รูปแบบและการจัดหน้า']

// สถานะเริ่มของสายงานที่กดตามได้: ฉบับ 1 ถูกส่งกลับ ฉบับ 2 รอที่ปรึกษารับรอง
function initialData() {
  return {
    exam: [
      { version: 1, submittedAt: '10 พ.ย. 2569 14:02 น.', advisor: { outcome: 'returned', note: 'ลงชื่อสมาชิกในแบบ ENG.P.03 ไม่ครบ', at: '11 พ.ย. 2569 09:15 น.' }, documents: null, similarity: [], eligibility: null },
      { version: 2, submittedAt: '14 พ.ย. 2569 16:40 น.', advisor: null, documents: null, similarity: [], eligibility: null },
    ],
    reportQueue: [
      { group: 'CP-04', round: 2, version: 2, at: '3 ธ.ค. 2569 10:12 น.', receipt: 'รอบต้นทาง 2 · ใช้ช่วงรับรอบ 3', late: 'ส่งหลังช่วงรับรอบ 2 ปิด 15 วัน 10 ชั่วโมง', progress: 'ปรับหน้าจองและเพิ่มการตรวจเวลาซ้อน', next: 'ทดสอบกับข้อมูลตัวอย่างและเขียนบทที่ 4', done: null },
      { group: 'CP-11', round: 2, version: 1, at: '15 พ.ย. 2569 08:55 น.', receipt: 'รอบต้นทาง 2 · ใช้ช่วงรับรอบ 2', late: 'ส่งภายในช่วงรับของรอบ 2', progress: 'พัฒนาโมดูลบันทึกครุภัณฑ์', next: 'ทำรายงานสรุปและแก้ข้อบกพร่อง', done: null },
    ],
    managerReports: [
      { group: 'CP-03', round: 2, version: 1, certified: '16 พ.ย. 2569 11:20 น.', reviewed: false },
      { group: 'CP-07', round: 1, version: 2, certified: '22 ต.ค. 2569 15:01 น.', reviewed: true },
    ],
    users: [
      { id: 'u1', name: 'อาจารย์ ตัวอย่างหนึ่ง', account: 'demo.teacher1', roles: ['advisor'] },
      { id: 'u2', name: 'นักศึกษา ตัวอย่างสอง', account: 'demo.student2', roles: ['student'] },
    ],
    portfolio: { selected: 'CP-07', show: false, shareWork: false, shareFile: false },
  }
}
