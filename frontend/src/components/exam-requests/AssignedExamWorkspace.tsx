'use client'

import { useEffect, useRef, useState } from 'react'
import { listAssignedExams, scheduleErrorMessage, type AssignedExam } from '../../api/examScheduleApi'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import ExamCorrectionPanel from './ExamCorrectionPanel'
import ExamResultPanel from './ExamResultPanel'
import ExamScheduleDetails from './ExamScheduleDetails'
import styles from '../reports/ReportWorkspace.module.css'
import fields from '../continuation/ContinuationWorkspace.module.css'
import { PageHead, Picks, Split } from '../ui/Kit'

const examDate = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeZone: 'Asia/Bangkok' })

export default function AssignedExamWorkspace() {
  const [exams, setExams] = useState<AssignedExam[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const pending = useRef<AbortController | null>(null)

  async function load(after: string | null) {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    setError('')
    if (after === null) {
      setExams([])
      setCursor(null)
    }
    try {
      const page = await listAssignedExams(after, controller.signal)
      if (!controller.signal.aborted) {
        setExams((current) => after === null ? page.exams : [...current, ...page.exams])
        setCursor(page.nextCursor)
      }
    } catch (failure) {
      if (!controller.signal.aborted) setError(scheduleErrorMessage(failure))
    } finally {
      if (!controller.signal.aborted) {
        pending.current = null
        setBusy(false)
      }
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    pending.current = controller
    listAssignedExams(null, controller.signal).then(
      (page) => {
        if (!controller.signal.aborted) {
          setExams(page.exams)
          setCursor(page.nextCursor)
        }
      },
      (failure) => { if (!controller.signal.aborted) setError(scheduleErrorMessage(failure)) },
    ).finally(() => {
      if (!controller.signal.aborted) { pending.current = null; setBusy(false) }
    })
    return () => {
      controller.abort()
      pending.current?.abort()
      pending.current = null
    }
  }, [])

  const [chosen, setChosen] = useState('')
  const selected = exams.find(({ requestId }) => requestId === chosen)?.requestId ?? exams[0]?.requestId ?? ''

  return (
    <section aria-busy={busy}>
      <PageHead title="กำหนดสอบที่ได้รับมอบหมาย" />
      <div className={styles.toolbar}>
        <button type="button" className={styles.secondaryButton} disabled={busy} onClick={() => load(null)}>โหลดข้อมูลล่าสุด</button>
      </div>
      {busy && <p role="status">กำลังโหลดกำหนดสอบ…</p>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
      <SessionExpiredLink message={error} />
      {!busy && !error && exams.length === 0 && <p>ยังไม่มีกำหนดสอบที่ได้รับมอบหมาย</p>}
      {exams.length > 0 && (
        <Split list={(
          <Picks label="การสอบ" selected={selected} onSelect={setChosen} items={exams.map((exam) => ({
            id: exam.requestId,
            title: `${examDate.format(new Date(exam.schedule.examDate))} เวลา ${exam.schedule.startTime} น.`,
            note: `${exam.groupLabel} · ${exam.title}`,
          }))} />
        )}>
          {exams.map((exam) => (
            <article key={exam.requestId} className={styles.panel} hidden={exam.requestId !== selected}>
              <h2 className={fields.title}>{exam.title}</h2>
              <p>{exam.groupLabel} · {exam.courseCode} · เทอม {exam.termCode}/{exam.academicYear}</p>
              <ExamScheduleDetails area="examiner" requestId={exam.requestId} schedule={exam.schedule} />
              <ExamResultPanel key={exam.schedule.revision} area="examiner" requestId={exam.requestId} schedule={exam.schedule}
                result={exam.examResult} canRecord={exam.canRecordResult} onSaved={() => void load(null)} />
              {exam.examResult?.outcome === 'passed_with_revisions' && (
                <ExamCorrectionPanel area="examiner" requestId={exam.requestId} />
              )}
            </article>
          ))}
        </Split>
      )}
      {cursor && <button type="button" className={styles.secondaryButton} disabled={busy} onClick={() => load(cursor)}>ดูเพิ่มเติม</button>}
    </section>
  )
}
