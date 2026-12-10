'use client'

import { useContext, useEffect, useId, useRef, useState } from 'react'
import {
  documentAreas, documentTypes, downloadDocument, DocumentHubError, listDocumentProjects, listProjectDocuments,
  reloadProjectsThroughNextPage,
  type DocumentArea, type DocumentType, type HubDocument,
} from '../../api/documentHubApi'
import type { ReportProject } from '../../api/studentReportApi'
import { WorkspaceRoleContext } from '../layout/workspaceRoleContext'
import { WorkspaceAccessContext } from '../layout/workspaceAccessContext'
import { roleLabels } from '../layout/workspaceNavigation'
import { formatPdfSize, savePdfFile } from '../project-requests/pdfFiles'
import ReportReceiptDetails from '../reports/ReportReceiptDetails'
import styles from '../reports/ReportWorkspace.module.css'
import fields from '../continuation/ContinuationWorkspace.module.css'
import { PageHead } from '../ui/Kit'

const MISSING = 'ยังไม่มีข้อมูล'
const dateTime = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })

const areaRoles = { student: 'student', advisor: 'advisor', 'course-manager': 'course_manager', examiner: 'examiner' } as const
// ประเภทที่แต่ละบทบาทมีเส้นทางเปิดจริง ตรงกับกฎใน Backend
const areaTypes: Record<DocumentArea, readonly DocumentType[]> = {
  student: documentTypes.filter((type) => type !== 'similarity' && type !== 'assessment' && type !== 'announcement'),
  advisor: ['report', 'continuation', 'assessment', 'exam', 'appointment', 'correction', 'thesis'],
  'course-manager': documentTypes,
  examiner: ['appointment', 'correction'],
}
const typeLabels: Record<DocumentType, string> = {
  report: 'รายงานโครงงาน', continuation: 'คำขอทำโครงงานต่อ', exam: 'คำขอสอบ',
  similarity: 'ผลตรวจความซ้ำจากภายนอก',
  assessment: 'ผลประเมินการทำโครงงานต่อ', announcement: 'หลักฐานวันประกาศผลสอบ',
  appointment: 'หลักฐานแต่งตั้งกรรมการ', correction: 'ฉบับแก้ไขหลังสอบ', thesis: 'เล่มโครงงาน',
  receipt: 'หลักฐานเข้าเล่มและส่งเล่ม',
}
const statusLabels: Record<DocumentType, Record<string, string>> = {
  report: { awaiting_advisor: 'รอที่ปรึกษาตรวจ', changes_requested: 'ที่ปรึกษาส่งกลับให้แก้ไข', advisor_approved: 'ที่ปรึกษารับรองแล้ว' },
  continuation: { submitted: 'รอบันทึกผล', approved: 'อนุมัติให้ทำโครงงานต่อ', changes_requested: 'ส่งกลับให้แก้ไข', withdrawal_recommended: 'แนะนำให้ถอนรายวิชา (W)' },
  exam: { submitted: 'รอที่ปรึกษารับรอง', advisor_certified: 'ที่ปรึกษารับรองแล้ว รอตรวจเอกสาร', documents_complete: 'เอกสารครบ', changes_requested: 'ส่งกลับให้แก้ไข', eligible: 'มีสิทธิ์สอบ', ineligible: 'ไม่มีสิทธิ์สอบ' },
  similarity: { acceptable: 'พิจารณาแล้วยอมรับได้', revision_required: 'พิจารณาให้กลับแก้ไข' },
  assessment: { meets_normal: 'เข้าเกณฑ์ปกติ', below_normal: 'ไม่เข้าเกณฑ์ปกติ' },
  announcement: { current: 'บันทึกปัจจุบัน', superseded: 'ถูกบันทึกใหม่แทนแล้ว' },
  appointment: { current: 'ฉบับปัจจุบัน', superseded: 'ถูกแทนที่แล้ว' },
  correction: { pending: 'รอตรวจ', accepted: 'ผ่านการตรวจ', changes_required: 'ส่งกลับให้แก้ไข' },
  thesis: { pending: 'รอที่ปรึกษาตรวจ', endorsed: 'ที่ปรึกษารับรองแล้ว', changes_required: 'ที่ปรึกษาส่งกลับให้แก้ไข' },
  receipt: { pending: 'รอผู้ดูแลรายวิชาตรวจรับ', accepted: 'ตรวจรับแล้ว', returned: 'ส่งกลับแก้หลักฐาน' },
}
const fileLabels: Record<string, string> = {
  original: 'ต้นฉบับ', signed: 'ฉบับรับรอง', form: 'แบบคำขอ', manuscript: 'ร่างปริญญานิพนธ์', supporting: 'เอกสารประกอบ',
  evidence: 'หลักฐานผลพิจารณา', appointment: 'หลักฐานแต่งตั้ง', pdf: 'ไฟล์ PDF',
  certification: 'เอกสารที่ที่ปรึกษาลงนาม', report: 'รายงานผลตรวจภายนอก',
  assessment: 'หลักฐานผลประเมิน', exception: 'หลักฐานข้อยกเว้น', announcement: 'หลักฐานประกาศผล',
}
const bindingLabels: Record<string, string> = { approved: 'อนุมัติเข้าเล่ม', changes_required: 'ส่งกลับให้แก้ไข' }
const certificationLabels: Record<string, string> = { certified: 'รับรอง', changes_requested: 'ส่งกลับให้แก้ไข' }
const exceptionLabels: Record<string, string> = { granted: 'ให้ข้อยกเว้นรายกรณี', declined: 'ไม่ให้ข้อยกเว้น' }

