import type { ContinuationStatus } from '../../api/continuationApi'
import type { CorrectionPage } from '../../api/examCorrectionApi'
import type { ExamRequest } from '../../api/examRequestApi'
import { examResultLabels } from '../../api/examResultApi'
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
  reports: Loaded<{ dueOn: string | null; versions: Pick<StudentReportHistoryVersion, 'status' | 'versionNumber'>[] }>[]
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
