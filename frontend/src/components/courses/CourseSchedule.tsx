'use client'

import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { AuthApiError } from '../../api/authApi'
import { CourseScheduleError, isScheduleDate, listCourseSchedule, writeCourseSchedule } from '../../api/courseScheduleApi'
import { isReportRound, REPORT_ROUNDS } from '../../api/reportRounds'
import type { ScheduleEvent, ScheduleKind, ScheduleView } from '../../api/courseScheduleApi'
import styles from '../reports/ReportWorkspace.module.css'
import courseStyles from './CourseAnnouncements.module.css'
import CourseCalendarMonth from './CourseCalendarMonth'

type Page = Awaited<ReturnType<typeof listCourseSchedule>>
type Editor = { action: 'create' } | { action: 'edit' | 'cancel'; event: ScheduleEvent }

const day = new Intl.DateTimeFormat('th-TH', { day: 'numeric', timeZone: 'UTC' })
const month = new Intl.DateTimeFormat('th-TH', { month: 'short', timeZone: 'UTC' })
const fullDate = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeZone: 'UTC' })

function dateValue(date: string) {
  return new Date(date + 'T00:00:00Z')
}

function difference(from: string, to: string) {
  return (dateValue(to).getTime() - dateValue(from).getTime()) / 86400000
}

function eventStatus(event: ScheduleEvent, today: string) {
  if (event.cancelled) return 'ยกเลิกแล้ว'
  const untilStart = difference(today, event.startsOn)
  const untilEnd = difference(today, event.endsOn ?? event.startsOn)
  if (untilEnd < 0) return 'ผ่านแล้ว'
  if (event.kind === 'deadline') return untilStart === 0 ? 'ครบกำหนดวันนี้' : `ครบกำหนดใน ${untilStart} วัน`
  if (untilStart > 0) return `เริ่มใน ${untilStart} วัน`
  if (untilEnd > 0) return `สิ้นสุดใน ${untilEnd} วัน`
  return event.endsOn ? 'สิ้นสุดวันนี้' : 'วันนี้'
}

function statusOf(error: unknown) {
  return error instanceof CourseScheduleError || error instanceof AuthApiError ? error.status : null
}

function errorMessage(error: unknown) {
  if (error instanceof CourseScheduleError && error.code === 'COURSE_REPORT_DEADLINE_EXISTS') {
    return 'รอบนี้มีกำหนดส่งอยู่แล้ว กรุณาแก้ไขรายการเดิม'
  }
  switch (statusOf(error)) {
    case 400: return 'กรุณาตรวจหัวข้อ รายละเอียด และวันที่ของกำหนดการ'
    case 401: return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
    case 403:
    case 404: return 'ไม่พบกำหนดการที่คุณเข้าถึงได้ หรือสิทธิ์รายวิชาเปลี่ยนไป'
    case 409: return 'กำหนดการเปลี่ยนแปลงแล้ว กรุณาโหลดรายการล่าสุด'
    default: return 'ดำเนินการไม่สำเร็จ กรุณาลองใหม่'
  }
}