const lostAccess = (error: unknown) => error instanceof DocumentHubError && [401, 403, 404].includes(error.status)

function errorMessage(error: unknown) {
  if (error instanceof DocumentHubError) {
    if (error.status === 401) return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
    if (error.status === 403 || error.status === 404) return 'ไม่พบเอกสารที่คุณมีสิทธิ์เข้าถึง'
  }
  return 'เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่'
}

function Time({ value }: { value: string | null }) {
  return value ? <time dateTime={value}>{dateTime.format(new Date(value))}</time> : <>{MISSING}</>
}

function Actor({ label, actor }: { label: string; actor: NonNullable<HubDocument['review']> }) {
  return (
    <p>{label}: {roleLabels[actor.byRole]}
      {actor.byName !== undefined && <>{' · '}{actor.byName ?? MISSING}</>}
      {' · '}<Time value={actor.at} />
    </p>
  )
}

function documentHeading(document: HubDocument) {
  const place = document.type === 'report' ? `รอบที่ ${document.round} ฉบับที่ ${document.version}`
    : document.type === 'similarity' ? `คำขอสอบฉบับที่ ${document.version} ครั้งที่ ${document.sequence}`
    : document.type === 'assessment' ? `คำขอทำต่อฉบับที่ ${document.version} ผลครั้งที่ ${document.sequence}`
    : document.type === 'announcement' ? `บันทึกครั้งที่ ${document.version}`
    : document.type === 'receipt' ? `ฉบับที่ ${document.version} อ้างเล่มฉบับที่ ${document.thesisVersion}`
      : `ฉบับที่ ${document.version}`
  return `${typeLabels[document.type]} · ${place}`
}

