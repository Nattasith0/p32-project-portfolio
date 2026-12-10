// ลำดับขั้นของนักศึกษาตามที่รายวิชายืนยัน ใช้ทั้งแถบเส้นทางและการ์ดงานถัดไป
export const STAGES = [
  { label: 'รายงาน 1', href: '/student/reports', task: 'รายงานความก้าวหน้ารอบ 1', round: 1 },
  { label: 'รายงาน 2', href: '/student/reports', task: 'รายงานความก้าวหน้ารอบ 2', round: 2 },
  { label: 'ขอทำต่อ', href: '/student/continuation', task: 'คำขอทำโครงงานต่อ', round: null },
  { label: 'รายงาน 3', href: '/student/reports', task: 'รายงานความก้าวหน้ารอบ 3', round: 3 },
  { label: 'ขอสอบ', href: '/student/exam-requests', task: 'คำขอสอบโครงงาน', round: null },
  { label: 'สอบ', href: '/student/exam-requests', task: 'การสอบโครงงาน', round: null },
  { label: 'แก้ไข', href: '/student/exam-requests', task: 'การแก้ไขหลังสอบ', round: null },
  { label: 'เข้าเล่ม', href: '/student/exam-requests', task: 'การตรวจเล่ม', round: null },
  { label: 'รับเล่ม', href: '/student/exam-requests', task: 'หลักฐานเข้าเล่ม', round: null },
] as const

// true = เสร็จแล้ว, false = ยังไม่เสร็จ, null = โหลดข้อมูลไม่ได้
export type StageDone = boolean | null
export type StageState = 'done' | 'now' | 'todo' | 'unknown'

export function currentStage(done: readonly StageDone[]): number | null {
  const index = done.findIndex((value) => value !== true)
  return index >= 0 && done[index] === false ? index : null
}

export function stageStates(done: readonly StageDone[]): StageState[] {
  const current = currentStage(done)
  return done.map((value, index) => value === true ? 'done' : value === null ? 'unknown' : index === current ? 'now' : 'todo')
}

// ขั้น ขอสอบ, สอบ และกรณีสอบผ่านโดยไม่ต้องแก้ จากคำขอสอบฉบับล่าสุด
export function examStages(latest: { eligibility: { outcome: string } | null; examResult: { outcome: string } | null } | null) {
  const eligible = latest?.eligibility?.outcome === 'eligible'
  const result = latest?.examResult?.outcome
  const passed = result === 'passed' || result === 'passed_with_revisions'
  return [eligible, passed, result === 'passed']
}

const thaiDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' })

export function daysUntil(date: string, now = new Date()) {
  return Math.round((Date.parse(date) - Date.parse(thaiDay.format(now))) / 86_400_000)
}
