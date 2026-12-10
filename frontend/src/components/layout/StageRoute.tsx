'use client'

import { useEffect, useState } from 'react'
import { listContinuation } from '../../api/continuationApi'
import { getCorrections } from '../../api/examCorrectionApi'
import { listExamRequests } from '../../api/examRequestApi'
import { listStudentReportHistory } from '../../api/studentReportApi'
import { getThesisReceipts } from '../../api/thesisReceiptApi'
import { getThesis } from '../../api/thesisReviewApi'
import { currentStage, examStages, stageStates, STAGES, type StageDone } from './studentStages'
import type { StudentSnapshot } from './studentWorkStatus'
import styles from './StageRoute.module.css'

export type StageData = { done: StageDone[]; dueOn: (string | null)[]; snapshot: StudentSnapshot }

// อ่านสถานะจาก API ของนักศึกษาชุดเดิม ส่วนใดโหลดไม่ได้เป็น null เพื่อไม่แสดงสถานะที่เดาเอง
async function loadStages(projectId: string, signal: AbortSignal): Promise<StageData> {
  const safe = <T,>(request: Promise<T>) => request.then((value) => ({ value }), () => null)
  const [reports, continuation, exams] = await Promise.all([
    Promise.all(([1, 2, 3] as const).map((round) => safe(listStudentReportHistory(projectId, round, null, signal)))),
    safe(listContinuation('student', projectId, null, signal)),
    safe(listExamRequests('student', projectId, null, signal)),
  ])
  const approved = reports.map((report): StageDone => report ? report.value.versions[0]?.status === 'advisor_approved' : null)
  const latest = exams?.value.requests[0] ?? null
  const [eligible, passed, noCorrections] = examStages(latest)
  let corrected: StageDone = noCorrections
  let bound: StageDone = false
  let received: StageDone = false
  const snapshot: StudentSnapshot = { reports, continuation, exam: exams && { value: latest } }
  if (latest && passed) {
    const [corrections, thesis, receipts] = await Promise.all([
      noCorrections ? null : safe(getCorrections('student', latest.requestId, null, signal)),
      safe(getThesis('student', latest.requestId, null, signal)),
      safe(getThesisReceipts('student', latest.requestId, null, signal)),
    ])
    Object.assign(snapshot, { corrections: noCorrections ? undefined : corrections, thesis, receipts })
    if (!noCorrections) corrected = corrections ? corrections.value.versions[0]?.status === 'accepted' : null
    bound = thesis ? thesis.value.versions[0]?.bindingDecision?.outcome === 'approved' : null
    received = receipts ? receipts.value.submissions[0]?.status === 'accepted' : null
  }
  const exam = (value: boolean): StageDone => exams ? value : null
  return {
    done: [approved[0], approved[1], continuation ? continuation.value.requests[0]?.status === 'approved' : null, approved[2],
      exam(eligible), exam(passed), exams ? corrected : null, exams ? bound : null, exams ? received : null],
    dueOn: reports.map((report) => report?.value.dueOn ?? null),
    snapshot,
  }
}

export function useStages(projectId: string) {
  const [data, setData] = useState<{ projectId: string; stages: StageData } | null>(null)
  useEffect(() => {
    if (!projectId) return
    const controller = new AbortController()
    void loadStages(projectId, controller.signal).then((stages) => {
      if (!controller.signal.aborted) setData({ projectId, stages })
    })
    return () => controller.abort()
  }, [projectId])
  return data?.projectId === projectId ? data.stages : null
}

const stateText = { done: 'เสร็จแล้ว', now: 'ขั้นปัจจุบัน', todo: 'ยังไม่ถึง', unknown: 'ไม่ทราบสถานะ' }

export default function StageRoute({ projectId }: { projectId: string }) {
  const stages = useStages(projectId)
  if (!stages) return null
  const states = stageStates(stages.done)
  const current = currentStage(stages.done)
  return (
    <div className={styles.route}>
      <ol aria-label="ขั้นตอนของโครงงาน">
        {STAGES.map((stage, index) => (
          <li key={stage.label} data-state={states[index]} aria-current={states[index] === 'now' ? 'step' : undefined}>
            <span>{stage.label}</span>
            <span className="visually-hidden"> {stateText[states[index]]}</span>
          </li>
        ))}
      </ol>
      <p>{current !== null ? `ขั้นที่ ${current + 1} จาก ${STAGES.length}: ${STAGES[current].label}`
        : stages.done.every(Boolean) ? 'ครบทุกขั้นแล้ว' : 'โหลดสถานะบางขั้นไม่สำเร็จ'}</p>
    </div>
  )
}
