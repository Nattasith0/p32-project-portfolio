'use client'

import Link from 'next/link'
import { useCallback, useEffect, useId, useState } from 'react'
import type { ReactNode } from 'react'
import { listAdvisorReports } from '../../api/advisorReportApi'
import { listCourseManagerReports } from '../../api/courseManagerReportApi'
import { listStudentReportHistory, listStudentReportProjects, StudentReportApiError } from '../../api/studentReportApi'
import { ReportReviewApiError } from '../../api/reportReviewApi'
import type { ReviewReport } from '../../api/reportReviewApi'
import type { ReportMenuItem } from '../../api/reportMenuApi'
import type { ReportRound } from '../../api/reportRounds'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import AppIcon from '../ui/AppIcon'
import type { IconName } from '../ui/AppIcon'
import ReportRoundPicker from './ReportRoundPicker'
import { reportDeadlineDate, studentReportStatusLabels } from './reportDisplay'
import styles from './ReportDashboard.module.css'

type Result<T> = { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error'; message: string }
type ProjectPage = Awaited<ReturnType<typeof listStudentReportProjects>>
type ReviewPreview = { reports: ReviewReport[]; nextCursor: string | null }
const maxPreview = 3

function useReportSummary<T>(load: (signal: AbortSignal) => Promise<T>): Result<T> {
  const [result, setResult] = useState<Result<T>>({ status: 'loading' })
  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal).then(
      (data) => { if (!controller.signal.aborted) setResult({ status: 'ready', data }) },
      (error: unknown) => {
        if (controller.signal.aborted) return
        const status = error instanceof StudentReportApiError || error instanceof ReportReviewApiError ? error.status : null
        const message = status === 401 ? 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
          : status === 403 ? 'บัญชีนี้ไม่มีสิทธิ์ดูข้อมูลส่วนนี้' : 'โหลดข้อมูลรายงานไม่สำเร็จ'
        setResult({ status: 'error', message })
      },
    )
    return () => controller.abort()
  }, [load])
  return result
}

function SummaryContent<T>({ result, children }: {
  result: Result<T>
  children: (data: T) => ReactNode
}) {
  if (result.status === 'loading') return <p role="status" className={styles.muted}>กำลังโหลดข้อมูล…</p>
  if (result.status === 'error') return <><p role="alert" className={styles.error}>{result.message}</p><SessionExpiredLink message={result.message} /></>
  return children(result.data)
}

function DashboardCard({ title, icon, href, linkLabel, children }: {
  title: string; icon: IconName; href: string; linkLabel: string; children: ReactNode
}) {
  const titleId = useId()
  return (
    <section className={styles.card} aria-labelledby={titleId}>
      <div className={styles.cardHeader}>
        <span className={styles.icon} aria-hidden="true"><AppIcon name={icon} /></span>
        <h3 id={titleId}>{title}</h3>
      </div>
      <div className={styles.cardBody}>{children}</div>
      <Link className={styles.link} href={href}>{linkLabel} <span aria-hidden="true">→</span></Link>
    </section>
  )
}

async function loadProjects(signal: AbortSignal) {
  return listStudentReportProjects(null, signal)
}

function StudentRound({ projectId, round }: { projectId: string; round: ReportRound }) {
  const load = useCallback((signal: AbortSignal) => listStudentReportHistory(projectId, round, null, signal), [projectId, round])
  const result = useReportSummary(load)
  return (
    <SummaryContent result={result}>
      {({ dueOn, versions }) => {
        const latest = versions[0]
        return (
          <dl className={styles.facts}>
            <div><dt>สถานะล่าสุด</dt><dd>{latest ? studentReportStatusLabels[latest.status] : 'ยังไม่ได้ส่งรายงาน'}</dd></div>
            <div><dt>กำหนดส่ง</dt><dd>{dueOn
              ? <time dateTime={dueOn}>{reportDeadlineDate.format(new Date(dueOn))}</time>
              : 'ยังไม่กำหนดวันส่ง'}</dd></div>
            {latest && <div><dt>ฉบับล่าสุด</dt><dd>รุ่น {latest.versionNumber}</dd></div>}
          </dl>
        )
      }}
    </SummaryContent>
  )
}

