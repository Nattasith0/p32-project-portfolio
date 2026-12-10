// ช่วงรับรายงาน: อ่านหลักฐานช่วงรับของแต่ละฉบับ สถานะรับงานปัจจุบัน และแปลงเวลาไทย
// ค่า receipt เป็น null หมายถึงฉบับที่ส่งก่อนมีการบันทึกช่วงรับ ห้ามอนุมานจากกำหนดการปัจจุบัน
import { isReportRound, REPORT_ROUNDS } from './reportRounds'
import type { ReportRound } from './reportRounds'

// expiresAt เป็น null คือข้อยกเว้นที่บันทึกก่อนมีวันหมดอายุ
export type ReportException = { decidedByName: string; decidedAt: string; reason: string; scope: string; expiresAt: string | null }
// ช่วงรับของรอบต้นทาง ณ เวลาที่รับฉบับนั้น sourceState เป็น null เมื่อฉบับเดิมไม่ได้บันทึกไว้
type ReceiptSource =
  | { sourceState: 'set'; sourceClosesAt: string; lateSeconds: number }
  | { sourceState: 'unset' | null; sourceClosesAt: null; lateSeconds: null }
export type ReportReceipt = ReceiptSource & (
  | { channel: 'window'; windowRound: ReportRound; opensAt: string; closesAt: string; exception: null }
  | { channel: 'exception'; windowRound: null; opensAt: null; closesAt: null; exception: ReportException }
)
export const EXCEPTION_STATES = ['pending', 'used', 'cancelled', 'expired', 'needs_expiry', 'decider_inactive'] as const
export type ExceptionState = typeof EXCEPTION_STATES[number]

const WINDOW_STATES = ['unset', 'upcoming', 'open', 'closed'] as const
export type ReceivingWindow = {
  roundNumber: ReportRound
  revision: number
  opensAt: string | null
  closesAt: string | null
  state: typeof WINDOW_STATES[number]
  // รอบที่ช่วงเวลาซ้อนหรือผิดลำดับกับรอบนี้ในข้อมูลที่บันทึกไว้
  conflictsWith: ReportRound[]
}

const DECISIONS = ['window', 'exception', 'window_unset', 'window_not_open', 'window_closed', 'exception_required'] as const
export type ReceivingNext = {
  baseVersion: number
  decision: typeof DECISIONS[number]
  windowRound: ReportRound | null
  opensAt: string | null
  closesAt: string | null
  exception: ReportException | null
  sourceState: 'set' | 'unset'
  priorException: ExceptionState | null
}
export type ReportReceiving = { windows: ReceivingWindow[]; next: ReceivingNext | null }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export const isInstant = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value))
const isInstantOrNull = (value: unknown): value is string | null => value === null || isInstant(value)
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 2147483647

export function readReportException(value: unknown): ReportException {
  if (!isRecord(value) || typeof value.decidedByName !== 'string' || !isInstant(value.decidedAt) ||
      typeof value.reason !== 'string' || typeof value.scope !== 'string' || !isInstantOrNull(value.expiresAt)) {
    throw new TypeError('Invalid report exception')
  }
  return {
    decidedByName: value.decidedByName, decidedAt: value.decidedAt, reason: value.reason, scope: value.scope,
    expiresAt: value.expiresAt,
  }
}

function readSource(value: Record<string, unknown>): ReceiptSource {
  const { sourceState, sourceClosesAt, lateSeconds } = value
  if (sourceState === 'set' && isInstant(sourceClosesAt) && typeof lateSeconds === 'number' &&
      Number.isSafeInteger(lateSeconds) && lateSeconds >= 0) return { sourceState, sourceClosesAt, lateSeconds }
  if ((sourceState === 'unset' || sourceState === null) && sourceClosesAt === null && lateSeconds === null) {
    return { sourceState, sourceClosesAt, lateSeconds }
  }
  throw new TypeError('Invalid report receipt')
}

export function readReportReceipt(value: unknown, sourceRound: number): ReportReceipt | null {
  if (value === null) return null
  const invalid = () => new TypeError('Invalid report receipt')
  if (!isRecord(value)) throw invalid()
  if (value.channel === 'window') {
    if (!isReportRound(value.windowRound) || value.windowRound < sourceRound || !isInstant(value.opensAt) ||
        !isInstant(value.closesAt) || value.exception !== null) throw invalid()
    return {
      channel: 'window', windowRound: value.windowRound, opensAt: value.opensAt, closesAt: value.closesAt, exception: null,
      ...readSource(value),
    }
  }
  if (value.channel !== 'exception' || value.windowRound !== null || value.opensAt !== null || value.closesAt !== null) throw invalid()
  return {
    channel: 'exception', windowRound: null, opensAt: null, closesAt: null, exception: readReportException(value.exception),
    ...readSource(value),
  }
}

export function projectReportReceipt(value: unknown, sourceRound: number): { receipt?: ReportReceipt | null } {
  return value === undefined ? {} : { receipt: readReportReceipt(value, sourceRound) }
}

