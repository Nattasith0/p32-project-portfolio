'use client'

import Link from 'next/link'
import Image from 'next/image'
import { useContext, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { AuthApiError } from '../../api/authApi'
import {
  announcementImageUrl, CourseAnnouncementsError, listCourseAnnouncements, listCourseOfferings, writeCourseAnnouncement,
} from '../../api/courseAnnouncementsApi'
import type { Announcement } from '../../api/courseAnnouncementsApi'
import AppIcon from '../ui/AppIcon'
import { WorkspaceRoleContext } from '../layout/workspaceRoleContext'
import CourseSchedule from './CourseSchedule'
import ReportWindowSettings from './ReportWindowSettings'
import CourseDocuments from './CourseDocuments'
import CourseFormDownloads from './CourseFormDownloads'
import styles from '../reports/ReportWorkspace.module.css'
import courseStyles from './CourseAnnouncements.module.css'
import FileDrop from '../ui/FileDrop'
import { PageHead } from '../ui/Kit'

type AnnouncementPage = Awaited<ReturnType<typeof listCourseAnnouncements>>
type OfferingPage = Awaited<ReturnType<typeof listCourseOfferings>>
type Editor = { action: 'publish' } | { action: 'edit' | 'archive'; announcement: Announcement }

const courseTime = new Intl.DateTimeFormat('th-TH', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok',
})

function requestStatus(error: unknown) {
  return error instanceof CourseAnnouncementsError || error instanceof AuthApiError ? error.status : null
}

function messageFor(error: unknown) {
  if (error instanceof CourseAnnouncementsError && error.code === 'INVALID_ANNOUNCEMENT_IMAGE') {
    return 'ไฟล์ภาพใช้ไม่ได้ กรุณาเลือก JPEG หรือ PNG และตรวจคำอธิบายภาพ'
  }
  switch (requestStatus(error)) {
    case 401: return 'กรุณาเข้าสู่ระบบอีกครั้ง'
    case 403:
    case 404: return 'ไม่พบข้อมูลรายวิชาที่เปิดให้คุณเข้าถึง'
    case 409: return 'ประกาศเปลี่ยนแปลงแล้ว กรุณาโหลดรายการล่าสุด'
    case 413: return 'รูปประกาศต้องมีขนาดไม่เกิน 3 MiB'
    case 422: return 'กรุณาเลือกรูป JPEG หรือ PNG ไม่เกิน 3 MiB และกรอกคำอธิบายภาพ 1–180 ตัวอักษร'
    default: return 'ดำเนินการไม่สำเร็จ กรุณาลองใหม่'
  }
}

function PageButtons({ after, nextCursor, onChange, disabled = false }: {
  after: string | null
  nextCursor: string | null
  onChange: (cursor: string | null) => void
  disabled?: boolean
}) {
  if (!after && !nextCursor) return null
  return (
    <div className={styles.actions}>
      {after && <button type="button" className={styles.secondaryButton} disabled={disabled} onClick={() => onChange(null)}>หน้าแรก</button>}
      {nextCursor && (
        <button type="button" className={styles.secondaryButton} disabled={disabled} onClick={() => onChange(nextCursor)}>หน้าถัดไป</button>
      )}
    </div>
  )
}

function AnnouncementDate({ announcement }: { announcement: Announcement }) {
  return (
    <p className={courseStyles.announcementDate}>
      เผยแพร่ <time dateTime={announcement.publishedAt}>{courseTime.format(new Date(announcement.publishedAt))}</time>
      {announcement.revision > 1 && (
        <> · อัปเดต <time dateTime={announcement.updatedAt}>{courseTime.format(new Date(announcement.updatedAt))}</time></>
      )}
    </p>
  )
}

