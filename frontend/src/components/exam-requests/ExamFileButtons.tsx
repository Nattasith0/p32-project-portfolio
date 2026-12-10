'use client'

import { useEffect, useRef, useState } from 'react'
import { ExamRequestError } from '../../api/examRequestApi'
import { formatPdfSize, savePdfFile } from '../project-requests/pdfFiles'
import { examErrorMessage } from './examMessages'
import styles from '../reports/ReportWorkspace.module.css'
import { Row, Rows } from '../ui/Kit'

export type ExamFileButton = {
  id: string
  label: string
  size: number | null
  load: (signal: AbortSignal) => Promise<{ blob: Blob; filename: string }>
}

// ปุ่มดาวน์โหลดหนึ่งชุดต่อหนึ่งฉบับ ดาวน์โหลดได้ครั้งละไฟล์ และยกเลิกคำขอเมื่อการ์ดถูกถอดออก เช่น สลับโครงงาน
export default function ExamFileButtons({ version, files, inline = false }: { version: number; files: ExamFileButton[]; inline?: boolean }) {
  const [downloading, setDownloading] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [sessionExpired, setSessionExpired] = useState(false)
  const [notice, setNotice] = useState('')
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])

  async function download({ id, label, load }: ExamFileButton) {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setDownloading(id)
    setError('')
    setSessionExpired(false)
    setNotice('')
    try {
      const file = await load(controller.signal)
      if (controller.signal.aborted) return
      savePdfFile(file.blob, file.filename)
      setNotice(`เริ่มดาวน์โหลด${label} ฉบับที่ ${version} แล้ว`)
    } catch (failure) {
      if (controller.signal.aborted) return
      setError(examErrorMessage(failure))
      setSessionExpired(failure instanceof ExamRequestError && failure.status === 401)
    } finally {
      if (!controller.signal.aborted) {
        pending.current = null
        setDownloading(null)
      }
    }
  }

  const button = (file: ExamFileButton) => (
    <button key={file.id} type="button" className={styles.secondaryButton} disabled={downloading !== null}
      aria-label={`ดาวน์โหลด${file.label} ฉบับที่ ${version}`} onClick={() => download(file)}>
      {downloading === file.id ? 'กำลังดาวน์โหลด…' : 'ดาวน์โหลด'}
    </button>
  )

  return (
    <>
      {inline ? files.map(button) : (
        <Rows>{files.map((file) => (
          <Row key={file.id} title={file.label} note={file.size === null ? 'PDF' : 'PDF ' + formatPdfSize(file.size)} action={button(file)} />
        ))}</Rows>
      )}
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {sessionExpired && <a href="/">เข้าสู่ระบบอีกครั้ง</a>}
    </>
  )
}