export function readReportWindows(value: unknown): ReceivingWindow[] {
  const invalid = () => new TypeError('Invalid report windows')
  if (!Array.isArray(value) || value.length !== REPORT_ROUNDS.length) throw invalid()
  return value.map((item: unknown, index) => {
    if (!isRecord(item) || item.roundNumber !== REPORT_ROUNDS[index] || !isCount(item.revision) ||
        !isInstantOrNull(item.opensAt) || !isInstantOrNull(item.closesAt) ||
        !WINDOW_STATES.some((state) => state === item.state) ||
        (item.state === 'unset') !== (item.opensAt === null) || (item.opensAt === null) !== (item.closesAt === null) ||
        !Array.isArray(item.conflictsWith) ||
        !item.conflictsWith.every((round) => isReportRound(round) && round !== REPORT_ROUNDS[index])) throw invalid()
    return {
      roundNumber: REPORT_ROUNDS[index], revision: item.revision, opensAt: item.opensAt, closesAt: item.closesAt,
      state: item.state as ReceivingWindow['state'], conflictsWith: item.conflictsWith as ReportRound[],
    }
  })
}

export function readReportReceiving(value: unknown): ReportReceiving {
  const invalid = () => new TypeError('Invalid report receiving state')
  if (!isRecord(value)) throw invalid()
  const windows = readReportWindows(value.windows)
  const next = value.next
  if (next === null) return { windows, next: null }
  if (!isRecord(next) || !isCount(next.baseVersion) || !DECISIONS.some((decision) => decision === next.decision) ||
      (next.windowRound !== null && !isReportRound(next.windowRound)) ||
      !isInstantOrNull(next.opensAt) || !isInstantOrNull(next.closesAt) ||
      (next.sourceState !== 'set' && next.sourceState !== 'unset') ||
      (next.priorException !== null && !EXCEPTION_STATES.some((state) => state === next.priorException))) throw invalid()
  return {
    windows,
    next: {
      baseVersion: next.baseVersion, decision: next.decision as ReceivingNext['decision'],
      windowRound: next.windowRound as ReportRound | null, opensAt: next.opensAt, closesAt: next.closesAt,
      exception: next.exception === null ? null : readReportException(next.exception),
      sourceState: next.sourceState, priorException: next.priorException as ExceptionState | null,
    },
  }
}

const thaiTime = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })

export function formatReportTime(value: string | null) {
  return value === null ? 'ไม่มีข้อมูล' : thaiTime.format(new Date(value)) + ' น.'
}

export function describeReceipt(receipt: ReportReceipt | null | undefined, sourceRound: number | null) {
  if (!receipt) return 'ช่วงรับ: ไม่มีข้อมูลช่วงรับของฉบับนี้'
  if (receipt.channel === 'exception') return `รอบต้นทาง ${sourceRound} · รับตามข้อยกเว้นหลังปิดรับรอบ 3`
  return `รอบต้นทาง ${sourceRound} · ใช้ช่วงรับรอบ ${receipt.windowRound} (เปิด ${formatReportTime(receipt.opensAt)} ปิด ${formatReportTime(receipt.closesAt)})`
}

function formatDuration(seconds: number) {
  if (seconds < 60) return 'ไม่ถึง 1 นาที'
  const parts = [[Math.floor(seconds / 86400), 'วัน'], [Math.floor(seconds / 3600) % 24, 'ชั่วโมง'], [Math.floor(seconds / 60) % 60, 'นาที']] as const
  return parts.filter(([count]) => count > 0).slice(0, 2).map(([count, unit]) => `${count} ${unit}`).join(' ')
}

// ความล่าช้าเทียบเวลาส่งจริงกับเวลาปิดของรอบต้นทางที่เก็บกับฉบับนั้น ไม่ใช้กำหนดการปัจจุบันหรือวันในปฏิทิน
export function describeLateness(receipt: ReportReceipt | null | undefined, sourceRound: number | null) {
  if (!receipt) return null
  if (receipt.sourceState !== 'set') {
    return receipt.sourceState === null
      ? 'ความล่าช้า: ไม่มีข้อมูลช่วงรับของรอบต้นทาง ณ เวลาที่รับฉบับนี้ จึงไม่คำนวณ'
      : `ความล่าช้า: รอบ ${sourceRound} ยังไม่เคยกำหนดช่วงรับตอนรับฉบับนี้ จึงไม่คำนวณ`
  }
  const closed = formatReportTime(receipt.sourceClosesAt)
  if (receipt.lateSeconds > 0) return `ส่งหลังช่วงรับรอบ ${sourceRound} ปิด ${formatDuration(receipt.lateSeconds)} (ปิด ${closed})`
  return receipt.windowRound === sourceRound
    ? `ส่งภายในช่วงรับของรอบ ${sourceRound}`
    : `ไม่เกินเวลาปิดรับของรอบ ${sourceRound} (ปิด ${closed})`
}

