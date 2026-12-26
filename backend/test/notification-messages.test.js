import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createEmailMessage, createLineMessage } from '../src/modules/notifications/notification-messages.js'

const origin = 'https://p32.example.test'
// ทุกคู่เรื่องและบทบาทที่ฐานข้อมูลเข้าคิวได้ (CFR-09.03–09.21) พร้อมหน้าที่ผู้รับเปิดได้
const expected = {
  report: { student: '/student/reports', advisor: '/advisor/reports', course_manager: '/course-manager/reports' },
  report_exception: { student: '/student/reports' },
  continuation: { student: '/student/continuation', advisor: '/advisor/continuation', course_manager: '/course-manager/continuation' },
  exam_request: { student: '/student/exam-requests', advisor: '/advisor/exam-requests', course_manager: '/course-manager/exam-requests' },
  exam_schedule: { student: '/student/exam-requests', advisor: '/advisor/overview', examiner: '/examiner/exam-schedules' },
  exam_result: { student: '/student/exam-requests', advisor: '/advisor/overview', examiner: '/examiner/exam-schedules' },
  exam_correction: { student: '/student/exam-requests', advisor: '/advisor/exam-corrections' },
  thesis: { student: '/student/exam-requests', advisor: '/advisor/theses', course_manager: '/course-manager/theses' },
  thesis_receipt: { student: '/student/exam-requests', course_manager: '/course-manager/theses' },
}
const greetings = { student: 'เรียน นักศึกษา', advisor: 'เรียน อาจารย์ที่ปรึกษา', course_manager: 'เรียน ผู้ดูแลรายวิชา', examiner: 'เรียน คณะกรรมการสอบ' }

test('every event tells its recipient the kind of work, what to do and where', () => {
  const fallback = createEmailMessage('unknown', 'student', origin)
  for (const [topic, pages] of Object.entries(expected)) for (const [role, page] of Object.entries(pages)) {
    const { subject, text } = createEmailMessage(topic, role, origin)
    const lines = text.split('\n')
    assert.match(subject, /^\[P32\] \S/, topic + role)
    assert.notEqual(subject, fallback.subject, topic + role)
    assert.equal(lines[0], greetings[role])
    assert.match(lines[2], /กรุณาเข้าสู่ระบบเพื่อ/, topic + role)
    assert.ok(lines[4].endsWith(': ' + origin + page), topic + role)
    assert.ok(text.includes('อีเมลอัตโนมัติ กรุณาอย่าตอบกลับ'))
    assert.ok(text.includes(origin + '/profile'))
    // หัวข้ออาจขึ้นบนหน้าจอล็อก จึงไม่บอกผลหรือความเห็น
    assert.doesNotMatch(subject + text, /ผ่าน|อนุมัติ|รับรอง|ส่งกลับ|แก้ไข|คะแนน|undefined/, topic + role)
  }
})

test('waiting work and news read differently in the subject', () => {
  for (const [topic, role] of [['report', 'advisor'], ['report', 'course_manager'], ['continuation', 'course_manager'], ['exam_request', 'advisor'], ['thesis', 'course_manager'], ['thesis_receipt', 'course_manager']]) {
    assert.match(createEmailMessage(topic, role, origin).subject, /รอการ(ตรวจ|พิจารณา)$/, topic + role)
  }
  for (const topic of Object.keys(expected)) assert.doesNotMatch(createEmailMessage(topic, 'student', origin).subject, /รอการ/, topic)
})

test('an event without its own message still sends a usable email', () => {
  for (const [topic, role] of [['unknown', 'student'], ['report', 'unknown'], ['toString', 'constructor']]) {
    const { subject, text } = createEmailMessage(topic, role, origin)
    assert.equal(subject, '[P32] มีรายการใหม่ในระบบ')
    assert.ok(text.includes(origin + '/\n'))
    assert.doesNotMatch(text, /undefined|native code/)
  }
})

test('the LINE message says the same thing in three short lines', () => {
  for (const [topic, pages] of Object.entries(expected)) for (const [role, page] of Object.entries(pages)) {
    const text = createLineMessage(topic, role, origin)
    const [subject, action, link, ...rest] = text.split('\n')
    assert.equal(subject, createEmailMessage(topic, role, origin).subject, topic + role)
    assert.match(action, /^กรุณาเข้าสู่ระบบเพื่อ\S/)
    assert.equal(link, origin + page)
    assert.deepEqual(rest, [])
    assert.doesNotMatch(text, /ผ่าน|อนุมัติ|รับรอง|ส่งกลับ|แก้ไข|คะแนน|undefined/, topic + role)
  }
  assert.equal(createLineMessage('unknown', 'student', origin).split('\n')[2], origin + '/')
})