function StudentProjects({ page, round }: { page: ProjectPage; round: ReportRound }) {
  const [selectedId, setSelectedId] = useState(page.projects[0]?.projectId ?? '')
  const pickerId = useId()
  const project = page.projects.find(({ projectId }) => projectId === selectedId)
  if (!project) return <p className={styles.muted}>ยังไม่มีโครงงานที่คุณเข้าถึงได้</p>

  return (
    <>
      {page.projects.length > 1 ? (
        <div className={styles.projectPicker}>
          <label htmlFor={pickerId}>โครงงาน</label>
          <select id={pickerId} value={selectedId} onChange={(event) => setSelectedId(event.currentTarget.value)}>
            {page.projects.map(({ projectId, groupLabel, courseCode, termCode, academicYear }) => (
              <option key={projectId} value={projectId}>{groupLabel} · {courseCode} · เทอม {termCode}/{academicYear}</option>
            ))}
          </select>
        </div>
      ) : <p className={styles.projectName}>{project.groupLabel} <span>{project.courseCode}</span></p>}
      <StudentRound key={[project.projectId, round].join(':')} projectId={project.projectId} round={round} />
      {page.nextCursor !== null && <p className={styles.muted}>เลือกโครงงานเพิ่มเติมได้ที่หน้าส่งรายงาน</p>}
    </>
  )
}

function StudentSummary({ round }: { round: ReportRound }) {
  const result = useReportSummary(loadProjects)
  return (
    <DashboardCard title="รายงานของฉัน" icon="reports" href="/student/reports" linkLabel="ไปหน้าส่งรายงาน">
      <SummaryContent result={result}>{(page) => <StudentProjects page={page} round={round} />}</SummaryContent>
    </DashboardCard>
  )
}

function ReviewSummary({ manager, round }: { manager: boolean; round: ReportRound }) {
  const load = useCallback(async (signal: AbortSignal): Promise<ReviewPreview> => {
    if (!manager) return listAdvisorReports(null, signal, round)
    const page = await listCourseManagerReports(null, signal, round)
    return { ...page, reports: page.reports.filter(({ reviewedAt }) => reviewedAt === null) }
  }, [manager, round])
  const result = useReportSummary(load)
  return (
    <DashboardCard title={manager ? 'คิวผู้ดูแลรายวิชา' : 'คิวที่ปรึกษา'} icon={manager ? 'team' : 'graduation'}
      href={manager ? '/course-manager/reports' : '/advisor/reports'}
      linkLabel={manager ? 'เปิดคิวผู้ดูแลรายวิชา' : 'เปิดคิวที่ปรึกษา'}>
      <SummaryContent result={result}>
        {({ reports, nextCursor }) => (
          <>
            {reports.length === 0 ? (
              <p className={styles.muted}>{nextCursor
                ? 'หน้าที่โหลดไม่มีรายงานรอตรวจ ดูคิวเต็มเพื่อค้นรายการเพิ่มเติม'
                : 'ไม่มีรายงานรอตรวจในรอบนี้'}</p>
            ) : (
              <ul className={styles.queue}>
                {reports.slice(0, maxPreview).map(({ projectId, groupLabel, versionNumber }) => (
                  <li key={projectId}><strong>{groupLabel}</strong><span>รุ่น {versionNumber}</span></li>
                ))}
              </ul>
            )}
            {reports.length > 0 && (reports.length > maxPreview || nextCursor !== null) &&
              <p className={styles.muted}>ดูรายการเพิ่มเติมในคิวเต็ม</p>}
          </>
        )}
      </SummaryContent>
    </DashboardCard>
  )
}

export default function ReportDashboard({ items }: { items: readonly ReportMenuItem[] }) {
  const [round, setRound] = useState<ReportRound>(1)
  const [refresh, setRefresh] = useState(0)
  const student = items.includes('student-report')
  const advisor = items.includes('advisor-review')
  const manager = items.includes('course-manager-review')
  if (!student && !advisor && !manager) return null

  return (
    <section className={styles.dashboard} aria-labelledby="report-dashboard-title">
      <div className={styles.header}>
        <h2 id="report-dashboard-title">สรุปรายงานโครงงาน</h2>
        <div className={styles.controls}>
          <ReportRoundPicker roundNumber={round} onChange={setRound} />
          <button className={styles.refresh} type="button" onClick={() => setRefresh((value) => value + 1)}>อัปเดตข้อมูล</button>
        </div>
      </div>
      <div className={styles.cards}>
        {student && <StudentSummary key={refresh} round={round} />}
        {advisor && <ReviewSummary key={'advisor-' + round + '-' + refresh} manager={false} round={round} />}
        {manager && <ReviewSummary key={'manager-' + round + '-' + refresh} manager round={round} />}
      </div>
    </section>
  )
}