function DocumentCard({ area, document, onAccessLost }: { area: DocumentArea; document: HubDocument; onAccessLost: (error: unknown) => void }) {
  const [downloading, setDownloading] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])
  const heading = documentHeading(document)

  async function download(kind: string) {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setDownloading(kind)
    setError('')
    setNotice('')
    try {
      const file = await downloadDocument(area, document, kind, controller.signal)
      if (controller.signal.aborted) return
      savePdfFile(file.blob, file.filename)
      setNotice(`เริ่มดาวน์โหลด${fileLabels[kind]}แล้ว`)
    } catch (failure) {
      if (controller.signal.aborted) return
      // สิทธิ์เปลี่ยนหลังโหลดรายการ ให้ตรวจทั้งรายการใหม่ ไม่ปล่อยข้อมูลค้างบนจอ
      if (lostAccess(failure)) onAccessLost(failure)
      else setError(errorMessage(failure))
    } finally {
      if (!controller.signal.aborted) {
        pending.current = null
        setDownloading(null)
      }
    }
  }

  return (
    <article className={`${styles.panel} ${styles.docRow}`}>
      <div>
      <h2 className={fields.title}>{heading}</h2>
      {document.title && <p className={styles.feedback}>{document.title}</p>}
      <p>{document.type === 'appointment' ? 'เก็บเมื่อ' : document.type === 'assessment' || document.type === 'announcement' ? 'บันทึกเมื่อ' : 'ส่งเมื่อ'}: <Time value={document.occurredAt} /></p>
      {document.submittedByName !== undefined && <p>ผู้ส่ง: {document.submittedByName ?? MISSING}</p>}
      {document.type === 'report' && <ReportReceiptDetails receipt={document.receipt} sourceRound={document.round} />}
      {document.type === 'exam' && (document.certification
        ? <Actor label={`ผลของที่ปรึกษา (${certificationLabels[document.certification.outcome] ?? MISSING})`} actor={document.certification} />
        : <p>ผลของที่ปรึกษา: {MISSING}</p>)}
      {document.review && <Actor label={document.type === 'similarity' || document.type === 'announcement' ? 'ผู้บันทึก' : document.type === 'assessment' ? 'ผู้ประเมิน' : 'ผู้ตรวจ'} actor={document.review} />}
      {document.exception && <Actor label={`ข้อยกเว้น (${exceptionLabels[document.exception.outcome] ?? MISSING})`} actor={document.exception} />}
      {document.binding && <Actor label={`ผลเข้าเล่ม (${bindingLabels[document.binding.outcome] ?? MISSING})`} actor={document.binding} />}
      </div>
      <span className={styles.statusTag}>{statusLabels[document.type][document.status] ?? MISSING}</span>
      <div className={fields.files}>
        {document.files.map((file) => file.bytes === null
          ? <small key={file.kind} className={fields.fileNote}>ยังไม่มี{fileLabels[file.kind]}</small>
          : (
            <button key={file.kind} type="button" className={styles.secondaryButton} disabled={downloading !== null}
              aria-label={`ดาวน์โหลด${fileLabels[file.kind]} ${heading}`} onClick={() => download(file.kind)}>
              {downloading === file.kind ? 'กำลังดาวน์โหลด…' : 'ดาวน์โหลด' + fileLabels[file.kind]}{' · '}{formatPdfSize(file.bytes)}
            </button>
          ))}
      </div>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
    </article>
  )
}

type Page = Awaited<ReturnType<typeof listProjectDocuments>>

