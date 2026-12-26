import type { ContinuationStatus } from '../../api/continuationApi'
import type { CorrectionPage } from '../../api/examCorrectionApi'
import type { ExamRequest } from '../../api/examRequestApi'
import { examResultLabels } from '../../api/examResultApi'
import type { ReportReceiving } from '../../api/reportReceipt'
import type { StudentReportHistoryVersion } from '../../api/studentReportApi'
import type { ReceiptPage } from '../../api/thesisReceiptApi'
import type { ThesisPage } from '../../api/thesisReviewApi'
import { continuationStatusLabels } from '../continuation/continuationMessages'
import { examStatusText } from '../exam-requests/examPresentation'
import { studentReportStatusLabels } from '../reports/reportDisplay'
import type { Tone } from '../ui/Kit'

// null = โหลดส่วนนั้นไม่สำเร็จ, undefined = ยังไม่ถึงขั้นที่ต้องโหลด
type Loaded<T> = { value: T } | null

export type StudentSnapshot = {
  reports: Loaded<{
    dueOn: string | null
    versions: (Pick<StudentReportHistoryVersion, 'status' | 'versionNumber'> & { advisorFeedback?: string | null })[]
    receiving?: ReportReceiving
  }>[]
  continuation: Loaded<{ requests: { status: ContinuationStatus }[] }>
  exam: Loaded<ExamRequest | null>
  corrections?: Loaded<Pick<CorrectionPage, 'versions' | 'window'>>
  thesis?: Loaded<Pick<ThesisPage, 'versions'>>
  receipts?: Loaded<Pick<ReceiptPage, 'approved' | 'submissions'>>
}

export type WorkStatus = { key: string; label: string; text: string; tone: Tone; dueOn: string | null; href: string }
type State = { text: string; tone: Tone; dueOn?: string | null }

const unknown: State = { text: 'โหลดสถานะไม่สำเร็จ', tone: 'idle' }
const notReached: State = { text: 'ยังไม่ถึงขั้นนี้', tone: 'idle' }
const returned: State = { text: 'ส่งกลับให้แก้ไข', tone: 'bad' }
const state = (text: string, tone: Tone): State => ({ text, tone })

function report(loaded: StudentSnapshot['reports'][number]): State {
  if (!loaded) return unknown
  const { dueOn, versions: [latest] } = loaded.value
  if (!latest) return { ...state('ยังไม่ได้ส่ง', 'idle'), dueOn }
  const tone = latest.status === 'advisor_approved' ? 'ok' : latest.status === 'changes_requested' ? 'bad' : 'wait'
  return { text: `${studentReportStatusLabels[latest.status]} · รุ่น ${latest.versionNumber}`, tone, dueOn }
}

function continuation(loaded: StudentSnapshot['continuation']): State {
  if (!loaded) return unknown
  const status = loaded.value.requests[0]?.status
  if (!status) return state('ยังไม่ได้ยื่น', 'idle')
  return state(continuationStatusLabels[status], status === 'approved' ? 'ok' : status === 'submitted' ? 'wait' : 'bad')
}

function exam(loaded: StudentSnapshot['exam']): State {
  if (!loaded) return unknown
  const request = loaded.value
  if (!request) return state('ยังไม่ได้ยื่น', 'idle')
  const result = request.examResult?.outcome
  if (result) return state(`ผลสอบ: ${examResultLabels[result]}`, result === 'failed' ? 'bad' : 'ok')
  const { status } = request
  return state(examStatusText(request), status === 'eligible' ? 'ok' : status === 'changes_requested' || status === 'ineligible' ? 'bad' : 'wait')
}

function correction(loaded: StudentSnapshot['corrections']): State {
  if (!loaded) return unknown
  const { versions: [latest], window } = loaded.value
  const current = !latest ? state('ยังไม่ได้ส่งฉบับแก้', 'wait')
    : latest.status === 'accepted' ? state('ผ่านการตรวจ', 'ok')
      : latest.status === 'changes_required' ? returned : state('รอที่ปรึกษาตรวจ', 'wait')
  const dueOn = window?.dueOn ?? null
  return window?.status === 'overdue' ? { text: `${current.text} · เกินกำหนด`, tone: 'bad', dueOn } : { ...current, dueOn }
}