function AnnouncementFeed({ offeringId, readOnly }: { offeringId: string; readOnly: boolean }) {
  const [page, setPage] = useState<AnnouncementPage | null>(null)
  const [after, setAfter] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState<unknown>(null)
  const [notice, setNotice] = useState('')
  const [editor, setEditor] = useState<Editor | null>(null)
  const [saving, setSaving] = useState(false)
  const [slide, setSlide] = useState(0)
  const [imageSelected, setImageSelected] = useState(false)
  const editorForm = useRef<HTMLFormElement>(null)
  const pendingWrite = useRef<AbortController | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    listCourseAnnouncements(offeringId, after, controller.signal).then(
      (result) => { if (!controller.signal.aborted) setPage(result) },
      (failure: unknown) => { if (!controller.signal.aborted) setError(failure) },
    )
    return () => controller.abort()
  }, [offeringId, after, attempt])

  useEffect(() => () => pendingWrite.current?.abort(), [])

  useEffect(() => {
    if (editor) editorForm.current?.querySelector<HTMLElement>('input, button')?.focus()
  }, [editor])

  const published = page?.announcements.filter((announcement) => !announcement.archived) ?? []
  const archived = page?.announcements.filter((announcement) => announcement.archived) ?? []
  const canManage = !readOnly && page?.canManage === true
  const current = published[slide]

  function load(cursor: string | null) {
    setPage(null)
    setError(null)
    setEditor(null)
    setImageSelected(false)
    setSlide(0)
    setAfter(cursor)
    setAttempt((value) => value + 1)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (readOnly || !editor || !page?.canManage || pendingWrite.current) return
    const data = new FormData(event.currentTarget)
    const upload = data.get('image')
    const image = upload instanceof File && upload.size > 0 ? upload : undefined
    const imageAlt = String(data.get('imageAlt') ?? '').trim()
    const removeImage = data.get('removeImage') === 'on'
    const input = {
      title: String(data.get('title') ?? '').trim(),
      content: String(data.get('content') ?? '').trim(),
      image, imageAlt, removeImage,
    }
    if (image && (!['image/jpeg', 'image/png'].includes(image.type) || image.size > 3 * 1024 * 1024 ||
        !imageAlt || [...imageAlt].length > 180 || removeImage)) {
      setError(new CourseAnnouncementsError(422))
      return
    }
    if (editor.action !== 'archive' && (!input.title || !input.content ||
        [...input.title].length > 120 || [...input.content].length > 3000)) {
      setError(new CourseAnnouncementsError(400))
      return
    }

    const controller = new AbortController()
    pendingWrite.current = controller
    setSaving(true)
    setError(null)
    setNotice('')
    try {
      const change = editor.action === 'publish' ? { action: editor.action, input } :
        editor.action === 'edit' ? { action: editor.action, announcement: editor.announcement, input } :
          { action: editor.action, announcement: editor.announcement }
      await writeCourseAnnouncement(offeringId, change, controller.signal)
      if (controller.signal.aborted) return
      setNotice(editor.action === 'archive' ? 'เก็บประกาศแล้ว' :
        editor.action === 'edit' ? 'บันทึกการแก้ไขแล้ว' : 'เผยแพร่ประกาศแล้ว')
      load(null)
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure)
    } finally {
      if (!controller.signal.aborted) {
        pendingWrite.current = null
        setSaving(false)
      }
    }
  }

  function openEditor(next: Editor) {
    setError(null)
    setNotice('')
    setImageSelected(false)
    setEditor(next)
  }

  return (
    <section className={courseStyles.feed} aria-labelledby="course-announcement-list-title">
      <header className={courseStyles.sectionHeader}>
        <h2 id="course-announcement-list-title">ประชาสัมพันธ์</h2>
        {published.length > 1 && (
          <div className={courseStyles.slideControls} role="group" aria-label="เลื่อนประกาศ">
            <span aria-label={`ประกาศที่ ${slide + 1} จาก ${published.length}`}>{slide + 1} / {published.length}</span>
            <button type="button" aria-label="ประกาศก่อนหน้า" disabled={slide === 0 || editor !== null}
              onClick={() => setSlide(slide - 1)}>
              <span aria-hidden="true">‹</span>
            </button>
            <button type="button" aria-label="ประกาศถัดไป" disabled={slide === published.length - 1 || editor !== null}
              onClick={() => setSlide(slide + 1)}>
              <span aria-hidden="true">›</span>
            </button>
          </div>
        )}
      </header>
      {notice && <p role="status">{notice}</p>}
      {error != null && (
        <p role="alert" className={styles.error}>
          {requestStatus(error) === 400 && !(error instanceof CourseAnnouncementsError && error.code === 'INVALID_ANNOUNCEMENT_IMAGE')
            ? 'กรุณากรอกหัวข้อ 1–120 ตัวอักษร และเนื้อหา 1–3,000 ตัวอักษร' : messageFor(error)}
          {requestStatus(error) === 401 && <> <a href="/">เข้าสู่ระบบ</a></>}
        </p>
      )}
      <div className={courseStyles.toolbar}>
        <button type="button" className={styles.secondaryButton} disabled={saving} onClick={() => load(null)}>โหลดล่าสุด</button>
        {canManage && !editor && (
          <button type="button" className={styles.primaryButton} onClick={() => openEditor({ action: 'publish' })}>สร้างประกาศ</button>
        )}
      </div>
      {!page && error == null && <p role="status">กำลังโหลดประกาศ…</p>}
      {canManage && editor && (
        <form ref={editorForm} className={`${styles.form} ${courseStyles.editor}`} onSubmit={save}>
          {editor.action === 'archive' ? (
            <p>ยืนยันเก็บประกาศ <strong>{editor.announcement.title}</strong> ประกาศจะซ่อนจากนักศึกษาและที่ปรึกษา</p>
          ) : (
            <>
              <h3>{editor.action === 'publish' ? 'ประกาศใหม่' : 'แก้ไขประกาศ'}</h3>
              <label htmlFor="course-announcement-title">หัวข้อ</label>
              <input
                className={courseStyles.titleInput} id="course-announcement-title" name="title"
                defaultValue={editor.action === 'edit' ? editor.announcement.title : ''}
                disabled={saving} maxLength={240} required
              />
              <label htmlFor="course-announcement-content">เนื้อหา</label>
              <textarea
                id="course-announcement-content" name="content" rows={5}
                defaultValue={editor.action === 'edit' ? editor.announcement.content : ''}
                disabled={saving} maxLength={6000} required
              />
              <label htmlFor="course-announcement-image">รูปประกาศ (ถ้ามี)</label>
              <FileDrop hint="เลือกไฟล์รูป JPEG หรือ PNG" id="course-announcement-image" name="image" accept="image/jpeg,image/png"
                aria-describedby="course-announcement-image-help" disabled={saving}
                onChange={(event) => setImageSelected(Boolean(event.target.files?.[0]))} />
              <small id="course-announcement-image-help">JPEG หรือ PNG สูงสุด 3 MiB</small>
              {imageSelected && (
                <>
                  <label htmlFor="course-announcement-image-alt">คำอธิบายภาพ</label>
                  <input className={courseStyles.titleInput} id="course-announcement-image-alt" name="imageAlt"
                    maxLength={360} required disabled={saving} />
                </>
              )}
              {editor.action === 'edit' && editor.announcement.imageAlt && !imageSelected && (
                <label className={styles.signatureConfirmation}>
                  <input type="checkbox" name="removeImage" disabled={saving} /> นำรูปปัจจุบันออก
                </label>
              )}
            </>
          )}
          <div className={styles.actions}>
            <button type="submit" className={styles.primaryButton} disabled={saving}>
              {saving ? 'กำลังบันทึก…' : editor.action === 'archive' ? 'ยืนยันเก็บประกาศ' :
                editor.action === 'publish' ? 'เผยแพร่ประกาศ' : 'บันทึกการแก้ไข'}
            </button>
            <button type="button" className={styles.secondaryButton} disabled={saving} onClick={() => setEditor(null)}>ยกเลิก</button>
          </div>
        </form>
      )}
      {page && !current && (
        <div className={courseStyles.emptyState}>
          <AppIcon name="reports" />
          <strong>ยังไม่มีประกาศที่เผยแพร่ในหน้านี้</strong>
          <p>เมื่อมีประกาศใหม่ คุณจะเห็นประกาศของรายวิชาที่เลือกที่นี่</p>
        </div>
      )}
      {current && (
        <article className={courseStyles.featured} aria-labelledby="featured-announcement-title">
          {current.imageAlt && (
            <div className={courseStyles.announcementImage}>
              <Image unoptimized fill src={announcementImageUrl(offeringId, current)} alt={current.imageAlt} />
            </div>
          )}
          <div className={courseStyles.featuredText} aria-live="polite" aria-atomic="true">
            <p className={courseStyles.badge}><AppIcon name="reports" /> ประกาศรายวิชา</p>
            <h3 id="featured-announcement-title" className={courseStyles.announcementTitle}>{current.title}</h3>
            <AnnouncementDate announcement={current} />
            <p className={courseStyles.announcementContent}>{current.content}</p>
          </div>
          {canManage && (
            <div className={styles.actions}>
              <button type="button" className={styles.secondaryButton} disabled={editor !== null}
                onClick={() => openEditor({ action: 'edit', announcement: current })}>แก้ไข</button>
              <button type="button" className={styles.secondaryButton} disabled={editor !== null}
                onClick={() => openEditor({ action: 'archive', announcement: current })}>เก็บประกาศ</button>
            </div>
          )}
        </article>
      )}
      {published.length > 1 && (
        <div className={courseStyles.slideDots} role="group" aria-label="เลือกประกาศ">
          {published.map((announcement, index) => (
            <button key={announcement.announcementId} type="button" aria-label={`แสดงประกาศที่ ${index + 1}`}
              aria-current={slide === index ? 'true' : undefined} disabled={editor !== null} onClick={() => setSlide(index)} />
          ))}
        </div>
      )}
      {canManage && archived.length > 0 && (
        <details className={courseStyles.archive}>
          <summary>ประกาศที่เก็บแล้ว ({archived.length})</summary>
          {archived.map((announcement) => (
            <article key={announcement.announcementId}>
              <h3 className={courseStyles.announcementTitle}>{announcement.title}</h3>
              <AnnouncementDate announcement={announcement} />
              <p className={courseStyles.announcementContent}>{announcement.content}</p>
            </article>
          ))}
        </details>
      )}
      {page && <PageButtons after={after} nextCursor={page.nextCursor} onChange={load} disabled={saving} />}
    </section>
  )
}

