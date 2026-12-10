'use client'

import { useEffect, useState } from 'react'
import { CourseScheduleError, getCourseCalendarMonth } from '../../api/courseScheduleApi'
import styles from './CourseAnnouncements.module.css'

const weekdayLabels = ['จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.', 'อา.']
const weekdayNames = ['วันจันทร์', 'วันอังคาร', 'วันพุธ', 'วันพฤหัสบดี', 'วันศุกร์', 'วันเสาร์', 'วันอาทิตย์']
const monthLabel = new Intl.DateTimeFormat('th-TH', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const dateLabel = new Intl.DateTimeFormat('th-TH', { dateStyle: 'long', timeZone: 'UTC' })

type CalendarPage = Awaited<ReturnType<typeof getCourseCalendarMonth>>

function isoMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 7)
}

export default function CourseCalendarMonth({ offeringId, today }: { offeringId: string; today: string }) {
  const [month, setMonth] = useState(today.slice(0, 7))
  const [day, setDay] = useState<string | null>(today)
  const [after, setAfter] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [page, setPage] = useState<CalendarPage | null>(null)
  const [failed, setFailed] = useState<'session' | 'load' | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    getCourseCalendarMonth(offeringId, month, day, after, controller.signal).then(
      (result) => { if (!controller.signal.aborted) setPage(result) },
      (error: unknown) => {
        if (!controller.signal.aborted) setFailed(error instanceof CourseScheduleError && error.status === 401 ? 'session' : 'load')
      },
    )
    return () => controller.abort()
  }, [offeringId, month, day, after, attempt])

  const first = new Date(month + '-01T00:00:00Z')
  const year = first.getUTCFullYear()
  const index = first.getUTCMonth()
  const offset = (first.getUTCDay() + 6) % 7
  const length = new Date(Date.UTC(year, index + 1, 0)).getUTCDate()
  const counts = new Map(page?.days.map((item) => [item.date, item.count]))

  function load(nextMonth: string, selected: string | null, cursor: string | null = null) {
    setPage(null)
    setFailed(null)
    setMonth(nextMonth)
    setDay(selected)
    setAfter(cursor)
    setAttempt((current) => current + 1)
  }

  return (
    <div className={styles.calendar} aria-label="ปฏิทินรายเดือน">
      <header className={styles.calendarToolbar}>
        <button type="button" className={styles.scheduleToggle} aria-label="เดือนก่อนหน้า" disabled={month <= '2000-01'}
          onClick={() => load(isoMonth(year, index - 1), null)}>‹</button>
        <h3 aria-live="polite">{monthLabel.format(first)}</h3>
        <button type="button" className={styles.scheduleToggle} aria-label="เดือนถัดไป" disabled={month >= '2199-12'}
          onClick={() => load(isoMonth(year, index + 1), null)}>›</button>
      </header>
      <div className={styles.calendarGrid}>
        {weekdayLabels.map((label, index) => <abbr key={label} title={weekdayNames[index]}>{label}</abbr>)}
        {Array.from({ length: offset }, (_, index) => <span key={index} aria-hidden="true" />)}
        {Array.from({ length }, (_, index) => {
          const date = month + '-' + String(index + 1).padStart(2, '0')
          const count = counts.get(date)
          return (
            <button key={date} type="button" aria-pressed={date === day} aria-current={date === today ? 'date' : undefined}
              aria-label={dateLabel.format(new Date(date + 'T00:00:00Z')) + (count ? ` มี ${count} กำหนดการ` : '')}
              onClick={() => load(month, date)}>
              {index + 1}
              {count !== undefined && <span className={styles.calendarDot} aria-hidden="true" />}
            </button>
          )
        })}
      </div>
      {failed === 'session' && <p role="alert">เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง <a href="/">เข้าสู่ระบบ</a></p>}
      {failed === 'load' && <p role="alert">โหลดปฏิทินไม่สำเร็จ <button type="button" className={styles.scheduleToggle}
        onClick={() => load(month, day, after)}>โหลดใหม่</button></p>}
      {!page && !failed && <p role="status">กำลังโหลดปฏิทิน…</p>}
      {page && (day ? (
        <section aria-label="กำหนดการของวันที่เลือก">
          <h4>{dateLabel.format(new Date(day + 'T00:00:00Z'))}</h4>
          {page.events.length === 0 ? <p>ไม่มีกำหนดการในวันนี้</p> : (
            <ul className={styles.calendarEvents}>
              {page.events.map((event) => (
                <li key={event.eventId}>
                  <strong>{event.title}</strong>
                  <p>{event.kind === 'deadline' ? 'กำหนดส่ง' : 'กิจกรรม'}{event.details && <> · {event.details}</>}</p>
                </li>
              ))}
            </ul>
          )}
          {after && <button type="button" className={styles.scheduleToggle} onClick={() => load(month, day)}>หน้าแรก</button>}
          {page.nextCursor && <button type="button" className={styles.scheduleToggle}
            onClick={() => load(month, day, page.nextCursor)}>ดูรายการถัดไป</button>}
        </section>
      ) : <p>เลือกวันที่เพื่อดูกำหนดการ</p>)}
    </div>
  )
}
