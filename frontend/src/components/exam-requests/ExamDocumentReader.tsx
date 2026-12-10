'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { downloadExamPdf, examFiles, ExamRequestError, type ExamArea, type ExamDownloadKind, type ExamRequest } from '../../api/examRequestApi'
import { formatPdfSize, savePdfFile } from '../project-requests/pdfFiles'
import { examErrorMessage } from './examMessages'
import styles from './ExamRequestWorkspace.module.css'

// Files are fetched with the existing authorization/validation path, and live only in page memory.
export default function ExamDocumentReader({ area, item, compact = false }: { area: ExamArea; item: ExamRequest; compact?: boolean }) {
  const choices = [...(item.advisorReview?.outcome === 'certified' ? [{ kind: 'certification' as const, label: 'แบบขอสอบที่รับรองแล้ว' }] : []), ...examFiles]
  const [kind, setKind] = useState<ExamDownloadKind>(choices[0].kind)
  const [file, setFile] = useState<{ url: string; filename: string; size: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [expired, setExpired] = useState(false)
  const request = useRef<AbortController | null>(null)
  const objectUrl = useRef<string | null>(null)
  const selectId = useId()
  const chosen = choices.find((choice) => choice.kind === kind) ?? choices[0]
  const size = item.fileBytes?.[chosen.kind] ?? null

  function release() {
    request.current?.abort()
    request.current = null
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
    objectUrl.current = null
  }

  function showFailure(failure: unknown) {
    setError(examErrorMessage(failure))
    setExpired(failure instanceof ExamRequestError && failure.status === 401)
  }

  useEffect(() => () => {
    request.current?.abort()
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
  }, [])

  function select(next: ExamDownloadKind) {
    release()
    setFile(null); setBusy(false); setError(''); setExpired(false); setKind(next)
  }

  async function open() {
    if (request.current) return
    release()
    setFile(null); setBusy(true); setError(''); setExpired(false)
    const controller = new AbortController()
    request.current = controller
    try {
      const result = await downloadExamPdf(area, item, chosen.kind, controller.signal)
      if (controller.signal.aborted) return
      objectUrl.current = URL.createObjectURL(new Blob([result.blob], { type: 'application/pdf' }))
      setFile({ url: objectUrl.current, filename: result.filename, size: result.blob.size })
    } catch (failure) {
      if (!controller.signal.aborted) {
        showFailure(failure)
      }
    } finally {
      if (!controller.signal.aborted) { request.current = null; setBusy(false) }
    }
  }

  async function download() {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setError('')
    setExpired(false)
    try {
      // Recheck server access even when this version is already open in the reader.
      const result = await downloadExamPdf(area, item, chosen.kind, controller.signal)
      if (!controller.signal.aborted) savePdfFile(result.blob, result.filename)
    } catch (failure) {
      if (!controller.signal.aborted) {
        if (failure instanceof ExamRequestError && [401, 403, 404].includes(failure.status)) {
          if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
          objectUrl.current = null
          setFile(null)
        }
        showFailure(failure)
      }
    } finally {
      if (!controller.signal.aborted) { request.current = null; setBusy(false) }
    }
  }

  return (
    <section className={styles.reader} aria-label="เอกสารฉบับปัจจุบัน" aria-busy={busy}>
      <div className={styles.panelHeading}><h3>เอกสารฉบับที่ {item.versionNumber}</h3><span className={styles.badge}>{item.groupLabel}</span></div>
      <div className={styles.filePicker}>
        <label htmlFor={selectId}>ประเภทเอกสาร</label>
        <select id={selectId} value={chosen.kind} onChange={(event) => select(event.target.value as ExamDownloadKind)}>
          {choices.map((choice) => <option key={choice.kind} value={choice.kind}>{choice.label}</option>)}
        </select>
        <p>{size === null ? 'ยังไม่มีข้อมูลขนาดไฟล์' : formatPdfSize(size)} · ฉบับ {item.versionNumber}</p>
        <button type="button" onClick={open} disabled={busy}>{busy ? 'กำลังเปิดเอกสาร…' : file ? 'เปิดเอกสารใหม่ตามสิทธิ์ปัจจุบัน' : 'เปิดอ่านเอกสาร'}</button>
        {error && <p role="alert" className={styles.error}>{error}</p>}
        {expired && <a href="/">เข้าสู่ระบบอีกครั้ง</a>}
      </div>
      {file ? (
        <>
          {!compact && <iframe className={styles.pdf} title={`${chosen.label} ฉบับ ${item.versionNumber}`}
            src={file.url} referrerPolicy="no-referrer" />}
          <div className={styles.fileFooter}>
            <span>{chosen.label} · {formatPdfSize(file.size)}</span>
            <a href={file.url} target="_blank" rel="noopener noreferrer">เปิดในแท็บใหม่</a>
            <button type="button" onClick={download} disabled={busy}>ดาวน์โหลด</button>
          </div>
          <p className={styles.hint}>{compact ? 'เปิดในแท็บใหม่เพื่ออ่านเอกสารเต็มจอ แล้วกลับมาบันทึกผลในแท็บนี้' : 'หากเบราว์เซอร์ไม่แสดง PDF ใช้ปุ่มเปิดในแท็บใหม่หรือดาวน์โหลด'}</p>
        </>
      ) : <div className={styles.documentPlaceholder}><span className={styles.pdfMark}>PDF</span><h3>{chosen.label}</h3><p>{item.title}</p><p>{item.groupLabel} · ฉบับ {item.versionNumber}</p><p>{area === 'student' ? 'กดเปิดอ่านเพื่อดูเอกสารของฉบับนี้' : 'กดเปิดอ่านเพื่อตรวจเอกสารจริงของฉบับนี้ก่อนบันทึกผล'}</p></div>}
    </section>
  )
}
