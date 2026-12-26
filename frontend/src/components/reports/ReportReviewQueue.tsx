'use client'

import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { AuthApiError } from '../../api/authApi'
import { ReportReviewApiError } from '../../api/reportReviewApi'
import type { ReportRound } from '../../api/reportRounds'
import ReportRoundPicker from './ReportRoundPicker'
import type { ReviewReport } from '../../api/reportReviewApi'
import styles from './ReportWorkspace.module.css'
import { PageHead, Picks, Split } from '../ui/Kit'

type QueuePage<T> = { reports: T[]; nextCursor: string | null }

type ReportReviewQueueProps<T extends ReviewReport> = {
  title: string
  description: string
  roleLabel: string
  emptyMessage: string
  loadPage: (after: string | null, signal: AbortSignal, roundNumber: ReportRound) => Promise<QueuePage<T>>
  renderReport: (report: T, onSaved: (notice: string) => void) => ReactNode
  renderRoundActions?: (roundNumber: ReportRound) => ReactNode
  initialRound?: ReportRound
  // tabs: กลุ่มเป็นแท็บเหนือเอกสาร ใช้เมื่อหน้าต้องการพื้นที่อ่านเต็มความกว้าง
  layout?: 'list' | 'tabs'
}

function responseStatus(error: unknown) {
  return error instanceof ReportReviewApiError || error instanceof AuthApiError ? error.status : null
}

export default function ReportReviewQueue<T extends ReviewReport>({
  title, description, roleLabel, emptyMessage, loadPage, renderReport, renderRoundActions, initialRound = 1, layout = 'list',
}: ReportReviewQueueProps<T>) {
  const [page, setPage] = useState<QueuePage<T> | null>(null)
  const [after, setAfter] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState('')
  const [roundNumber, setRoundNumber] = useState<ReportRound>(initialRound)
  const [error, setError] = useState<'unauthenticated' | 'forbidden' | 'failed' | null>(null)
  const [notice, setNotice] = useState('')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    loadPage(after, controller.signal, roundNumber).then(
      (result) => {
        if (controller.signal.aborted) return
        setPage(result)
        setSelectedId((current) => result.reports.some(({ projectId }) => projectId === current)
          ? current
          : result.reports[0]?.projectId ?? '')
      },
      (error: unknown) => {
        if (controller.signal.aborted) return
        const status = responseStatus(error)
        setError(status === 401 ? 'unauthenticated' : status === 403 ? 'forbidden' : 'failed')
      },
    )
    return () => controller.abort()
  }, [after, loadPage, revision, roundNumber])

  function reloadQueue(cursor = after) {
    setPage(null)
    setError(null)
    setAfter(cursor)
    setRevision((value) => value + 1)
  }

  const selected = page?.reports.find(({ projectId }) => projectId === selectedId)

  const changeRound = (round: ReportRound) => {
    setRoundNumber(round)
    setSelectedId('')
    setNotice('')
    reloadQueue(null)
  }
  const select = (projectId: string) => { setSelectedId(projectId); setNotice('') }
  const usable = error !== 'unauthenticated' && error !== 'forbidden'
  const controls = (page || error === 'failed') && (
    <div className={styles.actions}>
      <button type="button" className={styles.secondaryButton} onClick={() => reloadQueue()}>โหลดคิวล่าสุด</button>
      {after !== null && (
        <button type="button" className={styles.secondaryButton} onClick={() => reloadQueue(null)}>กลับหน้าแรก</button>
      )}
      {page && page.nextCursor !== null && (
        <button type="button" className={styles.secondaryButton} onClick={() => reloadQueue(page.nextCursor)}>
          คิวหน้าถัดไป
        </button>
      )}
    </div>
  )
  const content = (
    <>
      {notice && <p role="status">{notice}</p>}
      {error === 'unauthenticated' && <p>กรุณา<a href="/">เข้าสู่ระบบ</a>ด้วยบัญชี{roleLabel}</p>}
      {error === 'forbidden' && <p role="alert">หน้านี้สำหรับบัญชี{roleLabel}</p>}
      {error === 'failed' && <p role="alert">โหลดคิวรายงานไม่สำเร็จ</p>}
      {!page && !error && <p role="status">กำลังโหลดคิวรายงาน…</p>}
      {page && page.reports.length === 0 && <p>{emptyMessage}</p>}
      {selected && renderReport(selected, (message) => {
        setNotice(message)
        reloadQueue()
      })}
    </>
  )
  const actions = usable && renderRoundActions && <div>{renderRoundActions(roundNumber)}</div>

  if (layout === 'tabs') return (
    <section aria-labelledby="report-queue-title">
      <header className={styles.queueHead}>
        <h1 id="report-queue-title">{title}รอบ {roundNumber}</h1>
        {/* บอกจำนวนเมื่อโหลดครบทั้งคิวเท่านั้น หน้าเดียวจากหลายหน้าไม่ใช่จำนวนจริง */}
        {page && after === null && page.nextCursor === null && page.reports.length > 0 && <p>รอตรวจ {page.reports.length} กลุ่ม</p>}
        {usable && (
          <details className={styles.switcher}>
            <summary>เปลี่ยนรอบ</summary>
            <ReportRoundPicker roundNumber={roundNumber} onChange={changeRound} />
            {controls}
          </details>
        )}
        {page && page.reports.length > 0 && (
          <div className={styles.groupTabs} role="group" aria-label="รายงานในคิว">
            {page.reports.map((report) => (
              <button key={report.projectId} type="button" data-value={report.projectId} title={report.groupLabel}
                aria-pressed={report.projectId === selectedId} onClick={() => select(report.projectId)}>{report.groupLabel}</button>
            ))}
          </div>
        )}
      </header>
      <div className={styles.tabContent}>{content}</div>
      {actions}
    </section>
  )

  return (
    <section aria-labelledby="report-queue-title">
      <PageHead id="report-queue-title" title={title}><p>{description}</p></PageHead>
      <div className={styles.stack}>
      <Split list={(
        <>
          {usable && (
            <div className={styles.queueBar}>
              <ReportRoundPicker roundNumber={roundNumber} onChange={changeRound} />
              {controls}
            </div>
          )}
          {page && page.reports.length > 0 && (
            <Picks label="รายงานในคิว" selected={selectedId} onSelect={select}
              items={page.reports.map((report) => ({ id: report.projectId, title: report.groupLabel, note: `รุ่น ${report.versionNumber}` }))} />
          )}
        </>
      )}>{content}</Split>
      {actions}
      </div>
    </section>
  )
}
