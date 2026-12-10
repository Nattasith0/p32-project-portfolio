'use client'

import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import AppIcon from '../ui/AppIcon'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import { AuthApiError } from '../../api/authApi'
import {
  courseDocumentDownloadUrl, CourseDocumentsError, isDocumentCategory, listCourseDocuments, writeCourseDocument,
} from '../../api/courseDocumentsApi'
import type { CourseDocument, DocumentCategory, DocumentChange } from '../../api/courseDocumentsApi'
import { getReportPdfInputError } from '../../api/reportFile'
import styles from '../reports/ReportWorkspace.module.css'
import courseStyles from './CourseAnnouncements.module.css'
import FileDrop from '../ui/FileDrop'

const categories: Record<DocumentCategory, string> = {
  guide: 'คู่มือ', regulation: 'ระเบียบ', form: 'แบบฟอร์ม',
}
const dateFormat = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeZone: 'Asia/Bangkok' })

type Page = Awaited<ReturnType<typeof listCourseDocuments>>
type Editor = { action: 'publish' } | { action: 'replace' | 'archive'; document: CourseDocument }

function statusOf(error: unknown) {
  if (error instanceof CourseDocumentsError || error instanceof AuthApiError) return error.status
  return undefined
}

function messageFor(error: unknown) {
  switch (statusOf(error)) {
    case 401: return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
    case 403:
    case 404: return 'ไม่พบรายวิชาหรือเอกสารที่คุณเข้าถึงได้'
    case 409: return 'เอกสารเปลี่ยนแปลงแล้ว กรุณาโหลดรายการล่าสุดก่อนลองอีกครั้ง'
    case 413: return 'ไฟล์ PDF ต้องมีขนาดไม่เกิน 5 MiB'
    case 400:
    case 415: return 'กรุณาตรวจหัวข้อ หมวดหมู่ และไฟล์ PDF'
    default: return 'ดำเนินการกับเอกสารไม่สำเร็จ กรุณาลองอีกครั้ง'
  }
}

