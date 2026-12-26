'use client'

import Link from 'next/link'
import { useEffect, useId, useState } from 'react'
import { listStudentReportProjects, StudentReportApiError, type ReportProject } from '../../api/studentReportApi'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import StageRoute, { useStages } from '../layout/StageRoute'
import { currentStage, daysUntil } from '../layout/studentStages'
import { currentTask, workStatuses, type CurrentTask } from '../layout/studentWorkStatus'
import { formatReportTime } from '../../api/reportReceipt'
import { Card, Row, Rows } from '../ui/Kit'
import TaskHero from '../ui/TaskHero'
import { reportDeadlineDate } from './reportDisplay'
import styles from './WorkspaceAccessPanel.module.css'

const thaiDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' })

function Due({ on }: { on: string }) {
  return <>ครบกำหนด <time dateTime={on}>{reportDeadlineDate.format(new Date(on))}</time></>
}

function Deadline({ due }: { due: NonNullable<CurrentTask['due']> }) {
  const days = daysUntil(due.at.length > 10 ? thaiDate.format(new Date(due.at)) : due.at)
  const left = days < 0 ? `เลยกำหนด ${-days} วัน` : days === 0 ? 'วันนี้' : `อีก ${days} วัน`
  return <>{due.kind === 'closes' ? 'ปิดรับ' : 'กำหนดส่ง'} <time dateTime={due.at}>{due.kind === 'closes'
    ? formatReportTime(due.at) : reportDeadlineDate.format(new Date(due.at))}</time> · {left}</>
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
  const finished = stages.done.every(Boolean)
  const task = index === null ? null : currentTask(index, stages.snapshot, project.projectId)
  const context = <><strong>{project.groupLabel}</strong><span>{project.courseCode} เทอม {project.termCode}/{project.academicYear}</span></>
  const picker = projects && projects.length > 1 && (
    <div className={styles.projectSwitch}>
      <label htmlFor={pickerId}>โครงงานที่แสดง</label>
      <select id={pickerId} value={project.projectId} onChange={(event) => setChosen(event.target.value)}>
        {projects.map((item) => <option key={item.projectId} value={item.projectId}>{item.groupLabel} · {item.courseCode} · เทอม {item.termCode}/{item.academicYear}</option>)}
      </select>
    </div>
  )

  return (
    <>
      {task ? (
        <TaskHero label="งานปัจจุบันของโครงงาน" context={context} title={task.title} href={task.href} action={task.action}
          quote={task.quote && { from: 'ข้อความจากที่ปรึกษา', text: task.quote }}
          chip={task.due && <Deadline due={task.due} />}>{picker}</TaskHero>
      ) : (
        <TaskHero label="งานปัจจุบันของโครงงาน" context={context}
          title={finished ? 'ครบทุกขั้นตอนแล้ว' : 'โหลดสถานะบางขั้นไม่สำเร็จ'}
          note={finished ? undefined : 'รีเฟรชหน้าเพื่อโหลดใหม่ หรือดูสถานะแต่ละงานด้านล่าง'}
          href="/documents" action="ดูเอกสารของโครงงาน">{picker}</TaskHero>
      )}
      <StageRoute stages={stages} />
      <Card title="สถานะงานทั้งหมด">
        <Rows>{workStatuses(stages.snapshot, project.projectId).map((work) => (
          <Row key={work.key} title={<Link href={work.href}>{work.label}</Link>}
            note={work.dueOn ? <Due on={work.dueOn} /> : undefined} tag={work.text} tone={work.tone} />
        ))}</Rows>
      </Card>
    </>
  )
}