type CourseView = 'overview' | 'documents' | 'manage'

const manageTabs = [['announcements', 'ประกาศ'], ['schedule', 'ปฏิทิน'], ['documents', 'เอกสาร'], ['windows', 'ช่วงรับรายงาน']] as const

export default function CourseAnnouncementsWorkspace({ view }: { view: CourseView }) {
  const workspace = useContext(WorkspaceRoleContext)
  const overview = view === 'overview'
  const managing = view === 'manage'
  const documents = view === 'documents'
  const [page, setPage] = useState<OfferingPage | null>(null)
  const [selectedId, setSelectedId] = useState('')
  const [after, setAfter] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState<unknown>(null)
  const [tab, setTab] = useState<typeof manageTabs[number][0]>('announcements')

  useEffect(() => {
    const controller = new AbortController()
    listCourseOfferings(after, controller.signal).then(
      (result) => {
        if (controller.signal.aborted) return
        setPage(result)
        const first = result.offerings.find((offering) => !managing || offering.canManage)
        setSelectedId(first?.offeringId ?? '')
      },
      (failure: unknown) => { if (!controller.signal.aborted) setError(failure) },
    )
    return () => controller.abort()
  }, [after, attempt, managing])

  function load(cursor: string | null) {
    setPage(null)
    setSelectedId('')
    setError(null)
    setAfter(cursor)
    setAttempt((value) => value + 1)
  }

  const offerings = page?.offerings.filter((offering) => !managing || offering.canManage) ?? []
  const selectedOffering = offerings.find((offering) => offering.offeringId === selectedId)
  const coursePicker = offerings.length > 0 && (
    <div className={courseStyles.courseToolbar}>
      <div className={styles.projectPicker}>
        <label htmlFor="announcement-offering">รายวิชาและภาคเรียน</label>
        <select id="announcement-offering" value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
          {offerings.map((offering) => (
            <option key={offering.offeringId} value={offering.offeringId}>
              {offering.courseCode} · เทอม {offering.termCode}/{offering.academicYear}
            </option>
          ))}
        </select>
      </div>
      {!managing && selectedOffering?.canManage && (!workspace || workspace.role === 'course_manager') && (
        <Link href="/courses/manage" className={courseStyles.manageLink}>จัดการประกาศและปฏิทิน</Link>
      )}
    </div>
  )

  return (
    <section className={`${courseStyles.workspace} ${overview ? courseStyles.overview : ''} ${documents ? courseStyles.documentsWorkspace : ''}`}
      aria-labelledby="course-workspace-title">
      {overview ? (
        <header className={courseStyles.pageHeader}>
            <h2 id="course-workspace-title">ข่าวและกำหนดการรายวิชา</h2>
            {coursePicker}
        </header>
      ) : (
        <PageHead id="course-workspace-title" title={documents ? 'เอกสารรายวิชา' : 'จัดการรายวิชา'}>
          <p>{documents ? 'ประกาศ กำหนดการ เอกสาร และแบบฟอร์ม' : 'ประกาศ กำหนดการ เอกสาร และช่วงรับรายงาน'}</p>
        </PageHead>
      )}
      <div className={`${styles.workspace} ${courseStyles.courseContent}`}>
        {!page && error == null && <p role="status">กำลังโหลดรายวิชา…</p>}
        {error != null && (
          <>
            <p role="alert">{messageFor(error)}</p>
            {requestStatus(error) === 401 ? <a href="/">เข้าสู่ระบบ</a> :
              <button type="button" className={styles.secondaryButton} onClick={() => load(after)}>โหลดใหม่</button>}
          </>
        )}
        {page && offerings.length === 0 && (
          <p>{managing ? 'ไม่พบรายวิชาที่คุณได้รับมอบหมายให้จัดการในหน้านี้' : 'ไม่พบรายวิชาที่เปิดให้คุณเข้าถึงในหน้านี้'}</p>
        )}
        {!overview && coursePicker}
        {page && <PageButtons after={after} nextCursor={page.nextCursor} onChange={load} />}
        {selectedOffering && overview && (
          <div className={courseStyles.columns} key={selectedId}>
            <AnnouncementFeed offeringId={selectedId} readOnly />
            <CourseSchedule offeringId={selectedId} readOnly />
          </div>
        )}
        {selectedOffering && documents && (
          <div className={courseStyles.courseGrid} key={selectedId}>
            <div className={courseStyles.stack}>
              <div className={courseStyles.card}><AnnouncementFeed offeringId={selectedId} readOnly /></div>
              <CourseDocuments offeringId={selectedId} />
              <CourseFormDownloads course={selectedOffering} purpose="documents" />
            </div>
            <div className={courseStyles.card}><CourseSchedule offeringId={selectedId} readOnly calendarFirst /></div>
          </div>
        )}
        {selectedOffering && managing && (
          <div className={courseStyles.manage} key={selectedId}>
            <div className={courseStyles.tabs} role="group" aria-label="ส่วนที่จัดการ">
              {manageTabs.map(([id, label]) => (
                <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>
              ))}
            </div>
            {/* ซ่อนแทนการถอดออก ฟอร์มที่กรอกค้างจึงไม่หายเมื่อสลับแท็บ */}
            <div className={courseStyles.card} hidden={tab !== 'announcements'}><AnnouncementFeed offeringId={selectedId} readOnly={false} /></div>
            <div className={courseStyles.card} hidden={tab !== 'schedule'}><CourseSchedule offeringId={selectedId} readOnly={false} /></div>
            <div hidden={tab !== 'documents'}><CourseDocuments offeringId={selectedId} /></div>
            <div hidden={tab !== 'windows'}><ReportWindowSettings offeringId={selectedId} /></div>
          </div>
        )}
      </div>
    </section>
  )
}
