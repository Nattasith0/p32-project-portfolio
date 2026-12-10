'use client'

import { useEffect, useState } from 'react'
import { CorrectionError, correctionErrorMessage, listAdvisorCorrections } from '../../api/examCorrectionApi'
import { ExamCorrectionContent } from './ExamCorrectionPanel'
import { listTheses, ThesisError, thesisErrorMessage } from '../../api/thesisReviewApi'
import { ThesisReviewContent } from './ThesisReviewPanel'
import { receiptStatusLabels } from '../../api/thesisReceiptApi'
import type { ReceiptStatus } from './ThesisReceiptPanel'
import styles from '../reports/ReportWorkspace.module.css'
import { PageHead, Picks, Split } from '../ui/Kit'

type CorrectionsQueue = Awaited<ReturnType<typeof listAdvisorCorrections>>
type ThesisQueue = Awaited<ReturnType<typeof listTheses>>
type Queue = { requests: (ThesisQueue['requests'][number] & { feedback?: CorrectionsQueue['requests'][number]['feedback'] })[]; nextCursor: string | null }

export default function AdvisorExamCorrectionsWorkspace({ mode = 'corrections' }: { mode?: 'corrections' | 'theses' | 'binding' }) {
  const isThesis = mode !== 'corrections'
  const area = mode === 'binding' ? 'course-manager' : 'advisor'
  const [queue, setQueue] = useState<Queue | null>(null)
  const [target, setTarget] = useState('')
  const [error, setError] = useState('')
  const [sessionExpired, setSessionExpired] = useState(false)
  const [page, setPage] = useState({ after: null as string | null })
  const [busy, setBusy] = useState(true)

  useEffect(() => {
    const controller = new AbortController()
    const result = isThesis ? listTheses(area, page.after, controller.signal) : listAdvisorCorrections(page.after, controller.signal)
    result.then(
      (result) => {
        if (!controller.signal.aborted) {
          setQueue((previous) => page.after && previous
            ? { requests: [...previous.requests, ...result.requests], nextCursor: result.nextCursor }
            : result)
        }
      },
      (failure) => {
        if (controller.signal.aborted) return
        setError(isThesis ? thesisErrorMessage(failure) : correctionErrorMessage(failure))
        const status = failure instanceof ThesisError || failure instanceof CorrectionError ? failure.status : null
        setSessionExpired(status === 401)
        // session หรือสิทธิ์เปลี่ยนระหว่างโหลดเพิ่ม ให้ล้างรายการเดิมที่เปิดไม่ได้แล้ว
        if (status === 401 || status === 403) { setQueue(null); setTarget('') }
      },
    ).finally(() => { if (!controller.signal.aborted) setBusy(false) })
    return () => controller.abort()
  }, [page, isThesis, area])

  function load(after: string | null) {
    setError('')
    setSessionExpired(false)
    setBusy(true)
    if (after === null) { setQueue(null); setTarget('') }
    setPage({ after })
  }

  const selected = queue?.requests.find(({ requestId }) => requestId === target)
  // ป้ายสถานะหลักฐานส่งเล่มในตัวเลือกตามผลที่เพิ่งโหลดของโครงงานนั้น ไม่ค้างค่าเดิมหลังตรวจรับ
  function showReceiptStatus(requestId: string, receiptStatus: ReceiptStatus) {
    setQueue((previous) => previous && {
      ...previous, requests: previous.requests.map((item) => item.requestId === requestId ? { ...item, receiptStatus } : item),
    })
  }
  const receiptText = (status: string | null | undefined) => status && Object.hasOwn(receiptStatusLabels, status)
    ? ' · ' + receiptStatusLabels[status as keyof typeof receiptStatusLabels] : ''
  return (
    <section aria-busy={busy}>
      <PageHead title={mode === 'binding' ? 'พิจารณาอนุมัติเข้าเล่ม' : isThesis ? 'ตรวจและรับรองเล่ม' : 'ตรวจฉบับแก้ไขหลังสอบ'}>
        <p>{mode === 'binding' ? 'เล่มที่ที่ปรึกษารับรองแล้ว และหลักฐานส่งเล่ม' : isThesis ? 'โครงงานที่คุณเป็นที่ปรึกษา' : 'การแก้ไขรายข้อของโครงงานที่คุณเป็นที่ปรึกษา'}</p>
      </PageHead>
      <button type="button" className={styles.secondaryButton} disabled={busy} onClick={() => load(null)}>โหลดรายการล่าสุด</button>
      {busy && <p role="status">กำลังโหลดโครงงาน…</p>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {sessionExpired && <a href="/">เข้าสู่ระบบอีกครั้ง</a>}
      {queue?.requests.length === 0 && <p>{mode === 'binding' ? 'ยังไม่มีเล่มที่ที่ปรึกษารับรองในรายวิชาที่คุณดูแล' : isThesis ? 'ยังไม่มีเล่มที่ส่งให้คุณตรวจ' : 'ยังไม่มีโครงงานที่ต้องแก้ไขหลังสอบ'}</p>}
      {!!queue?.requests.length && (
        <Split list={(
          <>
            <Picks label="โครงงาน" selected={target} onSelect={setTarget} items={queue.requests.map((item) => ({
              id: item.requestId,
              title: `${item.title} · ${item.groupLabel}`,
              note: `${item.courseCode} · เทอม ${item.termCode}/${item.academicYear}${receiptText(item.receiptStatus)}`,
            }))} />
            {queue.nextCursor && <div><button type="button" className={styles.secondaryButton} disabled={busy}
              onClick={() => load(queue.nextCursor)}>ดูโครงงานเพิ่มเติม</button></div>}
          </>
        )}>
          {!selected && <p className={styles.emptyState}>เลือกโครงงานจากรายการ</p>}
          {selected && (
            <section className={styles.panel}>
              <h2>{selected.title}</h2>
              {isThesis ? <ThesisReviewContent key={selected.requestId} area={area} requestId={selected.requestId}
                onReceiptStatus={(status) => showReceiptStatus(selected.requestId, status)} /> : (
                <>
                  <h3>ข้อเสนอแนะจากผลสอบ</h3>
                  <p className={styles.feedback}>{selected.feedback}</p>
                  <ExamCorrectionContent key={selected.requestId} area="advisor" requestId={selected.requestId} />
                </>
              )}
            </section>
          )}
        </Split>
      )}
    </section>
  )
}