function ScheduleForm({ editor, saving, onSubmit, onClose }: {
  editor: Editor
  saving: boolean
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onClose: () => void
}) {
  const existing = editor.action === 'create' ? undefined : editor.event
  const [kind, setKind] = useState<ScheduleKind>(existing?.kind ?? 'event')
  const form = useRef<HTMLFormElement>(null)

  useEffect(() => { form.current?.querySelector<HTMLElement>('select, button')?.focus() }, [])

  return (
    <form ref={form} className={`${styles.form} ${courseStyles.editor}`} onSubmit={onSubmit}>
      {editor.action === 'cancel' ? (
        <p>ยืนยันยกเลิก <strong>{editor.event.title}</strong> รายการจะถูกซ่อนจากผู้ติดตามรายวิชา</p>
      ) : (
        <>
          <h3>{editor.action === 'create' ? 'เพิ่มกำหนดการ' : 'แก้ไขกำหนดการ'}</h3>
          <label htmlFor="schedule-kind">ประเภท</label>
          <select className={courseStyles.titleInput} id="schedule-kind" name="kind" value={kind}
            onChange={(event) => setKind(event.target.value === 'deadline' ? 'deadline' : 'event')} disabled={saving}>
            <option value="event">กิจกรรม</option>
            <option value="deadline">กำหนดส่ง</option>
          </select>
          {kind === 'deadline' && (
            <>
              <label htmlFor="schedule-report-round">ผูกกับรอบรายงาน (ถ้ามี)</label>
              <select className={courseStyles.titleInput} id="schedule-report-round" name="reportRound"
                defaultValue={existing?.reportRound ?? ''} disabled={saving}>
                <option value="">กำหนดส่งทั่วไป</option>
                {REPORT_ROUNDS.map((round) => <option key={round} value={round}>รายงานรอบที่ {round}</option>)}
              </select>
            </>
          )}
          <label htmlFor="schedule-event-title">หัวข้อ</label>
          <input className={courseStyles.titleInput} id="schedule-event-title" name="title" maxLength={240}
            defaultValue={existing?.title ?? ''} required disabled={saving} />
          <label htmlFor="schedule-start">{kind === 'deadline' ? 'วันครบกำหนดส่ง' : 'วันเริ่มกิจกรรม'}</label>
          <input className={courseStyles.titleInput} id="schedule-start" name="startsOn" type="date"
            min="2000-01-01" max="2199-12-31" defaultValue={existing?.startsOn ?? ''} required disabled={saving} />
          {kind === 'event' && (
            <>
              <label htmlFor="schedule-end">วันสิ้นสุด (ถ้ามี)</label>
              <input className={courseStyles.titleInput} id="schedule-end" name="endsOn" type="date"
                min="2000-01-01" max="2199-12-31" defaultValue={existing?.endsOn ?? ''} disabled={saving} />
            </>
          )}
          <label htmlFor="schedule-details">รายละเอียด (ถ้ามี)</label>
          <textarea id="schedule-details" name="details" rows={3} maxLength={1000}
            defaultValue={existing?.details ?? ''} disabled={saving} />
        </>
      )}
      <div className={styles.actions}>
        <button type="submit" className={styles.primaryButton} disabled={saving}>
          {saving ? 'กำลังบันทึก…' : editor.action === 'cancel' ? 'ยืนยันยกเลิกกำหนดการ' : 'บันทึกกำหนดการ'}
        </button>
        <button type="button" className={styles.secondaryButton} disabled={saving} onClick={onClose}>กลับ</button>
      </div>
    </form>
  )
}

