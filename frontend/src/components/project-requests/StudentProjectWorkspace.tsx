'use client'

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { listStudentReportProjects, StudentReportApiError, type ReportProject } from '../../api/studentReportApi'
import styles from '../reports/ReportWorkspace.module.css'
import { PageHead } from '../ui/Kit'
import StageRoute from '../layout/StageRoute'
import { useWorkspaceDraft } from '../layout/workspaceDraftContext'

export default function StudentProjectWorkspace({ title, renderProject, emptyMessage = 'คุณยังไม่มีโครงงานที่ยื่นคำขอได้' }: {
  title?: string
  renderProject: (projectId: string, project: ReportProject) => ReactNode
  emptyMessage?: string
}) {
  const { confirmDiscard } = useWorkspaceDraft()
  const [projects, setProjects] = useState<ReportProject[]>([])
  const [selected, setSelected] = useState('')
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error' | 'forbidden'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [cursor, setCursor] = useState<string | null>(null)
  const moreRequest = useRef<AbortController | null>(null)
  const [moreError, setMoreError] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const pickerId = useId()

  useEffect(() => {
    const controller = new AbortController()
    listStudentReportProjects(null, controller.signal).then(
      (page) => {
        if (controller.signal.aborted) return
        setProjects(page.projects)
        setSelected(page.projects[0]?.projectId ?? '')
        setCursor(page.nextCursor)
        setPhase('ready')
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setPhase(error instanceof StudentReportApiError && error.status === 403 ? 'forbidden' : 'error')
      },
    )
    return () => { controller.abort(); moreRequest.current?.abort() }
  }, [attempt])

  async function more() {
    if (moreRequest.current || !cursor) return
    const controller = new AbortController()
    moreRequest.current = controller
    setMoreError(false)
    setLoadingMore(true)
    try {
      const result = await listStudentReportProjects(cursor, controller.signal)
      if (!controller.signal.aborted) {
        setProjects((current) => [...current, ...result.projects])
        setCursor(result.nextCursor)
      }
    } catch {
      if (!controller.signal.aborted) setMoreError(true)
    } finally {
      if (!controller.signal.aborted) { moreRequest.current = null; setLoadingMore(false) }
    }
  }

  const head = title ? <PageHead title={title} /> : null
  if (phase === 'loading') return <>{head}<p role="status">กำลังโหลดโครงงาน…</p></>
  if (phase === 'forbidden') return <>{head}<p role="alert">หน้านี้สำหรับบัญชีนักศึกษาในโครงงาน</p></>
  if (phase === 'error') return (
    <div className={styles.workspace}>
      {head}
      <p role="alert">โหลดโครงงานไม่สำเร็จ</p>
      <button type="button" className={styles.secondaryButton} onClick={() => { setPhase('loading'); setAttempt((value) => value + 1) }}>ลองใหม่</button>
    </div>
  )
  const selectedProject = projects.find((project) => project.projectId === selected)
  if (!projects.length) return <>{head}<p>{emptyMessage}</p></>
  const projectText = (project: ReportProject) => `${project.groupLabel} · ${project.courseCode} · เทอม ${project.termCode}/${project.academicYear}`
  const select = (
    <select id={pickerId} value={selected} onChange={(event) => { if (confirmDiscard()) setSelected(event.target.value) }}>
      {projects.map((project) => <option key={project.projectId} value={project.projectId}>{projectText(project)}</option>)}
    </select>
  )
  const paging = (
    <>
      {cursor && <button type="button" className={styles.secondaryButton} onClick={more} disabled={loadingMore}>โหลดโครงงานเพิ่มเติม</button>}
      {moreError && <p role="alert">โหลดโครงงานเพิ่มเติมไม่สำเร็จ</p>}
    </>
  )
  return (
    <div className={styles.taskWorkspace}>
      {title ? (
        <PageHead title={title}>
          {projects.length > 1 || cursor
            ? <div><label htmlFor={pickerId} className="visually-hidden">โครงงาน</label>{select}{paging}</div>
            : selectedProject && <p>{projectText(selectedProject)}</p>}
          {selectedProject && <StageRoute key={selected} projectId={selected} />}
        </PageHead>
      ) : (
        <div className={`${styles.panel} ${styles.projectPicker}`}>
          <label htmlFor={pickerId}>โครงงาน</label>
          {select}
          {paging}
        </div>
      )}
      {selectedProject && renderProject(selected, selectedProject)}
    </div>
  )
}
