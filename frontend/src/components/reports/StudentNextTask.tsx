'use client'

import Link from 'next/link'
import { useEffect, useId, useState } from 'react'
import { listStudentReportProjects, StudentReportApiError, type ReportProject } from '../../api/studentReportApi'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import { useStages } from '../layout/StageRoute'
import { currentStage, daysUntil, STAGES } from '../layout/studentStages'
import { workStatuses } from '../layout/studentWorkStatus'
import { Card, Row, Rows } from '../ui/Kit'
import { reportDeadlineDate } from './reportDisplay'
import styles from './WorkspaceAccessPanel.module.css'

function Due({ on }: { on: string }) {
  return <>ครบกำหนด <time dateTime={on}>{reportDeadlineDate.format(new Date(on))}</time></>
}

// หน้าหลักของนักศึกษา: งานปัจจุบัน และสถานะล่าสุดกับกำหนดส่งของงานทุกประเภท
export default function StudentNextTask() {
  const [projects, setProjects] = useState<ReportProject[] | null>(null)
  const [error, setError] = useState('')
  const [chosen, setChosen] = useState('')
  const pickerId = useId()
  useEffect(() => {
    const controller = new AbortController()
    listStudentReportProjects(null, controller.signal).then(
      (page) => { if (!controller.signal.aborted) setProjects(page.projects) },
      (failure: unknown) => {
        if (controller.signal.aborted) return
        setError(failure instanceof StudentReportApiError && failure.status === 401
          ? 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง' : 'โหลดข้อมูลโครงงานไม่สำเร็จ กรุณารีเฟรชหน้า')
      },
    )
    return () => controller.abort()
  }, [])
  const project = projects?.find(({ projectId }) => projectId === chosen) ?? projects?.[0]
  const stages = useStages(project?.projectId ?? '')

  if (!project || !stages) {
    return (
      <Card title="สถานะงานของฉัน">
        {error ? <><p role="alert">{error}</p><SessionExpiredLink message={error} /></>
          : projects?.length === 0 ? <p>ยังไม่มีโครงงานที่คุณเข้าถึงได้</p> : <p role="status">กำลังโหลดสถานะ…</p>}
      </Card>
    )
  }

  const index = currentStage(stages.done)
  const stage = index === null ? null : STAGES[index]
  const dueOn = !stage || stage.round === null ? null : stages.dueOn[stage.round - 1]
  const days = dueOn === null ? null : daysUntil(dueOn)
  const label = `${project.groupLabel} · ${project.courseCode} · เทอม ${project.termCode}/${project.academicYear}`
  const picker = projects && projects.length > 1 && (
    <div>
      <label htmlFor={pickerId}>โครงงานที่แสดง</label>
      <select id={pickerId} value={project.projectId} onChange={(event) => setChosen(event.target.value)}>
        {projects.map((item) => <option key={item.projectId} value={item.projectId}>{item.groupLabel} · {item.courseCode} · เทอม {item.termCode}/{item.academicYear}</option>)}
      </select>
    </div>
  )

  return (
    <>
      {stage && (
        <section className={styles.hero} aria-label="งานปัจจุบันของโครงงาน">
          {days !== null && <p className={styles.days}><strong>{Math.abs(days)}</strong> {days < 0 ? 'วันที่เลยกำหนด' : 'วัน'}</p>}
          <div>
            <h2>{stage.task}</h2>
            <p>{label}{dueOn && <> · <Due on={dueOn} /></>}</p>
            <Link href={stage.href}>เปิดหน้างานนี้</Link>
            {picker}
          </div>
        </section>
      )}
      <Card title="สถานะงานของฉัน">
        {!stage && <><p>{label}</p>{picker}</>}
        <Rows>{workStatuses(stages.snapshot, project.projectId).map((work) => (
          <Row key={work.key} title={<Link href={work.href}>{work.label}</Link>}
            note={work.dueOn ? <Due on={work.dueOn} /> : undefined} tag={work.text} tone={work.tone} />
        ))}</Rows>
      </Card>
    </>
  )
}
