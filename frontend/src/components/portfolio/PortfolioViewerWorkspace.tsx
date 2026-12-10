'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { listSharedPortfolios, sharedOwnerAvatarPath, ViewerError, viewerErrorMessage, type SharedPortfolio, type SharedPortfolioPage } from '../../api/portfolioViewerApi'
import Avatar from '../account/Avatar'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import styles from '../reports/ReportWorkspace.module.css'
import design from './PortfolioViewerWorkspace.module.css'
import common from './PortfolioWorkspace.module.css'
import AppIcon from '../ui/AppIcon'
import { PageHead } from '../ui/Kit'

export function OwnerAvatar({ item, size }: { item: SharedPortfolio; size: 'small' | 'medium' | 'large' }) {
  return <Avatar name={item.owner.displayName} size={size}
    src={item.owner.avatarVersion === null ? null : sharedOwnerAvatarPath(item.shareId, item.owner.avatarVersion)} />
}

export default function PortfolioViewerWorkspace() {
  const [search, setSearch] = useState('')
  const [items, setItems] = useState<SharedPortfolio[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [denied, setDenied] = useState(false)
  const pages = useRef(0)
  const request = useRef<AbortController | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    request.current = controller
    listSharedPortfolios(null, controller.signal).then(
      (page) => { if (!controller.signal.aborted) { pages.current = 1; setItems(page.items); setCursor(page.nextCursor); setLoaded(true) } },
      (failure) => { if (!controller.signal.aborted) { setDenied(failure instanceof ViewerError && [401, 403, 404].includes(failure.status)); setError(viewerErrorMessage(failure)) } },
    ).finally(() => { if (!controller.signal.aborted) { request.current = null; setBusy(false) } })
    return () => { controller.abort(); request.current = null }
  }, [attempt])

  // ยกเลิกคำขอ "โหลดเพิ่มเติม" ที่ค้างเมื่อออกจากหน้า (คำขอโหลดแรกยกเลิกใน effect ของตัวเอง)
  useEffect(() => () => request.current?.abort(), [])

  function reload() {
    request.current?.abort()
    setItems([])
    setCursor(null)
    setLoaded(false)
    setError('')
    setDenied(false)
    pages.current = 0
    setBusy(true)
    setAttempt((value) => value + 1)
  }

  // โหลดเพิ่มโดยอ่านรายการทุกหน้าที่แสดงอยู่ใหม่ตั้งแต่ต้นแล้วต่ออีกหนึ่งหน้า ด้วย cursor ที่ server เพิ่งคืน
  // เพื่อให้ผลงานที่ถูกปิดหรือสิทธิ์ที่เปลี่ยนระหว่างนั้นไม่ค้าง และไม่ใช้ cursor เก่าที่อาจชี้ไปยังรายการที่ปิดแล้ว
  async function more() {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setError('')
    try {
      const wanted = pages.current + 1
      const collected: SharedPortfolio[] = []
      const seen = new Set<string>()
      let after: string | null = null
      let fetched = 0
      while (fetched < wanted) {
        const page: SharedPortfolioPage = await listSharedPortfolios(after, controller.signal)
        if (controller.signal.aborted) return
        fetched += 1
        for (const item of page.items) if (!seen.has(item.shareId)) { seen.add(item.shareId); collected.push(item) }
        after = page.nextCursor
        if (after === null) break
      }
      pages.current = fetched
      setItems(collected)
      setCursor(after)
    } catch (failure) {
      if (controller.signal.aborted) return
      if (failure instanceof ViewerError && [401, 403, 404].includes(failure.status)) {
        // สิทธิ์เปลี่ยนแล้ว ล้างทุกอย่างที่เคยแสดงและ cursor เพื่อไม่ให้ใช้ต่อได้
        pages.current = 0
        setItems([])
        setCursor(null)
        setLoaded(false)
        setDenied(true)
      }
      setError(viewerErrorMessage(failure))
    } finally {
      if (!controller.signal.aborted) { request.current = null; setBusy(false) }
    }
  }

  const needle = search.trim().toLowerCase()
  const visible = items.filter(item => !needle || [item.title, item.owner.displayName, ...item.skills].some(text => text.toLowerCase().includes(needle)))
  return (
    <section className={design.workspace} aria-busy={busy}>
      <PageHead title="ชมผลงานผู้อื่น"><p>เฉพาะผลงานและไฟล์ที่เจ้าของเปิดให้ชม</p></PageHead>
      {error && (
        <div className={design.feedback}>
          <p role="alert" className={styles.error}>{error}</p>
          <SessionExpiredLink message={error} />
          {!denied && items.length > 0 && <button type="button" className={styles.secondaryButton} disabled={busy} onClick={() => void more()}>ลองอีกครั้ง</button>}
          <button type="button" className={styles.secondaryButton} disabled={busy} onClick={reload}>โหลดรายการล่าสุด</button>
        </div>
      )}
      {busy && <p role="status">กำลังโหลดผลงาน…</p>}
      {loaded && !error && items.length === 0 && <p className={design.empty}>ยังไม่มีผลงานที่เจ้าของเปิดให้ชม</p>}
      {loaded && !denied && <div className={common.toolbar}><label className={common.search}><span className={common.srOnly}>ค้นหาชื่อผลงาน เจ้าของ หรือทักษะ</span><input type="search" aria-label="ค้นหาชื่อผลงาน เจ้าของ หรือทักษะ" placeholder="ค้นหาชื่อผลงาน เจ้าของ หรือทักษะ" value={search} onChange={event => setSearch(event.target.value)} /></label><p className={common.muted}>ค้นหาเฉพาะผลงานที่โหลดแล้ว</p></div>}
      {loaded && items.length > 0 && visible.length === 0 && <p className={design.empty}>ไม่พบผลงานที่ค้นหา ลองเปลี่ยนคำค้นหรือโหลดผลงานเพิ่มเติม</p>}
      <ul className={design.cards} aria-label="ผลงานที่เปิดให้ชม">
        {visible.map(item => <li key={item.shareId} className={common.project}>
          <div className={common.projectCover}><strong>{item.courseCode}</strong><AppIcon name="portfolio" /><small>เทอม {item.termCode}/{item.academicYear}</small></div>
          <div className={common.projectBody}><div className={design.owner}><OwnerAvatar item={item} size="small" /><span>{item.owner.displayName}</span></div><h2><Link href={`/portfolio/shared/${item.shareId}`}>{item.title}</Link></h2><p className={common.summary}>{item.summary}</p><ul className={common.skills} aria-label="ทักษะที่ใช้">{item.skills.map(skill => <li key={skill}>{skill}</li>)}</ul><p className={common.shareStatus}>{item.hasFile ? 'เจ้าของอนุญาตให้ดาวน์โหลด PDF' : 'ไม่เปิดให้ดาวน์โหลดไฟล์'}</p><div className={common.projectActions}><Link className={common.secondary} href={`/portfolio/shared/${item.shareId}`}>ดูรายละเอียด →</Link></div></div>
        </li>)}
      </ul>
      {cursor && !error && <button type="button" className={styles.secondaryButton} disabled={busy} onClick={() => void more()}>โหลดผลงานเพิ่มเติม</button>}
    </section>
  )
}
