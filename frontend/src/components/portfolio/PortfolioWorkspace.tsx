'use client'

import Link from 'next/link'
import { useContext, useEffect, useRef, useState } from 'react'
import { listPortfolioProjects, portfolioErrorMessage, PortfolioError, selectPortfolioProject, type PortfolioDraft, type PortfolioPage, type PortfolioProject } from '../../api/portfolioApi'
import { reloadThroughNextPage } from '../../api/requestPages'
import { avatarPath } from '../../api/profileApi'
import { AccountContext, useAccount } from '../account/accountContext'
import Avatar from '../account/Avatar'
import { WorkspaceAccessContext } from '../layout/workspaceAccessContext'
import { useWorkspaceDraft } from '../layout/workspaceDraftContext'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import AppIcon from '../ui/AppIcon'
import PortfolioDraftEditor from './PortfolioDraftEditor'
import PortfolioPreview from './PortfolioPreview'
import { PageHead } from '../ui/Kit'
import design from './PortfolioWorkspace.module.css'
import { usePrivacy } from '../privacy/usePrivacy'

type Filter = 'all' | 'selected' | 'new'
type View = { kind: 'list' } | { kind: 'edit' | 'detail'; project: PortfolioProject }
function ProjectCard({ project, preview, pending, edit, detail, toggle }: { project: PortfolioProject; preview: boolean; pending: boolean; edit: () => void; detail: () => void; toggle: (draft: NonNullable<PortfolioProject['draft']>) => void }) {
  const { draft } = project, title = draft?.title ?? project.groupLabel
  return <article className={design.project} data-project={project.projectId}>
    <div className={design.projectCover}><strong>{project.courseCode}</strong><AppIcon name="portfolio" /><small>เทอม {project.termCode}/{project.academicYear}</small></div>
    <div className={design.projectBody}><div className={design.projectMeta}><span>{project.groupLabel}</span>{!preview && <span className={design.visibility} data-open={draft?.shareWork === true}>{draft?.shareWork ? 'เปิดชมภายใน' : draft ? 'เฉพาะฉัน' : 'ยังไม่จัดทำ'}</span>}</div><h3>{title}</h3><p className={design.summary}>{draft?.summary ?? 'เพิ่มบทบาทและทักษะที่คุณใช้ เพื่อจัดทำ Portfolio ของโครงงานนี้'}</p>{draft && <ul className={design.skills} aria-label="ทักษะที่ใช้">{draft.skills.map(skill => <li key={skill}>{skill}</li>)}</ul>}
    {draft && <p className={design.shareStatus}><AppIcon name={draft.shareFile || preview && draft.hasAttachment ? 'documents' : 'lock'} />{preview ? draft.hasAttachment ? 'มีไฟล์ PDF' : 'ยังไม่มีไฟล์แนบ' : draft.shareFile ? 'เปิดดาวน์โหลด PDF' : draft.hasAttachment === false ? 'ยังไม่มีไฟล์แนบ' : draft.hasAttachment === undefined ? 'ยังไม่มีข้อมูลไฟล์' : 'ปิดดาวน์โหลด PDF'}</p>}
    <div className={design.projectActions}>{preview ? <button className={design.secondary} type="button" disabled={pending} onClick={detail}>ดูรายละเอียด →</button> : <>{draft && <label className={design.toggle}><input type="checkbox" checked={draft.showInPreview} disabled={pending} onChange={() => toggle(draft)} aria-label={`แสดง ${title} ในตัวอย่าง`} /><span>เลือกในตัวอย่างส่วนตัว</span></label>}<button className={design.secondary} type="button" disabled={pending} onClick={edit} aria-label={`${draft ? 'แก้ไข' : 'จัดทำ'} ${title}`}>{draft ? 'แก้ไขผลงาน' : 'จัดทำผลงาน'}</button></>}</div></div>
  </article>
}
function PortfolioBody() {
  const { user } = useAccount(), access = useContext(WorkspaceAccessContext), { confirmDiscard } = useWorkspaceDraft()
  const [mode, setMode] = useState({ preview: false, refresh: 0 })
  const [search, setSearch] = useState(''), [filter, setFilter] = useState<Filter>('all')
  const [page, setPage] = useState<PortfolioPage | null>(null)
  const [busy, setBusy] = useState(true), [error, setError] = useState(''), [notice, setNotice] = useState('')
  const privacy = usePrivacy()
  const [view, setView] = useState<View>({ kind: 'list' })
  const request = useRef<AbortController | null>(null), picker = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const controller = new AbortController(); request.current = controller
    listPortfolioProjects(mode.preview, null, controller.signal).then(data => { if (!controller.signal.aborted) setPage(data) }, failure => { if (!controller.signal.aborted) setError(portfolioErrorMessage(failure)) })
      .finally(() => { if (!controller.signal.aborted) { request.current = null; setBusy(false) } })
    return () => { request.current?.abort(); request.current = null }
  }, [mode])
  function load(preview = mode.preview) {
    request.current?.abort(); request.current = null; setPage(null); setError(''); setNotice(''); setBusy(true)
    setMode(current => ({ preview, refresh: current.refresh + 1 }))
  }
  function navigate(next: View, reloadList = false, preview = mode.preview) {
    if (!confirmDiscard()) return
    setView(next)
    if (reloadList) load(preview)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  async function more() {
    if (request.current) return
    const controller = new AbortController(); request.current = controller; setBusy(true); setError('')
    try {
      const next = await reloadThroughNextPage(page?.projects.length ?? 0, async after => {
        const result = await listPortfolioProjects(mode.preview, after, controller.signal)
        return { requests: result.projects, nextCursor: result.nextCursor }
      })
      if (controller.signal.aborted) return
      if (next === null) { load(); setNotice('ข้อมูลหรือสิทธิ์เปลี่ยน โหลดรายการล่าสุดแล้ว'); return }
      setPage({ projects: [...new Map(next.requests.map(p => [p.projectId, p])).values()], nextCursor: next.nextCursor })
    } catch (failure) {
      if (!controller.signal.aborted) {
        if (failure instanceof PortfolioError && [401, 403, 404].includes(failure.status)) { setPage(null); picker.current?.close() }
        setError(portfolioErrorMessage(failure))
      }
    } finally { if (!controller.signal.aborted) { request.current = null; setBusy(false) } }
  }
  async function toggle(projectId: string, draft: NonNullable<PortfolioProject['draft']>) {
    if (request.current) return
    const controller = new AbortController(); request.current = controller; setBusy(true); setError(''); setNotice('')
    const show = !draft.showInPreview
    try {
      await selectPortfolioProject(projectId, draft.revision, show, controller.signal)
      if (controller.signal.aborted) return
      setPage(current => current && ({ ...current, projects: current.projects.map(p => p.projectId === projectId ? { ...p, draft: { ...draft, revision: draft.revision + 1, showInPreview: show } } : p) }))
      setNotice(show ? 'เพิ่มผลงานในตัวอย่างส่วนตัวแล้ว สิทธิ์ผู้ชมไม่เปลี่ยน' : 'นำผลงานออกจากตัวอย่างส่วนตัวแล้ว สิทธิ์ผู้ชมไม่เปลี่ยน')
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError(failure instanceof PortfolioError && failure.status === 409 ? 'ผลงานถูกแก้ไขจากอีกหน้าต่าง กรุณาโหลดรายการล่าสุด' : portfolioErrorMessage(failure))
        if (failure instanceof PortfolioError && [401, 403, 404].includes(failure.status)) setPage(null)
      }
    } finally { if (!controller.signal.aborted) { request.current = null; setBusy(false) } }
  }
  function refreshProject(projectId: string, draft: PortfolioDraft | null) {
    setPage(current => current && ({ ...current, projects: current.projects.map(p => p.projectId === projectId ? { ...p, draft } : p) }))
    privacy.reload()
    setView(current => current.kind !== 'list' && current.project.projectId === projectId ? { ...current, project: { ...current.project, draft } } : current)
  }
  if (view.kind === 'edit') return <PortfolioDraftEditor key={view.project.projectId} project={view.project} onSaved={draft => refreshProject(view.project.projectId, draft)} onBack={() => navigate({ kind: 'list' }, true, false)} onPreview={() => navigate({ kind: 'detail', project: view.project })} />
  if (view.kind === 'detail') return <PortfolioPreview key={view.project.projectId} project={view.project} onBack={() => navigate({ kind: 'list' }, true, true)} onEdit={() => navigate({ kind: 'edit', project: view.project })} />
  const projects = page?.projects ?? [], needle = search.trim().toLowerCase(), selectedCount = projects.filter(p => p.draft?.showInPreview).length
  const visible = projects.filter(({ groupLabel, draft }) => {
    if (!mode.preview && filter === 'selected' && !draft?.showInPreview) return false
    if (!mode.preview && filter === 'new' && draft) return false
    return !needle || [groupLabel, draft?.title, ...(draft?.skills ?? [])].some(text => text?.toLowerCase().includes(needle))
  })
  return <section className={design.workspace} data-preview={mode.preview} aria-busy={busy}>
    <PageHead title={mode.preview ? 'ตัวอย่าง Portfolio ของฉัน' : 'Digital Portfolio ของฉัน'}><div className={design.headActions}><p>{mode.preview ? 'ดูเฉพาะผลงานที่คุณเลือกไว้ในตัวอย่างส่วนตัว' : 'รวบรวมผลงาน บทบาท และทักษะที่คุณลงมือทำ'}</p>{!mode.preview && <button className={design.primary} type="button" disabled={busy || !page} onClick={() => picker.current?.showModal()}>＋ จัดทำผลงาน</button>}</div></PageHead>
    <section className={design.cover}><div className={design.profile}><Avatar name={user.displayName} size="large" src={user.avatarVersion == null ? null : avatarPath(user.avatarVersion)} /><div><div className={design.eyebrow}>PORTFOLIO · P32</div><h2>{user.displayName}</h2><p>นักศึกษาวิศวกรรมซอฟต์แวร์</p><Link href="/profile">แก้ชื่อและรูปโปรไฟล์ →</Link></div></div><div className={design.stats}>
      {mode.preview ? <div><strong>{page ? projects.length : '—'}</strong><span>ผลงานในตัวอย่างที่โหลดแล้ว</span></div> : <><div><strong>{page ? projects.filter(p => p.draft).length : '—'}</strong><span>ผลงานที่บันทึก</span></div><div><strong>{page ? selectedCount : '—'}</strong><span>เลือกในตัวอย่าง</span></div><div><strong>{page ? projects.filter(p => p.draft?.shareWork).length : '—'}</strong><span>เปิดชมภายใน</span></div></>}
      {page?.nextCursor && <small>จำนวนจากรายการที่โหลดแล้ว</small>}
    </div></section>
    <nav className={design.modes} aria-label="โหมดของ Portfolio"><div><button className={design.mode} type="button" aria-pressed={!mode.preview} onClick={() => { if (mode.preview) load(false) }}>จัดการผลงาน</button><button className={design.mode} type="button" aria-pressed={mode.preview} onClick={() => { if (!mode.preview) load(true) }}>ตัวอย่างส่วนตัว</button></div>{access?.items.includes('portfolio-viewer') && <Link className={design.back} href="/portfolio/shared">ชมผลงานผู้อื่น →</Link>}</nav>
    {mode.preview && <div className={design.info}><strong>เฉพาะคุณเท่านั้น</strong><p>การเลือกแสดงในหน้านี้ไม่ได้เปิดผลงานหรือไฟล์ให้ผู้ชม การเปิดชมตั้งแยกในหน้าแก้ไขผลงาน</p></div>}
    {privacy.mine && !privacy.mine.consents.portfolio_share.granted && projects.some(p => p.draft?.shareWork) && <div className={design.info} role="status"><strong>ผลงานที่เปิดไว้ถูกซ่อนอยู่</strong><p>ผู้ชมจะเห็นเมื่อคุณให้ความยินยอมเรื่องการแชร์ Portfolio ในหน้าแก้ไขผลงานหรือ<Link href="/profile">หน้าโปรไฟล์</Link></p></div>}
    <div className={design.toolbar}><label className={design.search}><span className={design.srOnly}>ค้นหาชื่อผลงานหรือทักษะ</span><input type="search" aria-label="ค้นหาชื่อผลงานหรือทักษะ" placeholder="ค้นหาชื่อผลงานหรือทักษะ" value={search} onChange={e => setSearch(e.target.value)} /></label>{!mode.preview && <div className={design.filters} role="group" aria-label="กรองผลงาน">{([['all', 'ทั้งหมด', projects.length], ['selected', 'เลือกในตัวอย่าง', selectedCount], ['new', 'ยังไม่จัดทำ', projects.filter(p => !p.draft).length]] as const).map(([key, label, count]) => <button type="button" key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>{label} <span>{count}</span></button>)}</div>}</div>
    {page?.nextCursor && <p className={design.muted}>ค้นหาและกรองเฉพาะรายการที่โหลดแล้ว โหลดเพิ่มเติมเพื่อดูโครงงานอื่น</p>}
    {error && <div className={design.feedback}><p role="alert" className={design.error}>{error}</p><SessionExpiredLink message={error} /><button className={design.secondary} type="button" disabled={busy} onClick={() => load()}>โหลดรายการล่าสุด</button></div>}
    {busy && <p role="status" className={design.muted}>กำลังโหลดหรือบันทึกข้อมูล…</p>}{notice && <p role="status" className={design.notice}>{notice}</p>}
    {!busy && !error && page && visible.length === 0 && <div className={design.empty}><AppIcon name="portfolio" /><p>{needle ? 'ไม่พบผลงานหรือทักษะที่ค้นหา' : mode.preview || filter === 'selected' ? 'ยังไม่มีผลงานที่เลือกแสดง' : filter === 'new' ? 'ไม่มีโครงงานที่รอจัดทำ' : 'คุณยังไม่มีโครงงานสำหรับจัดทำ Portfolio'}</p>{mode.preview && <button className={design.secondary} type="button" onClick={() => load(false)}>เลือกผลงาน</button>}</div>}
    <div className={design.cards}>{visible.map(p => <ProjectCard key={p.projectId} project={p} preview={mode.preview} pending={busy} edit={() => navigate({ kind: 'edit', project: p })} detail={() => navigate({ kind: 'detail', project: p })} toggle={draft => void toggle(p.projectId, draft)} />)}</div>
    {page?.nextCursor && <button className={design.secondary} type="button" disabled={busy} onClick={() => void more()}>โหลดผลงานเพิ่มเติม</button>}
    {!mode.preview && <p className={design.privacy}><AppIcon name="lock" />ตัวอย่างส่วนตัวเห็นได้เฉพาะคุณ การเลือกแสดงไว้ดูเอง การเปิดรายการ และการเปิด PDF ตั้งค่าแยกกัน</p>}
    <dialog ref={picker} className={design.dialog} aria-labelledby="portfolio-picker-title"><div className={design.dialogHeader}><h2 id="portfolio-picker-title">เลือกโครงงานสำหรับจัดทำผลงาน</h2><button className={design.close} type="button" aria-label="ปิดรายการโครงงาน" onClick={() => picker.current?.close()}><AppIcon name="close" /></button></div><div className={design.dialogBody}>{projects.every(p => p.draft) && <p>ไม่มีโครงงานที่ยังไม่ได้จัดทำผลงานในรายการที่โหลดแล้ว</p>}<div className={design.pickerList}>{projects.filter(p => !p.draft).map(p => <button className={design.secondary} type="button" key={p.projectId} onClick={() => { picker.current?.close(); navigate({ kind: 'edit', project: p }) }}>{p.groupLabel} · {p.courseCode}</button>)}</div>{page?.nextCursor && <button className={design.secondary} type="button" disabled={busy} onClick={() => void more()}>โหลดโครงงานเพิ่มเติม</button>}</div></dialog>
  </section>
}
export default function PortfolioWorkspace() {
  if (!useContext(AccountContext)) return <div className="workspace-notice"><p role="alert">กรุณาเข้าสู่ระบบก่อนใช้หน้านี้</p><a className={design.secondary} href="/">เข้าสู่ระบบ</a></div>
  return <PortfolioBody />
}