const PRIOR_EXCEPTION_MESSAGES: Partial<Record<ExceptionState, string>> = {
  expired: 'ข้อยกเว้นเดิมหมดอายุแล้ว ต้องให้ที่ปรึกษาพิจารณาใหม่',
  cancelled: 'ข้อยกเว้นเดิมถูกยกเลิกแล้ว ต้องให้ที่ปรึกษาพิจารณาใหม่',
  needs_expiry: 'ข้อยกเว้นที่บันทึกไว้ยังไม่มีวันหมดอายุ ต้องให้ผู้พิจารณากำหนดก่อน',
  decider_inactive: 'ผู้พิจารณาข้อยกเว้นเดิมไม่ได้เป็นที่ปรึกษาปัจจุบัน ต้องให้ที่ปรึกษาพิจารณาใหม่',
}

// รอบอื่นที่ช่วงเวลาจะซ้อนหรือผิดลำดับ ถ้าบันทึกช่วงนี้ ฐานข้อมูลตรวจกฎเดียวกันซ้ำตอนบันทึก
export function findWindowConflicts(
  windows: Pick<ReceivingWindow, 'roundNumber' | 'opensAt' | 'closesAt'>[], roundNumber: ReportRound, opensAt: string, closesAt: string,
) {
  return windows.filter(({ roundNumber: other, opensAt: opens, closesAt: closes }) => opens !== null && closes !== null && (
    (other < roundNumber && Date.parse(closes) > Date.parse(opensAt)) ||
    (other > roundNumber && Date.parse(closesAt) > Date.parse(opens))
  )).map((window) => window.roundNumber)
}

export function describeReceiving(next: ReceivingNext, sourceRound: number) {
  const closed = (message: string) => ({ accepting: false, message: 'ยังส่งไม่ได้: ' + message })
  switch (next.decision) {
    case 'window':
      return {
        accepting: true,
        message: next.windowRound === sourceRound
          ? `เปิดรับรายงานรอบ ${sourceRound} ปิดเมื่อ ${formatReportTime(next.closesAt)}`
          : `ส่งได้ผ่านช่วงรับรอบ ${next.windowRound} ปิดเมื่อ ${formatReportTime(next.closesAt)} โดยยังนับเป็นรายงานรอบ ${sourceRound}` +
            (next.sourceState === 'unset' ? ` (ไม่มีข้อมูลช่วงรับเดิมของรอบ ${sourceRound})` : ''),
      }
    case 'exception':
      return {
        accepting: true,
        message: `ส่งได้หนึ่งฉบับตามข้อยกเว้นจากที่ปรึกษา ใช้ได้ก่อน ${formatReportTime(next.exception?.expiresAt ?? null)} ขอบเขต: ${next.exception?.scope ?? ''}`,
      }
    case 'window_unset': return closed('รายวิชายังไม่ได้กำหนดเวลาเปิดและปิดของช่วงรับ')
    case 'window_not_open': return closed(`รอบ ${sourceRound} เปิดรับ ${formatReportTime(next.opensAt)}`)
    case 'window_closed': return closed(`ปิดรับรอบ ${sourceRound} แล้ว ส่งงานค้างหรือฉบับแก้ได้เมื่อช่วงรับของรอบถัดไปเปิด`)
    case 'exception_required': return closed('ปิดรับทั่วไปหลังรอบ 3 แล้ว ' +
      ((next.priorException && PRIOR_EXCEPTION_MESSAGES[next.priorException]) || 'ต้องให้ที่ปรึกษาบันทึกข้อยกเว้นของฉบับนี้ก่อน'))
  }
}

export function reportWindowErrorMessage(code: string) {
  if (code === 'REPORT_WINDOW_NOT_SET') return 'ยังส่งไม่ได้ รายวิชายังไม่ได้กำหนดช่วงรับ'
  if (code === 'REPORT_WINDOW_NOT_OPEN') return 'ยังไม่ถึงเวลาเปิดรับ รายงานยังไม่ถูกส่ง'
  if (code === 'REPORT_WINDOW_CLOSED') return 'ปิดรับแล้ว รายงานยังไม่ถูกส่ง รอช่วงรับของรอบถัดไป'
  if (code === 'REPORT_EXCEPTION_REQUIRED') return 'ปิดรับหลังรอบ 3 แล้ว รายงานยังไม่ถูกส่ง ต้องมีข้อยกเว้นจากที่ปรึกษา'
  return null
}

const OFFSET = '+07:00'

// ค่าสำหรับช่อง datetime-local แสดงเป็นเวลาไทยเสมอ ไม่ขึ้นกับเขตเวลาของเครื่องผู้ใช้
export function toBangkokInput(value: string | null) {
  if (value === null) return ''
  const shifted = new Date(Date.parse(value) + 7 * 3600000).toISOString()
  return shifted.slice(17, 19) === '00' ? shifted.slice(0, 16) : shifted.slice(0, 19)
}

export function fromBangkokInput(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value)) return null
  const full = value.length === 16 ? value + ':00' : value
  const instant = Date.parse(full + OFFSET)
  if (!Number.isFinite(instant) || full < '2000-01-01' || full > '2199-12-31T23:59:59') return null
  // Date.parse ยอมรับวันเกินเดือนบางรูปแบบ จึงเทียบกลับกับค่าที่กรอก
  return new Date(instant + 7 * 3600000).toISOString().slice(0, 19) === full ? full + OFFSET : null
}