function thesis(loaded: StudentSnapshot['thesis']): State {
  if (!loaded) return unknown
  const latest = loaded.value.versions[0]
  if (!latest) return state('ยังไม่ได้ส่ง', 'wait')
  if (latest.bindingDecision) {
    return latest.bindingDecision.outcome === 'approved' ? state('อนุมัติเข้าเล่มแล้ว', 'ok') : state('ผู้ดูแลส่งกลับให้แก้ไข', 'bad')
  }
  if (latest.status === 'changes_required') return state('ที่ปรึกษาส่งกลับให้แก้ไข', 'bad')
  return state(latest.status === 'endorsed' ? 'รอผู้ดูแลอนุมัติเข้าเล่ม' : 'รอที่ปรึกษาตรวจ', 'wait')
}

function receipt(loaded: StudentSnapshot['receipts']): State {
  if (!loaded) return unknown
  const { approved, submissions: [latest] } = loaded.value
  if (!latest) return approved.length ? state('ยังไม่ได้ส่งหลักฐาน', 'wait') : notReached
  return latest.status === 'accepted' ? state('ตรวจรับแล้ว', 'ok')
    : latest.status === 'returned' ? returned : state('รอผู้ดูแลรายวิชาตรวจรับ', 'wait')
}

// สถานะล่าสุดและกำหนดส่งที่บันทึกไว้ของงานทุกประเภทของโครงงานหนึ่ง (FR-17.01)
export function workStatuses(snapshot: StudentSnapshot, projectId: string): WorkStatus[] {
  const examLoaded = snapshot.exam
  const result = examLoaded?.value?.examResult?.outcome
  const passed = result === 'passed' || result === 'passed_with_revisions'
  const afterExam = (value: () => State) => !examLoaded ? unknown : passed ? value() : notReached
  const corrected = result === 'passed' || snapshot.corrections?.value.versions[0]?.status === 'accepted'
  const row = (key: string, label: string, href: string, { text, tone, dueOn = null }: State) => ({ key, label, text, tone, dueOn, href })
  return [
    ...snapshot.reports.map((loaded, index) => row(`report${index + 1}`, `รายงานความก้าวหน้ารอบ ${index + 1}`,
      `/student/reports?round=${index + 1}&project=${encodeURIComponent(projectId)}`, report(loaded))),
    row('continuation', 'คำขอทำโครงงานต่อ', '/student/continuation', continuation(snapshot.continuation)),
    row('exam', 'คำขอสอบ', '/student/exam-requests', exam(examLoaded)),
    row('correction', 'การแก้ไขหลังสอบ', '/student/exam-requests',
      afterExam(() => result === 'passed' ? state('ไม่ต้องแก้ไข', 'ok') : correction(snapshot.corrections))),
    row('thesis', 'ตรวจเล่ม', '/student/exam-requests', afterExam(() => {
      if (result === 'passed_with_revisions' && !snapshot.corrections) return unknown
      return corrected ? thesis(snapshot.thesis) : notReached
    })),
    row('receipt', 'หลักฐานส่งเล่ม', '/student/exam-requests', afterExam(() => receipt(snapshot.receipts))),
  ]
}

// closes = เวลาปิดรับจริงของช่วงรับที่เปิดอยู่, due = วันกำหนดส่งที่บันทึกไว้
export type CurrentTask = {
  title: string; action: string; quote: string | null; href: string
  due: { kind: 'closes' | 'due'; at: string } | null
}

const reportRounds = [1, 2, null, 3] as const