export default function CourseDocuments({ offeringId }: { offeringId: string }) {
  const [page, setPage] = useState<Page | null>(null)
  const [after, setAfter] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [editor, setEditor] = useState<Editor | null>(null)
  const [loadingError, setLoadingError] = useState<unknown>(null)
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const pending = useRef<AbortController | null>(null)
  const editorForm = useRef<HTMLFormElement>(null)

  useEffect(() => {
    const controller = new AbortController()
    listCourseDocuments(offeringId, after, controller.signal).then(
      (result) => { if (!controller.signal.aborted) setPage(result) },
      (error: unknown) => { if (!controller.signal.aborted) setLoadingError(error) },
    )
    return () => controller.abort()
  }, [offeringId, after, attempt])

  useEffect(() => () => pending.current?.abort(), [])
  useEffect(() => {
    if (editor) editorForm.current?.querySelector<HTMLElement>('input, button')?.focus()
  }, [editor])

  function load(cursor: string | null) {
    setPage(null)
    setLoadingError(null)
    setEditor(null)
    setFormError('')
    setAfter(cursor)
    setAttempt((current) => current + 1)
  }

  function openEditor(next: Editor) {
    setFormError('')
    setNotice('')
    setEditor(next)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editor || !page?.canManage || pending.current) return

    let change: DocumentChange
    if (editor.action === 'archive') {
      change = { action: 'archive', document: editor.document }
    } else {
      const data = new FormData(event.currentTarget)
      const title = String(data.get('title') ?? '').trim()
      const category = data.get('category')
      const value = data.get('pdf')
      const pdf = value instanceof File ? value : null
      const fileError = getReportPdfInputError(pdf)
      if (!title || [...title].length > 120 || !isDocumentCategory(category)) {
        setFormError('กรุณากรอกหัวข้อไม่เกิน 120 ตัวอักษรและเลือกหมวดหมู่')
        return
      }
      if (!pdf || fileError) {
        setFormError(fileError ?? 'กรุณาเลือกไฟล์ PDF')
        return
      }
      change = editor.action === 'publish'
        ? { action: 'publish', title, category, pdf }
        : { action: 'replace', document: editor.document, title, category, pdf }
    }

    const controller = new AbortController()
    pending.current = controller
    setSaving(true)
    setFormError('')
    try {
      await writeCourseDocument(offeringId, change, controller.signal)
      if (controller.signal.aborted) return
      setNotice(change.action === 'archive' ? 'เก็บเอกสารแล้ว' :
        change.action === 'replace' ? 'เผยแพร่เอกสารฉบับใหม่แล้ว' : 'เผยแพร่เอกสารแล้ว')
      load(change.action === 'publish' ? null : after)
    } catch (error) {
      if (!controller.signal.aborted) setFormError(messageFor(error))
    } finally {
      if (!controller.signal.aborted) {
        pending.current = null
        setSaving(false)
      }
    }
  }

  const replacing = editor?.action === 'replace'
  return (
    <section className={courseStyles.documents} id="course-documents" aria-labelledby="course-documents-title">
      <header className={courseStyles.sectionHeader}>
        <h2 id="course-documents-title">รายการเอกสาร</h2>
        {page?.canManage && !editor && (
          <button type="button" className={styles.primaryButton} onClick={() => openEditor({ action: 'publish' })}>เพิ่มเอกสาร</button>
        )}
      </header>

      {notice && <p role="status">{notice}</p>}
      {loadingError != null && (
        <p role="alert" className={styles.error}>
          {messageFor(loadingError)}{' '}
          {statusOf(loadingError) === 401 ? <a href="/">เข้าสู่ระบบ</a> :
            <button type="button" className={styles.secondaryButton} onClick={() => load(after)}>โหลดใหม่</button>}
        </p>
      )}
      {!page && loadingError == null && <p role="status">กำลังโหลดเอกสาร…</p>}
      {page?.canManage && editor && (
        <form ref={editorForm} className={styles.form} onSubmit={save}>
          {editor.action === 'archive' ? (
            <p>เก็บเอกสาร <strong>{editor.document.title}</strong> และปิดการดาวน์โหลดจากรายวิชานี้</p>
          ) : (
            <>
              <h3>{replacing ? 'เผยแพร่ฉบับใหม่' : 'เพิ่มเอกสารรายวิชา'}</h3>
              <label htmlFor="course-document-title">ชื่อเอกสาร</label>
              <input className={courseStyles.titleInput} id="course-document-title" name="title" required
                maxLength={240} defaultValue={replacing ? editor.document.title : ''} disabled={saving} />
              <label htmlFor="course-document-category">หมวดหมู่</label>
              <select className={courseStyles.titleInput} id="course-document-category" name="category"
                defaultValue={replacing ? editor.document.category : 'guide'} disabled={saving}>
                {Object.entries(categories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
              <label htmlFor="course-document-pdf">ไฟล์ PDF</label>
              <FileDrop id="course-document-pdf" name="pdf" required
                aria-describedby="course-document-file-help" disabled={saving} />
              <small id="course-document-file-help">ขนาดไม่เกิน 5 MiB</small>
            </>
          )}
          {formError && <p role="alert" className={styles.error}>{formError}</p>}
          <SessionExpiredLink message={formError} />
          <div className={styles.actions}>
            <button type="submit" className={styles.primaryButton} disabled={saving}>
              {saving ? 'กำลังบันทึก…' : editor.action === 'archive' ? 'ยืนยันเก็บเอกสาร' : 'เผยแพร่เอกสาร'}
            </button>
            {formError && (
              <button type="button" className={styles.secondaryButton} disabled={saving} onClick={() => load(after)}>โหลดรายการล่าสุด</button>
            )}
            <button type="button" className={styles.secondaryButton} disabled={saving} onClick={() => setEditor(null)}>ยกเลิก</button>
          </div>
        </form>
      )}
      {page?.documents.length === 0 && (
        <p className={courseStyles.scheduleState}>ยังไม่มีเอกสารสำหรับรายวิชาและภาคเรียนนี้</p>
      )}
      {page && page.documents.length > 0 && (
        <ul className={courseStyles.documentList}>
          {page.documents.map((document) => (
            <li key={document.documentId} className={courseStyles.documentItem}>
              <div className={courseStyles.documentIdentity}>
                <span className={courseStyles.documentType} aria-hidden="true">PDF</span>
                <div>
                  <h3>{document.title}</h3>
                  <p className={courseStyles.documentMeta}>
                    {categories[document.category]} · ฉบับ {document.revision} · {dateFormat.format(new Date(document.updatedAt))}
                    {document.archived ? ' · เก็บแล้ว' : ''}
                  </p>
                </div>
              </div>
              {!document.archived && (
                <div className={courseStyles.documentActions}>
                  <a className={courseStyles.manageLink} href={courseDocumentDownloadUrl(offeringId, document)}
                    aria-label={'ดาวน์โหลด PDF ' + document.title}>
                    <AppIcon name="download" /> ดาวน์โหลด PDF
                  </a>
                  {page.canManage && (
                    <>
                      <button className={styles.secondaryButton} type="button" disabled={editor !== null}
                        onClick={() => openEditor({ action: 'replace', document })}>เผยแพร่ฉบับใหม่</button>
                      <button className={styles.secondaryButton} type="button" disabled={editor !== null}
                        onClick={() => openEditor({ action: 'archive', document })}>เก็บเอกสาร</button>
                    </>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {page && (after !== null || page.nextCursor !== null) && (
        <div className={styles.actions}>
          {after !== null && <button type="button" className={styles.secondaryButton} disabled={editor !== null}
            onClick={() => load(null)}>หน้าแรก</button>}
          {page.nextCursor !== null && <button type="button" className={styles.secondaryButton} disabled={editor !== null}
            onClick={() => load(page.nextCursor)}>หน้าถัดไป</button>}
        </div>
      )}
    </section>
  )
}
