'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { downloadPortfolioAttachment, getPortfolioDraft, PortfolioError, portfolioErrorMessage, savePortfolioDraft, savePortfolioSharing, updatePortfolioAttachment, type PortfolioDraft, type PortfolioEditorDraft, type PortfolioProject } from '../../api/portfolioApi'
import { getReportPdfInputError } from '../../api/reportFile'
import { PrivacyError, privacyErrorMessage, setConsent } from '../../api/privacyApi'
import { ConsentCheckbox } from '../privacy/PrivacyDialog'
import { usePrivacy } from '../privacy/usePrivacy'
import { savePdfFile } from '../project-requests/pdfFiles'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import { useWorkspaceDraft } from '../layout/workspaceDraftContext'
import PortfolioSkillPicker from './PortfolioSkillPicker'
import { portfolioSkillsError } from './portfolioSkills'
import AppIcon from '../ui/AppIcon'
import design from './PortfolioWorkspace.module.css'
import FileDrop from '../ui/FileDrop'

type Fields = { title: string; summary: string; contribution: string; collaborators: string; skills: string[] }
type Sharing = { shareWork: boolean; shareFile: boolean }
const fieldsFor = (draft: PortfolioEditorDraft | null, title: string): Fields => ({ title: draft?.title ?? title, summary: draft?.summary ?? '', contribution: draft?.contribution ?? '', collaborators: draft?.collaborators ?? '', skills: draft?.skills ?? [] })
const updatedTime = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })
export default function PortfolioDraftEditor({ project, onSaved, onBack, onPreview }: { project: PortfolioProject; onSaved: (draft: PortfolioDraft | null) => void; onBack: () => void; onPreview: () => void }) {
  const [draft, setDraft] = useState<PortfolioEditorDraft | null | undefined>(undefined)
  const [fields, setFields] = useState<Fields>(() => fieldsFor(null, project.groupLabel))
  const [sharing, setSharing] = useState<Sharing>({ shareWork: false, shareFile: false })
  const [file, setFile] = useState<File | null>(null)
  const [rights, setRights] = useState(false)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [conflict, setConflict] = useState(false)
  const [reload, setReload] = useState(0)
  const [chooseSkills, setChooseSkills] = useState(false)
  const [removeAttachment, setRemoveAttachment] = useState(false)
  const [agreed, setAgreed] = useState(false)
  const privacy = usePrivacy()
  const needsShareConsent = privacy.mine !== null && !privacy.mine.consents.portfolio_share.granted
  const hiddenByConsent = needsShareConsent && draft?.shareWork === true
  const pending = useRef<AbortController | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const { setDirty } = useWorkspaceDraft()
  const id = useId()
  const contentChanged = draft !== undefined && JSON.stringify(fields) !== JSON.stringify(fieldsFor(draft, project.groupLabel))
  const sharingChanged = Boolean(draft) && (sharing.shareWork !== draft?.shareWork || sharing.shareFile !== draft?.shareFile)
  const unsaved = draft !== undefined && (contentChanged || sharingChanged || file !== null || rights)
  useEffect(() => { setDirty(unsaved); return () => setDirty(false) }, [setDirty, unsaved])
  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [])
  useEffect(() => {
    const controller = new AbortController()
    pending.current = controller
    getPortfolioDraft(project.projectId, controller.signal).then(data => {
      if (controller.signal.aborted) return
      setDraft(data); setFields(fieldsFor(data, project.groupLabel))
      setSharing({ shareWork: data?.shareWork ?? false, shareFile: data?.shareFile ?? false })
    }, failure => { if (!controller.signal.aborted) setError(portfolioErrorMessage(failure)) })
      .finally(() => { if (!controller.signal.aborted) { pending.current = null; setBusy(false) } })
    return () => { pending.current?.abort(); pending.current = null }
  }, [project.projectId, project.groupLabel, reload])
  async function persist(write: (signal: AbortSignal) => Promise<void>, confirmation: string, kind: 'content' | 'sharing' | 'file') {
    if (pending.current || conflict) return
    const controller = new AbortController(); pending.current = controller
    setBusy(true); setError(''); setMessage('')
    let saved = false
    try {
      await write(controller.signal); saved = true
      if (controller.signal.aborted) return
      const latest = await getPortfolioDraft(project.projectId, controller.signal)
      if (controller.signal.aborted) return
      if (!latest) throw new PortfolioError(409)
      setDraft(latest)
      if (kind === 'content') setFields(fieldsFor(latest, project.groupLabel))
      if (kind === 'sharing') setSharing({ shareWork: latest.shareWork, shareFile: latest.shareFile })
      if (kind === 'file') {
        setFile(null); setRights(false); setSharing(current => ({ ...current, shareFile: false }))
        if (fileInput.current) fileInput.current.value = ''
      }
      setRemoveAttachment(false); setMessage(confirmation); onSaved(latest)
    } catch (failure) {
      if (!controller.signal.aborted) {
        if (failure instanceof PortfolioError && failure.code !== 'CONSENT_REQUIRED' && [401, 403, 404].includes(failure.status)) setDraft(undefined)
        if (saved || failure instanceof PortfolioError && failure.status === 409) setConflict(true)
        if (failure instanceof PrivacyError || failure instanceof PortfolioError && failure.code === 'CONSENT_REQUIRED') { setAgreed(false); privacy.reload() }
        setError(saved ? 'โหลดฉบับที่บันทึกไม่สำเร็จ คัดลอกข้อความที่แก้ไขก่อนโหลดฉบับล่าสุด'
          : failure instanceof PrivacyError ? privacyErrorMessage(failure) : portfolioErrorMessage(failure))
      }
    } finally { if (!controller.signal.aborted) { pending.current = null; setBusy(false) } }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (draft === undefined) return
    const skills = fields.skills.map(s => s.trim()), validation = portfolioSkillsError(skills)
    if (validation) { setError(validation); return }
    if (![fields.title, fields.summary, fields.contribution].every(s => s.trim())) { setError('กรอกชื่อ สรุปผลงาน และบทบาทของคุณให้ครบ'); return }
    await persist(signal => savePortfolioDraft(project.projectId, { revision: draft?.revision ?? 0, title: fields.title.trim(), summary: fields.summary.trim(), contribution: fields.contribution.trim(), collaborators: fields.collaborators.trim() || null, skills }, signal), 'บันทึกข้อมูลผลงานแล้ว การเปิดชมยังใช้การตั้งค่าเดิม', 'content')
  }
  function share(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft) return
    const version = privacy.notice?.version
    const consentNow = needsShareConsent && sharing.shareWork
    if (consentNow && (!agreed || !version)) return
    void persist(async signal => {
      if (consentNow) privacy.setMine(await setConsent('portfolio_share', true, version!, signal))
      if (sharingChanged) await savePortfolioSharing(project.projectId, draft.revision, sharing, signal)
    }, 'บันทึกการตั้งค่าเปิดชมแล้ว', 'sharing')
  }
  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft) return
    const validation = getReportPdfInputError(file)
    if (!file || validation || !rights) { setMessage(''); setError(validation ?? 'กรุณายืนยันว่าคุณมีสิทธิ์เผยแพร่ไฟล์นี้'); return }
    void persist(signal => updatePortfolioAttachment(project.projectId, draft.revision, file, signal), 'บันทึกไฟล์ผลงานแล้ว สิทธิ์ดาวน์โหลดไฟล์ใหม่ยังปิดอยู่', 'file')
  }
  async function download() {
    if (pending.current || !draft) return
    const controller = new AbortController(); pending.current = controller; setBusy(true); setError(''); setMessage('')
    try {
      const response = await downloadPortfolioAttachment(project.projectId, controller.signal)
      if (!controller.signal.aborted) { savePdfFile(response.blob, response.filename); setMessage('เริ่มดาวน์โหลดไฟล์ PDF แล้ว') }
    } catch (failure) {
      if (controller.signal.aborted) return
      setError(portfolioErrorMessage(failure))
      if (failure instanceof PortfolioError && failure.status === 403) setDraft(undefined)
      else if (failure instanceof PortfolioError && failure.status === 404) {
        try { const latest = await getPortfolioDraft(project.projectId, controller.signal); if (!controller.signal.aborted) { setDraft(latest); setSharing(current => ({ ...current, shareFile: latest?.shareFile ?? false })) } }
        catch (refresh) { if (!controller.signal.aborted && refresh instanceof PortfolioError && [401, 403, 404].includes(refresh.status)) setDraft(undefined) }
      }
    } finally { if (!controller.signal.aborted) { pending.current = null; setBusy(false) } }
  }
  function refresh() {
    if (pending.current) return
    if (unsaved && !window.confirm('โหลดฉบับล่าสุดจะทิ้งข้อมูลที่ยังไม่บันทึก คัดลอกข้อความที่ต้องการเก็บก่อน ต้องการโหลดหรือไม่?')) return
    setDraft(undefined); setDirty(false); setError(''); setMessage(''); setConflict(false); setFile(null); setRights(false); setRemoveAttachment(false); setBusy(true); setReload(n => n + 1)
  }
  const disabled = busy || conflict
  return <section className={design.workspace} aria-busy={busy}>
    <button className={design.back} type="button" onClick={onBack} disabled={busy}>← กลับไปจัดการผลงาน</button>
    <header className="page-header"><div className={design.eyebrow}>พื้นที่ผลงานของคุณ</div><h1 ref={heading} tabIndex={-1}>{project.draft ? 'แก้ไขผลงาน' : 'จัดทำผลงาน'}</h1><p>เพิ่มบทบาท ทักษะ และหลักฐานของคุณในโครงงานนี้</p></header>
    {busy && <p role="status">กำลังดำเนินการ…</p>}
    {error && <p className={design.error} role="alert">{error}</p>}<SessionExpiredLink message={error} />
    {message && <p className={design.notice} role="status">{message}</p>}
    {draft !== undefined && <>
      <nav className={design.sectionNav} aria-label="ส่วนของฟอร์ม"><a href={'#' + id + '-content'}>1 · ข้อมูลผลงาน</a><a href={'#' + id + '-file'}>2 · ไฟล์ PDF</a><a href={'#' + id + '-sharing'}>3 · การเปิดชม</a></nav>
      <div className={design.editorLayout}><div className={design.editorColumn}>
        <section className={design.panel} id={id + '-content'}><div className={design.eyebrow}>ขั้นที่ 1 · ข้อมูลผลงาน</div><h2>เรื่องราวและบทบาทของคุณ</h2><p className={design.muted}>{project.groupLabel} · {project.courseCode} · เทอม {project.termCode}/{project.academicYear}</p>
          <form className={design.editorForm} onSubmit={e => void save(e)}>
            <label htmlFor={id + '-title'}>ชื่อผลงาน *</label><input id={id + '-title'} name="title" value={fields.title} onChange={e => setFields(s => ({ ...s, title: e.target.value }))} maxLength={200} required disabled={disabled} /><small>ไม่เกิน 200 ตัวอักษร</small>
            <label htmlFor={id + '-summary'}>สรุปผลงาน *</label><textarea id={id + '-summary'} name="summary" value={fields.summary} onChange={e => setFields(s => ({ ...s, summary: e.target.value }))} maxLength={2000} rows={4} required disabled={disabled} /><small>อธิบายผลงานให้ผู้ชมเข้าใจ · ไม่เกิน 2,000 ตัวอักษร</small>
            <label htmlFor={id + '-contribution'}>บทบาทและหน้าที่ของฉัน *</label><textarea id={id + '-contribution'} name="contribution" value={fields.contribution} onChange={e => setFields(s => ({ ...s, contribution: e.target.value }))} maxLength={1000} rows={3} required disabled={disabled} /><small>ระบุส่วนที่คุณลงมือทำ · ไม่เกิน 1,000 ตัวอักษร</small>
            <div className={design.fieldLabel} id={id + '-skills'}>ทักษะที่ใช้ *</div><div className={design.skillsBox} role="group" aria-labelledby={id + '-skills'}><ul className={design.skills}>{fields.skills.map(skill => <li key={skill}>{skill}</li>)}</ul><button type="button" className={design.back} disabled={disabled} onClick={() => setChooseSkills(true)}>＋ เลือกทักษะ</button></div><small>เลือกได้ 1–10 ทักษะ ทักษะละไม่เกิน 60 ตัวอักษร</small>
            <label htmlFor={id + '-collaborators'}>ผู้ร่วมสร้าง (ถ้ามี)</label><input id={id + '-collaborators'} name="collaborators" value={fields.collaborators} onChange={e => setFields(s => ({ ...s, collaborators: e.target.value }))} maxLength={500} disabled={disabled} />
            <div className={design.formActions}><small>{contentChanged ? 'มีการแก้ไขที่ยังไม่ได้บันทึก' : draft ? 'บันทึกข้อมูลแล้ว' : 'ยังไม่ได้บันทึกผลงาน'}</small><button className={design.primary} type="submit" disabled={disabled}>บันทึกข้อมูลผลงาน</button></div>
          </form>
        </section>
        <section className={design.panel} id={id + '-file'}><div className={design.eyebrow}>ขั้นที่ 2 · ไฟล์ประกอบ</div><h2>ไฟล์ PDF ของผลงาน</h2><p className={design.muted}>หนึ่งไฟล์ต่อผลงาน ขนาดไม่เกิน 5 MiB</p>
          {!draft ? <p className={design.info}>บันทึกข้อมูลผลงานในขั้นที่ 1 ก่อนแนบไฟล์</p> : <>
            {draft.hasAttachment && <><div className={design.fileCard}><AppIcon name="documents" /><div><strong>ไฟล์ PDF ที่แนบไว้</strong><small>{draft.shareFile ? 'เปิดให้ดาวน์โหลด' : 'ยังไม่เปิดให้ดาวน์โหลด'}</small></div></div><div className={design.attachmentActions}><button type="button" className={design.secondary} disabled={busy} onClick={() => void download()}>ดาวน์โหลด PDF ที่แนบ</button><button type="button" className={design.secondary} disabled={disabled} onClick={() => setRemoveAttachment(true)}>ลบไฟล์</button></div></>}
            {removeAttachment ? <div className={design.info}><p>ลบ PDF ที่แนบกับผลงานนี้หรือไม่ ข้อมูลผลงานจะยังอยู่</p><div className={design.attachmentActions}><button type="button" className={design.primary} disabled={disabled} onClick={() => void persist(signal => updatePortfolioAttachment(project.projectId, draft.revision, null, signal), 'ลบไฟล์ผลงานแล้ว', 'file')}>ยืนยันลบไฟล์</button><button type="button" className={design.secondary} onClick={() => setRemoveAttachment(false)}>ยกเลิก</button></div></div> : <form className={design.editorForm} onSubmit={upload}>
              <label htmlFor={id + '-pdf'}>{draft.hasAttachment ? 'เลือก PDF สำหรับแทนที่' : 'เลือกไฟล์ PDF'}</label><FileDrop key={draft.revision} ref={fileInput} id={id + '-pdf'} name="pdf" required disabled={disabled} onChange={e => setFile(e.target.files?.[0] ?? null)} />
              <label className={design.attachmentConsent}><input type="checkbox" name="rights" checked={rights} onChange={e => setRights(e.target.checked)} required disabled={disabled} />ฉันยืนยันว่ามีสิทธิ์เผยแพร่ไฟล์นี้</label>
              <div className={design.formActions}><small>เมื่อแทนที่ไฟล์ สิทธิ์ดาวน์โหลดของไฟล์ใหม่จะปิดไว้ก่อน</small><button type="submit" className={design.secondary} disabled={disabled}>{draft.hasAttachment ? 'แทนที่ไฟล์' : 'แนบไฟล์'}</button></div>
            </form>}
          </>}
        </section>
        <section className={design.panel} id={id + '-sharing'}><div className={design.eyebrow}>ขั้นที่ 3 · ตั้งค่าการเปิดชม</div><h2>ใครเปิดผลงานและไฟล์ได้บ้าง</h2><p className={design.muted}>ผู้ชมคือนักศึกษาภายในที่เข้าสู่ระบบและยืนยันสถานะแล้ว</p>
          {!draft ? <p className={design.info}>บันทึกข้อมูลผลงานก่อนตั้งค่าการเปิดชม</p> : <form onSubmit={share}>
            {hiddenByConsent && <p className={design.info}>ผลงานนี้ตั้งค่าเปิดไว้ แต่ยังถูกซ่อนจากผู้ชมจนกว่าคุณจะให้ความยินยอมด้านล่าง</p>}
            <fieldset className={design.sharingOptions} disabled={disabled}><legend className={design.srOnly}>การเปิดชมภายใน</legend>
              <label className={design.shareOption}><input type="checkbox" checked={sharing.shareWork} onChange={e => setSharing(s => ({ shareWork: e.target.checked, shareFile: e.target.checked && s.shareFile }))} /><span><strong>เปิดให้ผู้มีสิทธิ์ชมผลงานนี้</strong><small>แสดงข้อมูลผลงานและทักษะที่คุณบันทึก ไม่รวมเอกสารรายวิชา</small></span></label>
              <label className={design.shareOption}><input type="checkbox" checked={sharing.shareFile} disabled={!sharing.shareWork || !draft.hasAttachment} onChange={e => setSharing(s => ({ ...s, shareFile: e.target.checked }))} /><span><strong>อนุญาตให้ดาวน์โหลด PDF ของผลงานนี้</strong><small>{!draft.hasAttachment ? 'แนบ PDF ก่อนตั้งสิทธิ์ดาวน์โหลด' : !sharing.shareWork ? 'เปิดรายการผลงานก่อน จึงจะเปิดไฟล์ได้' : 'ตั้งค่าแยกจากการเปิดรายการผลงาน'}</small></span></label>
              {needsShareConsent && sharing.shareWork && privacy.notice && <ConsentCheckbox text={privacy.notice.content.consents.portfolio_share} note="ปุ่มบันทึกจะกดได้เมื่อติ๊กยินยอมแล้ว" checked={agreed} onChange={setAgreed} />}
              <div className={design.formActions}><small>ปิดสิทธิ์ภายหลังได้ แต่เรียกคืนสำเนาที่ดาวน์โหลดไปแล้วไม่ได้</small><button className={design.secondary} type="submit" disabled={needsShareConsent && sharing.shareWork ? !agreed : !sharingChanged}>บันทึกการเปิดชม</button></div>
            </fieldset>
          </form>}
        </section>
      </div><aside className={`${design.panel} ${design.editorSide}`}><h2>สถานะที่บันทึกแล้ว</h2><dl className={design.statusList}><div><dt>ข้อมูลผลงาน</dt><dd>{draft ? 'บันทึกแล้ว' : 'ยังไม่บันทึก'}</dd></div><div><dt>ไฟล์ PDF</dt><dd>{draft?.hasAttachment ? 'แนบแล้ว' : 'ยังไม่แนบ'}</dd></div><div><dt>รายการผลงาน</dt><dd>{hiddenByConsent ? 'ซ่อนอยู่ รอความยินยอม' : draft?.shareWork ? 'เปิดชมภายใน' : 'เฉพาะฉัน'}</dd></div><div><dt>ดาวน์โหลด PDF</dt><dd>{draft?.shareFile ? 'เปิด' : 'ปิด'}</dd></div></dl>{draft?.updatedAt && <p className={design.muted}>บันทึกล่าสุด <time dateTime={draft.updatedAt}>{updatedTime.format(new Date(draft.updatedAt))}</time></p>}<button type="button" className={design.secondary} disabled={!draft || busy} onClick={onPreview}>ดูตัวอย่างผลงาน</button><button type="button" className={design.secondary} disabled={busy} onClick={onBack}>กลับไปจัดการผลงาน</button><p className={design.muted}>การบันทึกข้อมูลไม่ได้เปิดเผยผลงานอัตโนมัติ</p></aside></div>
    </>}
    {!busy && (conflict || draft === undefined) && <button type="button" className={design.secondary} onClick={refresh}>โหลดฉบับล่าสุด</button>}
    {chooseSkills && <PortfolioSkillPicker value={fields.skills} onApply={skills => setFields(s => ({ ...s, skills }))} onClose={() => setChooseSkills(false)} />}
  </section>
}