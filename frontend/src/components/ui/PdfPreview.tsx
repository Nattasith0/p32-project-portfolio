'use client'

import { useEffect, useEffectEvent, useRef, useState } from 'react'
import styles from './Kit.module.css'

// อ่าน PDF ในหน้าเดียวกับฟอร์มตรวจ ใช้ที่อยู่และการตรวจสิทธิ์เดียวกับลิงก์ดาวน์โหลด ไฟล์อยู่ในหน่วยความจำของหน้าเท่านั้น
// auto: เปิดเอกสารทันทีเมื่อหน้านั้นมีไว้อ่านเอกสารโดยตรง
export default function PdfPreview({ url, title, auto = false }: { url: string; title: string; auto?: boolean }) {
  const [file, setFile] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)
  const objectUrl = useRef('')

  async function open() {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setError('')
    try {
      const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store', signal: controller.signal })
      if (!response.ok) throw new Error(response.status === 401 ? 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง' : 'เปิดเอกสารไม่สำเร็จ กรุณาโหลดคิวล่าสุด')
      const blob = await response.blob()
      if (controller.signal.aborted) return
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
      objectUrl.current = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }))
      setFile(objectUrl.current)
    } catch (failure) {
      if (controller.signal.aborted) return
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
      objectUrl.current = ''
      setFile('')
      setError(failure instanceof Error && !(failure instanceof TypeError) ? failure.message : 'เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่')
    } finally {
      if (!controller.signal.aborted) { request.current = null; setBusy(false) }
    }
  }

  const openOnce = useEffectEvent(() => { if (auto) void open() })
  useEffect(() => {
    openOnce()
    return () => {
      request.current?.abort()
      request.current = null
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
      objectUrl.current = ''
    }
  }, [])

  return (
    <section className={styles.preview} aria-label={title} aria-busy={busy}>
      {file ? (
        <>
          <iframe title={title} src={file + '#navpanes=0&view=FitH'} referrerPolicy="no-referrer" />
          <a data-button href={file} target="_blank" rel="noopener noreferrer">เปิดในแท็บใหม่</a>
        </>
      ) : (
        <button type="button" onClick={open} disabled={busy}>{busy ? 'กำลังเปิดเอกสาร…' : 'อ่านเอกสารในหน้านี้'}</button>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
