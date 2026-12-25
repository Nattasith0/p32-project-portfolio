// ลำดับขั้นของนักศึกษาตามที่รายวิชายืนยัน ใช้กับแถบขั้นตอนและงานปัจจุบันบนหน้าหลัก
export const STAGES = ['รายงานรอบ 1', 'รายงานรอบ 2', 'ขอทำโครงงานต่อ', 'รายงานรอบ 3', 'ขอสอบ', 'สอบ', 'แก้ไขหลังสอบ',
  'ตรวจและเข้าเล่ม', 'ส่งเล่มสมบูรณ์'] as const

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
