'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { downloadSharedPortfolioFile, getSharedPortfolio, ViewerError, viewerErrorMessage, type SharedPortfolio } from '../../api/portfolioViewerApi'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import { savePdfFile } from '../project-requests/pdfFiles'
import { OwnerAvatar } from './PortfolioViewerWorkspace'
import styles from '../reports/ReportWorkspace.module.css'
import design from './PortfolioViewerWorkspace.module.css'
import common from './PortfolioWorkspace.module.css'
import PortfolioPresentation from './PortfolioPresentation'


export default function PortfolioViewerDetail({ shareId }: { shareId: string }) {
  // สถานะผูกกับ shareId ที่ขอ เมื่อเปลี่ยนผลงานจะไม่แสดงเนื้อหาของผลงานก่อนหน้า
  const [state, setState] = useState<{ shareId: string; item: SharedPortfolio | null; error: string }>({ shareId, item: null, error: '' })
  const [attempt, setAttempt] = useState(0)
  const [download, setDownload] = useState<{ shareId: string; busy: boolean; message: string }>({ shareId, busy: false, message: '' })
  const downloading = useRef<AbortController | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    getSharedPortfolio(shareId, controller.signal).then(
      (item) => { if (!controller.signal.aborted) setState({ shareId, item, error: '' }) },
      (failure) => { if (!controller.signal.aborted) setState({ shareId, item: null, error: viewerErrorMessage(failure) }) },
    )
    return () => controller.abort()
  }, [shareId, attempt])

  // เปลี่ยนผลงานหรือออกจากหน้าแล้วยกเลิกดาวน์โหลดที่ค้าง ผลเก่าจะไม่กลับมาบันทึกหรือทับสถานะใหม่
  useEffect(() => () => { downloading.current?.abort(); downloading.current = null }, [shareId])

  async function saveFile() {
    if (downloading.current) return
    const controller = new AbortController()
    downloading.current = controller
    setDownload({ shareId, busy: true, message: '' })
    try {
      const file = await downloadSharedPortfolioFile(shareId, controller.signal)
      if (controller.signal.aborted) return
      savePdfFile(file.blob, file.filename)
      setDownload({ shareId, busy: false, message: 'เริ่มดาวน์โหลดไฟล์ PDF แล้ว' })
    } catch (failure) {
      if (controller.signal.aborted) return
      if (failure instanceof ViewerError && (failure.status === 401 || failure.status === 403)) {
        // ไม่มีสิทธิ์แล้ว ล้างรายละเอียดที่ไม่ควรแสดงต่อ
        setState({ shareId, item: null, error: viewerErrorMessage(failure) })
        setDownload({ shareId, busy: false, message: '' })
      } else if (failure instanceof ViewerError && failure.status === 404) {
        setDownload({ shareId, busy: false, message: 'ไฟล์นี้ยังไม่พร้อมหรือเจ้าของปิดการดาวน์โหลดแล้ว ไม่ได้บันทึกไฟล์ใด ๆ' })
        // ทวนรายละเอียดล่าสุดตามสิทธิ์ ผลงานที่ยังเปิดให้ชมต้องไม่ถูกปิดตามไฟล์
        try {
          const latest = await getSharedPortfolio(shareId, controller.signal)
          if (!controller.signal.aborted) setState({ shareId, item: latest, error: '' })
        } catch (refresh) {
          if (!controller.signal.aborted) {
            if (refresh instanceof ViewerError && [401, 403, 404].includes(refresh.status)) setState({ shareId, item: null, error: viewerErrorMessage(refresh) })
          }
        }
      } else {
        setDownload({ shareId, busy: false, message: 'ดาวน์โหลดไฟล์ไม่สำเร็จ ไฟล์ที่ได้ไม่ใช่ PDF ที่ถูกต้องหรือการเชื่อมต่อขัดข้อง กรุณาลองอีกครั้ง' })
      }
    } finally {
      if (downloading.current === controller) downloading.current = null
    }
  }

  const current = state.shareId === shareId ? state : { shareId, item: null, error: '' }
  const { item, error } = current
  const fileState = download.shareId === shareId ? download : { shareId, busy: false, message: '' }

  return (
    <section className={design.workspace} aria-busy={!item && !error}>
      <p><Link href="/portfolio/shared">← กลับไปรายการผลงาน</Link></p>
      {!item && !error && <p role="status">กำลังโหลดผลงาน…</p>}
      {error && (
        <div className={design.feedback}>
          <p role="alert" className={styles.error}>{error}</p>
          <SessionExpiredLink message={error} />
          <button type="button" className={styles.secondaryButton} onClick={() => { setState({ shareId, item: null, error: '' }); setAttempt((value) => value + 1) }}>ลองอีกครั้ง</button>
        </div>
      )}
      {!item && <h1>รายละเอียดผลงาน</h1>}
      {item && <>
        <div className={common.info}><strong>ผลงานที่เปิดให้ชมภายใน</strong><p>เปิดรายการกับเปิดไฟล์ PDF ตั้งแยกกัน ไม่รวมเอกสารหรือผลประเมินภายในรายวิชา</p></div>
        <PortfolioPresentation {...item} owner={<><OwnerAvatar item={item} size="medium" /><div><strong>{item.owner.displayName}</strong><small>เจ้าของผลงาน</small></div></>} fileActions={<>
          {item.hasFile ? <button type="button" className={common.primary} disabled={fileState.busy} onClick={() => void saveFile()}>{fileState.busy ? 'กำลังดาวน์โหลด…' : 'ดาวน์โหลด PDF'}</button> : <p className={common.muted}>เจ้าของไม่ได้เปิดให้ดาวน์โหลดไฟล์ของผลงานนี้</p>}
          {fileState.message && <p role="status" className={common.muted} data-download-state>{fileState.message}</p>}
          <p className={common.muted}>หากเจ้าของปิดการเปิดชมหรือสถานะของคุณถูกเพิกถอน ระบบจะปฏิเสธคำขอถัดไป แต่เรียกคืนสำเนาที่ดาวน์โหลดไปแล้วไม่ได้</p>
        </>} />
      </>}
    </section>
  )
}