// รายการของหนึ่งโครงงานและประเภท ผู้เรียกใส่ key เพื่อเริ่มใหม่เมื่อเปลี่ยนตัวเลือก
function DocumentList({ area, projectId, type }: { area: DocumentArea; projectId: string; type: DocumentType | null }) {
  const [page, setPage] = useState<Page | null>(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [sessionExpired, setSessionExpired] = useState(false)
  const [notice, setNotice] = useState('')
  const [attempt, setAttempt] = useState(0)
  const pending = useRef<AbortController | null>(null)

  function showError(failure: unknown) {
    setError(failure === null ? '' : errorMessage(failure))
    setSessionExpired(failure instanceof DocumentHubError && failure.status === 401)
    if (lostAccess(failure)) {
      pending.current?.abort()
      pending.current = null
      setBusy(false)
      setPage(null)
      setNotice('')
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    pending.current = controller
    listProjectDocuments(area, projectId, type, null, controller.signal).then(
      (result) => { if (!controller.signal.aborted) setPage(result) },
      (failure) => { if (!controller.signal.aborted) showError(failure) },
    ).finally(() => {
      if (!controller.signal.aborted) { pending.current = null; setBusy(false) }
    })
    return () => { controller.abort(); pending.current?.abort(); pending.current = null }
  }, [area, projectId, type, attempt])

  function reload(message = '') {
    pending.current?.abort()
    setBusy(true)
    showError(null)
    setPage(null)
    setNotice(message)
    setAttempt((value) => value + 1)
  }

  async function more() {
    if (pending.current || !page?.nextCursor) return
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    showError(null)
    setNotice('')
    try {
      const next = await listProjectDocuments(area, projectId, type, page.nextCursor, controller.signal)
      if (!controller.signal.aborted) setPage({ documents: [...page.documents, ...next.documents], nextCursor: next.nextCursor })
    } catch (failure) {
      if (controller.signal.aborted) return
      // 409: สิทธิ์หรือข้อมูลก่อนหน้านี้เปลี่ยน server ไม่ต่อหน้าให้ จึงเริ่มรายการใหม่
      if (failure instanceof DocumentHubError && failure.status === 409) reload('รายการเอกสารหรือสิทธิ์เปลี่ยนแล้ว โหลดรายการใหม่ให้จากต้น')
      else showError(failure)
    } finally {
      if (!controller.signal.aborted) { pending.current = null; setBusy(false) }
    }
  }

  return (
    <section className={styles.taskLayout} aria-busy={busy}>
      <div className={styles.listBar}>
        {notice && <p role="status">{notice}</p>}
        {busy && !page && <p role="status">กำลังโหลดรายการเอกสาร…</p>}
        {page && <p>แสดง {page.documents.length} รายการ{page.nextCursor ? ' (ยังมีรายการก่อนหน้า)' : ''}</p>}
        {error && <p role="alert" className={styles.error}>{error}</p>}
        {sessionExpired && <a href="/">เข้าสู่ระบบอีกครั้ง</a>}
        {page && page.documents.length === 0 && <p className={styles.emptyState}>ยังไม่มีเอกสารประเภทนี้ที่คุณเปิดได้ในโครงงานนี้</p>}
        {!busy && <button type="button" className={styles.secondaryButton} onClick={() => reload()}>โหลดรายการล่าสุด</button>}
      </div>
      {page?.documents.map((document) => (
        <DocumentCard key={document.key} area={area} document={document} onAccessLost={(failure) => {
          // 401 ไม่มีอะไรให้โหลดต่อ ส่วน 403/404 ของไฟล์เดียวอาจเป็นสิทธิ์บางส่วน จึงโหลดรายการใหม่ตามสิทธิ์ปัจจุบัน
          if (failure instanceof DocumentHubError && failure.status === 401) showError(failure)
          else reload('สิทธิ์เปิดไฟล์เปลี่ยนแล้ว โหลดรายการใหม่ให้ตามสิทธิ์ปัจจุบัน')
        }} />
      ))}
      {page?.nextCursor && <button type="button" className={`${styles.secondaryButton} ${styles.more}`} disabled={busy} onClick={more}>ดูเอกสารเพิ่มเติม</button>}
    </section>
  )
}

// ตัวเลือกโครงงานตามความเกี่ยวข้องของบทบาทที่เลือก และตัวกรองประเภทเอกสาร
function AreaDocuments({ area }: { area: DocumentArea }) {
  const [projects, setProjects] = useState<ReportProject[] | null>(null)
  const [cursor, setCursor] = useState<string | null>(null)
  const [selected, setSelected] = useState('')
  const [type, setType] = useState<DocumentType | null>(null)
  const [busy, setBusy] = useState(true)
  const [failure, setFailure] = useState<unknown>(null)
  const [attempt, setAttempt] = useState(0)
  const [notice, setNotice] = useState('')
  const pending = useRef<AbortController | null>(null)
  // ผู้ใช้เปลี่ยนโครงงานได้ระหว่างโหลดเพิ่ม จึงต้องอ่านค่าที่เลือกล่าสุดตอนคำตอบมาถึง
  const selectedRef = useRef('')
  const id = useId()

  function choose(projectId: string) {
    selectedRef.current = projectId
    setSelected(projectId)
    setNotice('')
  }

  useEffect(() => {
    const controller = new AbortController()
    pending.current = controller
    listDocumentProjects(area, null, controller.signal).then(
      (page) => {
        if (controller.signal.aborted) return
        setProjects(page.projects)
        setCursor(page.nextCursor)
        choose(page.projects[0]?.projectId ?? '')
      },
      (error) => { if (!controller.signal.aborted) setFailure(error) },
    ).finally(() => { if (!controller.signal.aborted) { pending.current = null; setBusy(false) } })
    return () => { controller.abort(); pending.current?.abort(); pending.current = null }
  }, [area, attempt])

  function reload() {
    pending.current?.abort()
    setProjects(null)
    choose('')
    setFailure(null)
    setBusy(true)
    setAttempt((value) => value + 1)
  }

  async function more() {
    if (pending.current || !cursor || !projects) return
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    setFailure(null)
    try {
      // แทนรายการทั้งชุดด้วยสิทธิ์ปัจจุบัน ไม่ต่อท้ายรายการเดิมที่อาจหมดสิทธิ์แล้ว
      const result = await reloadProjectsThroughNextPage(area, projects.length, () => selectedRef.current, controller.signal)
      if (!controller.signal.aborted) {
        setProjects(result.projects)
        setCursor(result.nextCursor)
        const current = selectedRef.current
        if (current && !result.projects.some((project) => project.projectId === current)) {
          // ถอดการเลือก เอกสารและคำขอที่ค้างของโครงงานนั้นถูกยกเลิกเมื่อ DocumentList หายไป
          choose('')
          setNotice('โครงงานที่เลือกไว้ไม่อยู่ในสิทธิ์ปัจจุบันแล้ว กรุณาเลือกโครงงานใหม่')
        }
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        if (lostAccess(error)) {
          setProjects(null)
          choose('')
        }
        setFailure(error)
      }
    } finally {
      if (!controller.signal.aborted) { pending.current = null; setBusy(false) }
    }
  }

  return (
    <div className={styles.taskWorkspace}>
      {busy && !projects && <p role="status">กำลังโหลดโครงงาน…</p>}
      {failure !== null && <p role="alert" className={styles.error}>{errorMessage(failure)}</p>}
      {failure instanceof DocumentHubError && failure.status === 401 && <a href="/">เข้าสู่ระบบอีกครั้ง</a>}
      {!busy && failure !== null && <button type="button" className={styles.secondaryButton} onClick={reload}>โหลดโครงงานใหม่</button>}
      {notice && projects && projects.length > 0 && <p role="status">{notice}</p>}
      {projects && projects.length === 0 && <p className={styles.emptyState}>ไม่มีโครงงานที่คุณเปิดเอกสารได้ในบทบาทนี้</p>}
      {projects && projects.length > 0 && (
        <>
          <div className={styles.selectors}>
            <div className={styles.projectPicker}>
              <label htmlFor={id + '-project'}>โครงงาน</label>
              <select id={id + '-project'} value={selected} onChange={(event) => choose(event.target.value)}>
                {!selected && <option value="" disabled>เลือกโครงงาน</option>}
                {projects.map((project) => <option key={project.projectId} value={project.projectId}>
                  {project.groupLabel} · {project.courseCode} · เทอม {project.termCode}/{project.academicYear}
                </option>)}
              </select>
            </div>
            <div className={styles.projectPicker}>
              <label htmlFor={id + '-type'}>ประเภทเอกสาร</label>
              <select id={id + '-type'} value={type ?? ''} onChange={(event) => setType((event.target.value || null) as DocumentType | null)}>
                <option value="">ทุกประเภท</option>
                {areaTypes[area].map((value) => <option key={value} value={value}>{typeLabels[value]}</option>)}
              </select>
            </div>
          </div>
          {cursor && <button type="button" className={styles.secondaryButton} disabled={busy} onClick={more}>โหลดโครงงานเพิ่มเติม</button>}
          {selected && <DocumentList key={`${selected}:${type ?? 'all'}`} area={area} projectId={selected} type={type} />}
        </>
      )}
    </div>
  )
}

export default function DocumentHistoryWorkspace() {
  const access = useContext(WorkspaceAccessContext)
  const workspace = useContext(WorkspaceRoleContext)
  const areas = documentAreas.filter((area) => access?.roles.includes(areaRoles[area]))
  const [chosen, setChosen] = useState<DocumentArea | null>(null)
  const area = workspace ? areas.find((value) => areaRoles[value] === workspace.role) : chosen !== null && areas.includes(chosen) ? chosen : areas[0]
  const id = useId()

  return (
    <section aria-labelledby={id + '-title'}>
      <PageHead id={id + '-title'} title="เอกสารย้อนหลังของโครงงาน"><p>เห็นเฉพาะเอกสารตามสิทธิ์ของบทบาทที่เลือก</p></PageHead>
      {access === null && !workspace?.accessFailed && <p role="status">กำลังตรวจสิทธิ์…</p>}
      {access !== null && !area && <p role="alert">พื้นที่ทำงานนี้ไม่มีสิทธิ์เปิดเอกสารโครงงาน</p>}
      <div className={styles.stack}>
      {areas.length > 1 && (
        <div className={styles.projectPicker}>
          <label htmlFor={id + '-area'}>ดูในบทบาท</label>
          <select id={id + '-area'} value={area ?? ''} onChange={(event) => { const next = event.target.value as DocumentArea; if (workspace) workspace.setRole(areaRoles[next]); else setChosen(next) }}>
            {!area && <option value="" disabled>เลือกบทบาทที่เปิดเอกสารได้</option>}
            {areas.map((value) => <option key={value} value={value}>{roleLabels[areaRoles[value]]}</option>)}
          </select>
        </div>
      )}
      {area && <AreaDocuments key={area} area={area} />}
      </div>
    </section>
  )
}
