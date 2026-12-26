import { useEffect, useId, useState } from 'react'
import { listCourseOfferings } from '../../api/courseAnnouncementsApi'
import type { ReportRound } from '../../api/reportRounds'
import styles from './ReportWorkspace.module.css'

type Offering = Awaited<ReturnType<typeof listCourseOfferings>>['offerings'][number]

export default function ReportSubmissionExport({ roundNumber }: { roundNumber: ReportRound }) {
  const id = useId()
  const [page, setPage] = useState<Awaited<ReturnType<typeof listCourseOfferings>> | null>(null)
  const [offerings, setOfferings] = useState<Offering[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [cursor, setCursor] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    listCourseOfferings(cursor, controller.signal).then((result) => {
      if (controller.signal.aborted) return
      const managed = result.offerings.filter(({ canManage }) => canManage)
      setOfferings((current) => [...current, ...managed])
      setSelectedId((current) => current || managed[0]?.offeringId || '')
      setPage(result)
      setLoading(false)
    }, () => {
      if (controller.signal.aborted) return
      setError(true)
      setLoading(false)
    })
    return () => controller.abort()
  }, [cursor, attempt])

  function loadMore(nextCursor: string | null) {
    setLoading(true)
    setError(false)
    setCursor(nextCursor)
    setAttempt((current) => current + 1)
  }

  const query = new URLSearchParams({ offeringId: selectedId, round: String(roundNumber) }).toString()
  const exportPath = '/api/v1/course-manager/reports/'

  return (
    <section className={styles.panel} aria-labelledby={id + '-title'}>
      <h2 id={id + '-title'}>ส่งออกและพิมพ์รายงาน</h2>
      <p>เลือกข้อมูลสำหรับรอบที่ {roundNumber} ไฟล์ XLSX แสดงสถานะทุกกลุ่ม ส่วน PDF และหน้าพิมพ์แสดงสรุปของกลุ่มที่มีรายงานรับรองแล้ว</p>
      {offerings.length > 0 && (
        <div className={styles.projectPicker}>
          <label htmlFor={id}>รายวิชาและภาคเรียน</label>
          <select id={id} value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
            {offerings.map((offering) => (
              <option key={offering.offeringId} value={offering.offeringId}>
                {offering.courseCode} · เทอม {offering.termCode}/{offering.academicYear}
              </option>
            ))}
          </select>
        </div>
      )}
      {loading && <p role="status">กำลังโหลดรายวิชา…</p>}
      {error && <p role="alert">โหลดรายวิชาไม่สำเร็จ</p>}
      {!loading && !error && page && !page.nextCursor && offerings.length === 0 && <p>ไม่มีรายวิชาที่คุณรับผิดชอบ</p>}
      <div className={`${styles.actions} ${styles.exportActions}`}>
        {selectedId && (
          <>
            <a href={exportPath + 'submission-status.xlsx?' + query}
              className={styles.secondaryButton} download>ดาวน์โหลด XLSX</a>
            <a href={exportPath + 'progress-summary.pdf?' + query}
              className={styles.secondaryButton} download>ดาวน์โหลด PDF สรุปความก้าวหน้า</a>
            <a href={exportPath + 'progress-summary/print?' + query}
              className={styles.secondaryButton} target="_blank" rel="noreferrer">เปิดหน้าพิมพ์</a>
          </>
        )}
        {error && <button type="button" className={styles.secondaryButton} onClick={() => loadMore(cursor)}>โหลดใหม่</button>}
        {!loading && !error && page?.nextCursor && (
          <button type="button" className={styles.secondaryButton} onClick={() => loadMore(page.nextCursor)}>โหลดรายวิชาเพิ่มเติม</button>
        )}
      </div>
    </section>
  )
}
