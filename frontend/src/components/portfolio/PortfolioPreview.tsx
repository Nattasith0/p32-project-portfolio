'use client'

import { useEffect, useRef, useState } from 'react'
import { downloadPortfolioAttachment, getPortfolioDraft, PortfolioError, portfolioErrorMessage, type PortfolioEditorDraft, type PortfolioProject } from '../../api/portfolioApi'
import { avatarPath } from '../../api/profileApi'
import { useAccount } from '../account/accountContext'
import Avatar from '../account/Avatar'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import { savePdfFile } from '../project-requests/pdfFiles'
import PortfolioPresentation from './PortfolioPresentation'
import design from './PortfolioWorkspace.module.css'

export default function PortfolioPreview({ project, onBack, onEdit }: { project: PortfolioProject; onBack: () => void; onEdit: () => void }) {
  const { user } = useAccount()
  const [draft, setDraft] = useState<PortfolioEditorDraft | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const pending = useRef<AbortController | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    getPortfolioDraft(project.projectId, controller.signal).then(data => { if (!controller.signal.aborted) { setDraft(data); if (!data) setError('ยังไม่มีข้อมูลผลงานสำหรับโครงงานนี้') } }, failure => { if (!controller.signal.aborted) setError(portfolioErrorMessage(failure)) })
    return () => { controller.abort(); pending.current?.abort() }
  }, [project.projectId, attempt])
  async function download() {
    if (pending.current) return
    const controller = new AbortController(); pending.current = controller; setBusy(true); setMessage(''); setError('')
    try {
      const file = await downloadPortfolioAttachment(project.projectId, controller.signal)
      if (!controller.signal.aborted) { savePdfFile(file.blob, file.filename); setMessage('เริ่มดาวน์โหลดไฟล์ PDF แล้ว') }
    } catch (failure) {
      if (controller.signal.aborted) return
      setError(portfolioErrorMessage(failure))
      if (failure instanceof PortfolioError && [401, 403].includes(failure.status)) setDraft(null)
      else if (failure instanceof PortfolioError && failure.status === 404) {
        try { const latest = await getPortfolioDraft(project.projectId, controller.signal); if (!controller.signal.aborted) setDraft(latest) }
        catch (refresh) { if (!controller.signal.aborted && refresh instanceof PortfolioError && [401, 403, 404].includes(refresh.status)) setDraft(null) }
      }
    } finally { if (!controller.signal.aborted) { pending.current = null; setBusy(false) } }
  }
  return <section className={design.workspace}><button type="button" className={design.back} onClick={onBack}>← กลับตัวอย่างส่วนตัว</button><div className={design.info}><strong>ตัวอย่างส่วนตัว · เฉพาะคุณ</strong><p>คุณเปิดไฟล์ของตนเองได้ แม้ยังไม่เปิดให้ผู้ชม การดูหน้านี้ไม่เปลี่ยนสิทธิ์การเปิดชม</p></div>
    {!draft && !error && <p role="status">กำลังโหลดผลงาน…</p>}
    {error && <div className={design.feedback}><p role="alert" className={design.error}>{error}</p><SessionExpiredLink message={error} />{!draft && <button className={design.secondary} type="button" onClick={() => { setError(''); setAttempt(n => n + 1) }}>โหลดฉบับล่าสุด</button>}</div>}
    {message && <p role="status" className={design.notice}>{message}</p>}
    {draft && <PortfolioPresentation {...project} {...draft} owner={<><Avatar name={user.displayName} size="medium" src={user.avatarVersion == null ? null : avatarPath(user.avatarVersion)} /><div><strong>{user.displayName}</strong><small>เจ้าของผลงาน</small></div></>} fileActions={<>{draft.hasAttachment ? <button className={design.primary} type="button" disabled={busy} onClick={() => void download()}>{busy ? 'กำลังดาวน์โหลด…' : 'ดาวน์โหลด PDF'}</button> : <p className={design.muted}>ยังไม่มีไฟล์แนบ</p>}<button className={design.secondary} type="button" onClick={onEdit}>แก้ไขผลงาน</button></>} />}
  </section>
}