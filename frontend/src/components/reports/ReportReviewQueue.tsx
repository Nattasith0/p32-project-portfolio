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
}

function responseStatus(error: unknown) {
  return error instanceof ReportReviewApiError || error instanceof AuthApiError ? error.status : null
}

export default function ReportReviewQueue<T extends ReviewReport>({
  title, description, roleLabel, emptyMessage, loadPage, renderReport, renderRoundActions, initialRound = 1,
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

  return (
    <section aria-labelledby="report-queue-title">
      <PageHead id="report-queue-title" title={title}><p>{description}</p></PageHead>
      <div className={styles.stack}>
      <Split list={(
        <>
          {error !== 'unauthenticated' && error !== 'forbidden' && (
            <div className={styles.queueBar}>
              <ReportRoundPicker roundNumber={roundNumber} onChange={(round) => {
                setRoundNumber(round)
                setSelectedId('')
                setNotice('')
                reloadQueue(null)
              }} />
              {(page || error === 'failed') && (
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
              )}
            </div>
          )}
          {page && page.reports.length > 0 && (
            <Picks label="รายงานในคิว" selected={selectedId} onSelect={(projectId) => {
              setSelectedId(projectId)
              setNotice('')
            }} items={page.reports.map((report) => ({ id: report.projectId, title: `${report.groupLabel} · รุ่น ${report.versionNumber}` }))} />
          )}
        </>
      )}>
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
      </Split>
      {error !== 'unauthenticated' && error !== 'forbidden' && renderRoundActions && <div>{renderRoundActions(roundNumber)}</div>}
      </div>
    </section>
  )
}