// งานปัจจุบันบนหน้าหลัก: index คือขั้นจาก currentStage ข้อความบอกสิ่งที่นักศึกษาต้องทำหรือกำลังรอใคร
export function currentTask(index: number, snapshot: StudentSnapshot, projectId: string): CurrentTask {
  const task = (title: string, action: string, href: string, extra: Partial<CurrentTask> = {}): CurrentTask =>
    ({ title, action, quote: null, due: null, href, ...extra })
  const round = reportRounds[index]
  if (round) {
    const loaded = snapshot.reports[round - 1]?.value
    const latest = loaded?.versions[0]
    const href = `/student/reports?round=${round}&project=${encodeURIComponent(projectId)}`
    if (latest?.status === 'awaiting_advisor') return task(`รอที่ปรึกษาตรวจรายงานรอบ ${round}`, 'ดูรายงานที่ส่ง', href)
    const next = loaded?.receiving?.next
    const due: CurrentTask['due'] = next?.decision === 'window' && next.closesAt ? { kind: 'closes', at: next.closesAt }
      : loaded?.dueOn ? { kind: 'due', at: loaded.dueOn } : null
    return latest?.status === 'changes_requested'
      ? task(`แก้รายงานรอบ ${round} แล้วส่งใหม่`, 'เริ่มแก้ไข', href, { due, quote: latest.advisorFeedback ?? null })
      : task(`ส่งรายงานรอบ ${round}`, 'เริ่มส่งรายงาน', href, { due })
  }
  if (index === 2) {
    const href = '/student/continuation'
    const status = snapshot.continuation?.value.requests[0]?.status
    if (!status) return task('ยื่นคำขอทำโครงงานต่อ', 'เริ่มยื่นคำขอ', href)
    if (status === 'submitted') return task('รอผลคำขอทำโครงงานต่อ', 'ดูคำขอ', href)
    return status === 'changes_requested' ? task('แก้คำขอทำโครงงานต่อแล้วยื่นใหม่', 'เริ่มแก้ไข', href)
      : task('ดูผลคำขอทำโครงงานต่อ', 'ดูผล', href)
  }
  const href = '/student/exam-requests'
  const request = snapshot.exam?.value
  if (index === 4) {
    if (!request) return task('ยื่นคำขอสอบ', 'เริ่มยื่นคำขอ', href)
    if (request.status === 'changes_requested') return task('แก้คำขอสอบแล้วยื่นใหม่', 'เริ่มแก้ไข', href)
    return request.status === 'ineligible' ? task('ดูผลพิจารณาสิทธิ์สอบ', 'ดูผล', href)
      : task(`คำขอสอบ${examStatusText(request)}`, 'ติดตามคำขอ', href)
  }
  if (index === 5) {
    if (request?.examResult) return task('ดูผลสอบโครงงาน', 'ดูผลสอบ', href)
    return request?.schedule ? task('เตรียมสอบโครงงาน', 'ดูกำหนดสอบ', href) : task('รอกำหนดสอบ', 'ติดตามคำขอ', href)
  }
  if (index === 6) {
    const page = snapshot.corrections?.value
    const latest = page?.versions[0]?.status
    if (latest === 'pending') return task('รอที่ปรึกษาตรวจฉบับแก้หลังสอบ', 'ดูฉบับที่ส่ง', href)
    const due: CurrentTask['due'] = page?.window?.dueOn ? { kind: 'due', at: page.window.dueOn } : null
    return task(latest ? 'แก้ฉบับหลังสอบแล้วส่งใหม่' : 'ส่งฉบับแก้หลังสอบ', 'เริ่มแก้ไข', href, { due })
  }
  if (index === 7) {
    const latest = snapshot.thesis?.value.versions[0]
    if (!latest) return task('ส่งเล่มให้ที่ปรึกษาตรวจ', 'เริ่มส่งเล่ม', href)
    return latest.status === 'changes_required' || latest.bindingDecision?.outcome === 'changes_required'
      ? task('แก้เล่มแล้วส่งใหม่', 'เริ่มแก้ไข', href) : task('รอตรวจเล่ม', 'ติดตามเล่ม', href)
  }
  const receipt = snapshot.receipts?.value.submissions[0]?.status
  if (receipt === 'pending') return task('รอตรวจรับเล่ม', 'ดูหลักฐานที่ส่ง', href)
  return receipt === 'returned' ? task('แก้หลักฐานส่งเล่มแล้วส่งใหม่', 'เริ่มแก้ไข', href)
    : task('ส่งหลักฐานเข้าเล่มสมบูรณ์', 'เริ่มส่งหลักฐาน', href)
}