export default function CourseSchedule({ offeringId, readOnly = false, calendarFirst = false }: {
  offeringId: string
  readOnly?: boolean
  calendarFirst?: boolean
}) {
  const [page, setPage] = useState<Page | null>(null)
  const [view, setView] = useState<ScheduleView>('upcoming')
  const [calendarOpen, setCalendarOpen] = useState(calendarFirst)
  const [after, setAfter] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState<unknown>(null)
  const [notice, setNotice] = useState('')
  const [editor, setEditor] = useState<Editor | null>(null)
  const [saving, setSaving] = useState(false)
  const pending = useRef<AbortController | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    listCourseSchedule(offeringId, view, after, controller.signal).then(
      (result) => { if (!controller.signal.aborted) setPage(result) },
      (failure: unknown) => { if (!controller.signal.aborted) setError(failure) },
    )
    return () => controller.abort()
  }, [offeringId, view, after, attempt])

  useEffect(() => () => pending.current?.abort(), [])

  function load(nextView: ScheduleView, cursor: string | null = null) {
    setPage(null)
    setError(null)
    setEditor(null)
    setView(nextView)
    setAfter(cursor)
    setAttempt((current) => current + 1)
  }

  function open(next: Editor) {
    setError(null)
    setNotice('')
    setEditor(next)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (readOnly || !editor || !page?.canManage || pending.current) return

    let change: Parameters<typeof writeCourseSchedule>[1]
    if (editor.action === 'cancel') {
      change = { action: 'cancel', event: editor.event }
    } else {
      const data = new FormData(event.currentTarget)
      const kind = data.get('kind') === 'deadline' ? 'deadline' : 'event'
      const startsOn = data.get('startsOn')
      const endsOn = data.get('endsOn') || null
      const title = String(data.get('title') ?? '').trim()
      const details = String(data.get('details') ?? '').trim() || null
      if (!title || [...title].length > 120 || (details && [...details].length > 500) ||
          !isScheduleDate(startsOn) || (endsOn !== null && (!isScheduleDate(endsOn) || endsOn <= startsOn))) {
        setError(new CourseScheduleError(400))
        return
      }
      const round = Number(data.get('reportRound'))
      const reportRound = kind === 'deadline' && isReportRound(round) ? round : null
      const input = { kind, title, details, startsOn, endsOn, reportRound } as const
      change = editor.action === 'create' ? { action: 'create', input } : { action: 'edit', event: editor.event, input }
    }

    const controller = new AbortController()
    pending.current = controller
    setSaving(true)
    setError(null)
    setNotice('')
    try {
      await writeCourseSchedule(offeringId, change, controller.signal)
      if (controller.signal.aborted) return
      setNotice(editor.action === 'cancel' ? 'ยกเลิกกำหนดการแล้ว' : 'บันทึกกำหนดการแล้ว')
      setCalendarOpen(false)
      load('all')
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure)
    } finally {
      if (!controller.signal.aborted) {
        pending.current = null
        setSaving(false)
      }
    }
  }

  const entries = view === 'upcoming' ? page?.events.slice(0, 6) : page?.events
  const canManage = !readOnly && page?.canManage === true

  return (
    <section className={courseStyles.schedule} aria-labelledby="course-schedule-title">
      <header className={courseStyles.sectionHeader}>
        <h2 id="course-schedule-title">{view === 'upcoming' ? 'กำหนดการที่กำลังจะมาถึง' : 'กำหนดการทั้งหมด'}</h2>
        {page && (
          <div className={courseStyles.scheduleLinks}>
            <button className={courseStyles.scheduleToggle} type="button" aria-expanded={calendarOpen} disabled={saving}
              onClick={() => setCalendarOpen((open) => !open)}>
              {calendarOpen ? 'ซ่อนปฏิทิน' : 'ดูปฏิทิน'}
            </button>
            <button className={courseStyles.scheduleToggle} type="button" disabled={saving}
              onClick={() => load(view === 'upcoming' ? 'all' : 'upcoming')}>
              {view === 'upcoming' ? 'ดูทั้งหมด →' : 'ดูกำหนดการใกล้ถึง'}
            </button>
          </div>
        )}
      </header>
      {calendarOpen && page && <CourseCalendarMonth offeringId={offeringId} today={page.today} />}
      {canManage && !editor && (
        <div className={courseStyles.toolbar}>
          <button className={styles.primaryButton} type="button" onClick={() => open({ action: 'create' })}>เพิ่มกำหนดการ</button>
        </div>
      )}
      {notice && <p role="status">{notice}</p>}
      {error != null && (
        <p role="alert" className={styles.error}>{errorMessage(error)}{' '}
          {statusOf(error) === 401 ? <a href="/">เข้าสู่ระบบ</a> :
            <button className={courseStyles.scheduleToggle} type="button" disabled={saving}
              onClick={() => load(view)}>โหลดล่าสุด</button>}
        </p>
      )}
      {!page && error == null && <p role="status">กำลังโหลดกำหนดการ…</p>}
      {canManage && editor && (
        <ScheduleForm editor={editor} saving={saving} onSubmit={save} onClose={() => setEditor(null)} />
      )}
      {entries?.length === 0 && (
        <div className={courseStyles.scheduleState}>
          <strong>{view === 'upcoming' ? 'ยังไม่มีกำหนดการที่กำลังจะมาถึง' : 'ไม่พบกำหนดการในหน้านี้'}</strong>
          <p>กำหนดการของรายวิชาและภาคเรียนที่เลือกจะแสดงในส่วนนี้</p>
        </div>
      )}
      {page && entries && entries.length > 0 && (
        <ol className={courseStyles.scheduleList}>
          {entries.map((entry) => (
            <li key={entry.eventId} className={courseStyles.scheduleItem}>
              <time className={courseStyles.dateTile} data-kind={entry.kind} dateTime={entry.startsOn}>
                <strong>{day.format(dateValue(entry.startsOn))}</strong>
                {month.format(dateValue(entry.startsOn))}
              </time>
              <div>
                <h3>{entry.title}</h3>
                <p className={courseStyles.eventStatus}>
                  {entry.kind === 'deadline' ? 'กำหนดส่ง' : 'กิจกรรม'}
                  {entry.reportRound && ` · รายงานรอบ ${entry.reportRound}`} · {eventStatus(entry, page.today)}
                </p>
                <p className={courseStyles.eventDate}>
                  <time dateTime={entry.startsOn}>{fullDate.format(dateValue(entry.startsOn))}</time>
                  {entry.endsOn && <> – <time dateTime={entry.endsOn}>{fullDate.format(dateValue(entry.endsOn))}</time></>}
                </p>
                {entry.details && <p className={styles.feedback}>{entry.details}</p>}
                {canManage && !entry.cancelled && (
                  <div className={styles.actions}>
                    <button className={courseStyles.scheduleToggle} type="button" disabled={editor !== null}
                      onClick={() => open({ action: 'edit', event: entry })}>แก้ไข</button>
                    <button className={courseStyles.scheduleToggle} type="button" disabled={editor !== null}
                      onClick={() => open({ action: 'cancel', event: entry })}>ยกเลิกกำหนดการ</button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      {view === 'all' && page && (after || page.nextCursor) && (
        <div className={styles.actions}>
          {after && <button className={styles.secondaryButton} type="button" disabled={saving} onClick={() => load('all')}>หน้าแรก</button>}
          {page.nextCursor && <button className={styles.secondaryButton} type="button" disabled={saving}
            onClick={() => load('all', page.nextCursor)}>หน้าถัดไป</button>}
        </div>
      )}
    </section>
  )
}
