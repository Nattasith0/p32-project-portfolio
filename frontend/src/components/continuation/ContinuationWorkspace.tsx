'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import {
  ContinuationError, downloadContinuationPdf, listContinuation, recordContinuation, submitContinuation,
  type Area, type ContinuationFileKind, type ContinuationRequest, type Decision,
} from '../../api/continuationApi'
import { getReportPdfInputError } from '../../api/reportFile'
import { reloadThroughNextPage } from '../../api/requestPages'
import { formatPdfSize, savePdfFile } from '../project-requests/pdfFiles'
import StudentProjectWorkspace from '../project-requests/StudentProjectWorkspace'
import styles from '../reports/ReportWorkspace.module.css'
import ContinuationAssessments from './ContinuationAssessments'
import continuation from './ContinuationWorkspace.module.css'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import { continuationErrorMessage as errorMessage, dateTime, continuationStatusLabels as labels } from './continuationMessages'
import FileDrop from '../ui/FileDrop'
import { PageHead, Picks, Split } from '../ui/Kit'

function UploadForm({ initialText = '', decision = false, submit, onSaved }: {
  initialText?: string
  decision?: boolean
  submit: (text: string, file: File, outcome: Decision, signal: AbortSignal) => Promise<void>
  onSaved: () => void
}) {
  const id = useId()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current) return
    const form = new FormData(event.currentTarget)
    const file = form.get('pdf')
    const text = String(form.get('text') ?? '').trim()
    const outcome = form.get('outcome') as Decision
    const invalidPdf = file instanceof File ? getReportPdfInputError(file) : 'กรุณาเลือกไฟล์ PDF'
    if (!(file instanceof File) || invalidPdf) {
      setError(invalidPdf ?? 'กรุณาเลือกไฟล์ PDF')
      return
    }
    if (!text) {
      setError(decision ? 'กรุณาระบุรายละเอียดผลพิจารณา' : 'กรุณากรอกชื่อโครงงาน')
      return
    }
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    setError('')
    try {
      await submit(text, file, outcome, controller.signal)
      if (!controller.signal.aborted) onSaved()
    } catch (error) {
      if (!controller.signal.aborted) setError(errorMessage(error))
    } finally {
      if (!controller.signal.aborted) {
        pending.current = null
        setBusy(false)
      }
    }
  }

  return (
    <form className={styles.form} onSubmit={save} aria-busy={busy}>
      {decision && <>
        <label htmlFor={id + '-outcome'}>ผลพิจารณาตามเอกสาร</label>
        <select id={id + '-outcome'} className={continuation.control} name="outcome" required disabled={busy} defaultValue="">
          <option value="" disabled>เลือกผลพิจารณา</option>
          <option value="approved">{labels.approved}</option>
          <option value="changes_requested">{labels.changes_requested}</option>
          <option value="withdrawal_recommended">{labels.withdrawal_recommended}</option>
        </select>
      </>}
      <label htmlFor={id + '-text'}>{decision ? 'รายละเอียดผลพิจารณา' : 'ชื่อโครงงาน'}</label>
      {decision
        ? <textarea id={id + '-text'} name="text" rows={3} maxLength={2000} required disabled={busy} />
        : <input id={id + '-text'} className={continuation.control} name="text" defaultValue={initialText} maxLength={200} required disabled={busy} />}
      <label htmlFor={id + '-pdf'}>{decision ? 'หลักฐานผลพิจารณา (PDF)' : 'แบบคำขอและเอกสารประกอบ (PDF)'}</label>
      <FileDrop id={id + '-pdf'} name="pdf" aria-describedby={id + '-hint'} required disabled={busy} />
      <small id={id + '-hint'}>{decision ? 'แนบเอกสารจากผู้มีอำนาจพิจารณา' : 'รวมแบบคำขอที่มีความเห็นที่ปรึกษาและร่างปริญญานิพนธ์เป็นไฟล์เดียว'} ขนาดไม่เกิน 5 MiB</small>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      <SessionExpiredLink message={error} />
      <button className={styles.primaryButton} disabled={busy} type="submit">
        {busy ? 'กำลังบันทึก…' : decision ? 'บันทึกผลพิจารณา' : 'ส่งคำขอ'}
      </button>
    </form>
  )
}

const fileLabels: Record<ContinuationFileKind, string> = {
  form: 'แบบคำขอ',
  evidence: 'หลักฐานผลพิจารณา',
}

function ContinuationFiles({ area, item }: { area: Area; item: ContinuationRequest }) {
  const [downloading, setDownloading] = useState<ContinuationFileKind | null>(null)
  const [error, setError] = useState('')
  const [sessionExpired, setSessionExpired] = useState(false)
  const [notice, setNotice] = useState('')
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])

  // ผลพิจารณาทุกครั้งมีหลักฐาน ข้อมูลจาก API รุ่นก่อนจึงใช้สถานะแทน metadata ได้
  const hasEvidence = item.files?.hasEvidencePdf ?? item.status !== 'submitted'
  const sizes: Record<ContinuationFileKind, number | null> = {
    form: item.files?.formPdfBytes ?? null,
    evidence: item.files?.evidencePdfBytes ?? null,
  }

  async function download(kind: ContinuationFileKind) {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setDownloading(kind)
    setError('')
    setSessionExpired(false)
    setNotice('')
    try {
      const file = await downloadContinuationPdf(area, item, kind, controller.signal)
      if (controller.signal.aborted) return
      savePdfFile(file.blob, file.filename)
      setNotice(`เริ่มดาวน์โหลด${fileLabels[kind]} ฉบับที่ ${item.versionNumber} แล้ว`)
    } catch (failure) {
      if (controller.signal.aborted) return
      setError(errorMessage(failure))
      setSessionExpired(failure instanceof ContinuationError && failure.status === 401)
    } finally {
      if (!controller.signal.aborted) {
        pending.current = null
        setDownloading(null)
      }
    }
  }

  const kinds: ContinuationFileKind[] = hasEvidence ? ['form', 'evidence'] : ['form']
  return (
    <>
      <div className={continuation.files}>
        {kinds.map((kind) => (
          <button key={kind} type="button" className={styles.secondaryButton} disabled={downloading !== null}
            aria-label={`ดาวน์โหลด${fileLabels[kind]} ฉบับที่ ${item.versionNumber}`} onClick={() => download(kind)}>
            {downloading === kind ? 'กำลังดาวน์โหลด…' : 'ดาวน์โหลด' + fileLabels[kind]}
            {sizes[kind] !== null && <>{' · '}{formatPdfSize(sizes[kind])}</>}
          </button>
        ))}
        {!hasEvidence && area !== 'advisor' && <small className={continuation.fileNote}>ยังไม่มีหลักฐานผลพิจารณา</small>}
      </div>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {sessionExpired && <a href="/">เข้าสู่ระบบอีกครั้ง</a>}
    </>
  )
}

function RequestCard({ area, item, onSaved }: { area: Area; item: ContinuationRequest; onSaved: () => void }) {
  return (
    <article className={`${styles.panel} ${area === 'student' ? '' : continuation.staffCard}`}>
      <div>
      <h3 className={continuation.title}>{item.title}</h3>
      <p>{item.groupLabel} · {item.courseCode} · เทอม {item.termCode}/{item.academicYear}</p>
      <dl className={styles.details}>
        <div><dt>สถานะ</dt><dd><span className={styles.statusTag}>{labels[item.status]}</span></dd></div>
        <div><dt>ฉบับ</dt><dd>{item.versionNumber}</dd></div>
        <div><dt>วันที่ยื่น</dt><dd><time dateTime={item.submittedAt}>{dateTime.format(new Date(item.submittedAt))}</time></dd></div>
        {item.submittedByName && <div><dt>ผู้ยื่น</dt><dd>{item.submittedByName}</dd></div>}
        {item.recordedAt && <div><dt>วันที่บันทึกผล</dt><dd><time dateTime={item.recordedAt}>{dateTime.format(new Date(item.recordedAt))}</time></dd></div>}
        {item.recordedAt && <div><dt>ผู้บันทึกผล</dt><dd>ผู้ดูแลรายวิชา</dd></div>}
      </dl>
      {item.note && <p className={styles.feedback}>{item.note}</p>}
      <ContinuationFiles area={area} item={item} />
      </div>
      <div>
      {area !== 'student' && <ContinuationAssessments area={area} item={item} onSaved={onSaved} />}
      {area === 'course-manager' && item.status === 'submitted' && (
        <details className={continuation.decision}>
          <summary>บันทึกผลตามเอกสาร</summary>
          <UploadForm decision onSaved={onSaved} submit={(note, file, outcome, signal) => recordContinuation(item.requestId, outcome, note, file, signal)} />
        </details>
      )}
      </div>
    </article>
  )
}

type Page = Awaited<ReturnType<typeof listContinuation>>

const savedMessages: Record<Area, string> = {
  student: 'ส่งคำขอแล้ว',
  advisor: 'บันทึกผลประเมินแล้ว',
  'course-manager': 'บันทึกผลพิจารณาแล้ว',
}

const headings: Record<Area, { title: string; description: string | null }> = {
  student: { title: 'คำขอทำโครงงานต่อ', description: 'ยื่นแบบคำขอและเอกสารประกอบ ติดตามผลพิจารณา และดาวน์โหลดเอกสารทุกฉบับของโครงงาน' },
  advisor: { title: 'ประเมินการทำโครงงานต่อ', description: 'บันทึกความก้าวหน้า ความครบถ้วนบทที่ 1–3 และข้อยกเว้นรายกรณีของโครงงานที่รับผิดชอบ ผลพิจารณาคำขอบันทึกโดยผู้ดูแลรายวิชา' },
  'course-manager': { title: 'พิจารณาคำขอทำโครงงานต่อ', description: null },
}

function Requests({ area, projectId }: { area: Area; projectId: string | null }) {
  const [page, setPage] = useState<Page | null>(null)
  const [error, setError] = useState('')
  const [sessionExpired, setSessionExpired] = useState(false)
  const [message, setMessage] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [busy, setBusy] = useState(true)
  const pending = useRef<AbortController | null>(null)

  // แยกสถานะ session จากข้อความ เพื่อแสดงลิงก์เข้าสู่ระบบเมื่อ API ตอบ 401
  function showError(failure: unknown) {
    setError(failure === null ? '' : errorMessage(failure))
    setSessionExpired(failure instanceof ContinuationError && failure.status === 401)
  }

  useEffect(() => {
    const controller = new AbortController()
    pending.current = controller
    listContinuation(area, projectId, null, controller.signal).then(
      (result) => { if (!controller.signal.aborted) setPage(result) },
      (failure) => { if (!controller.signal.aborted) showError(failure) },
    ).finally(() => {
      if (!controller.signal.aborted) { pending.current = null; setBusy(false) }
    })
    return () => { controller.abort(); pending.current?.abort(); pending.current = null }
  }, [area, projectId, refresh])

  function reload(saved = false) {
    pending.current?.abort()
    setBusy(true)
    showError(null)
    setPage(null)
    setMessage(saved ? savedMessages[area] : '')
    setRefresh((value) => value + 1)
  }

  async function more() {
    if (pending.current || !page?.nextCursor) return
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    showError(null)
    try {
      const result = await reloadThroughNextPage(page.requests.length, (after) => listContinuation(area, projectId, after, controller.signal))
      if (!controller.signal.aborted) {
        if (result === null) {
          reload()
          return
        }
        setPage(result)
      }
    } catch (failure) {
      if (!controller.signal.aborted) {
        // เสียสิทธิ์หรือ session สิ้นสุดแล้ว ล้างรายการและข้อความเดิม ส่วนข้อผิดพลาดชั่วคราวคงรายการไว้ให้ลองใหม่
        if (failure instanceof ContinuationError && [401, 403, 404].includes(failure.status)) {
          setPage(null)
          setMessage('')
        }
        showError(failure)
      }
    } finally {
      if (!controller.signal.aborted) { pending.current = null; setBusy(false) }
    }
  }

  const latest = page?.requests[0]
  const [chosen, setChosen] = useState('')
  const selected = page?.requests.find(({ requestId }) => requestId === chosen)?.requestId ?? latest?.requestId ?? ''
  const cards = page?.requests.map((item) => <RequestCard key={item.requestId} area={area} item={item} onSaved={() => reload(true)} />)
  return (
    <section className={styles.taskLayout} aria-busy={busy}>
      <div className={`${styles.panel} ${styles.taskSummary}`}>
        <h2>สถานะคำขอ</h2>
        {message && <p role="status">{message}</p>}
        {busy && !page && <p role="status">กำลังโหลดคำขอ…</p>}
        {error && <p role="alert" className={styles.error}>{error}</p>}
        {sessionExpired && <a href="/">เข้าสู่ระบบอีกครั้ง</a>}
        {page && !latest && <p className={styles.emptyState}>ยังไม่มีคำขอทำโครงงานต่อ</p>}
        {!busy && <button type="button" className={styles.secondaryButton} onClick={() => reload()}>โหลดข้อมูลล่าสุด</button>}
      </div>
      {page && projectId !== null && (!latest || latest.status === 'changes_requested') && (
        <section className={`${styles.panel} ${styles.taskForm}`}>
          <h2>{latest ? 'ส่งคำขอฉบับแก้ไข' : 'ยื่นคำขอ'}</h2>
          <UploadForm initialText={latest?.title} onSaved={() => reload(true)} submit={(title, file, _outcome, signal) =>
            submitContinuation(projectId, latest?.requestId ?? null, title, file, signal)} />
        </section>
      )}
      {area === 'student' || !page || !latest ? cards : (
        <div>
          <Split list={(
            <Picks label={area === 'advisor' ? 'คำขอของโครงงานที่ดูแล' : 'คำขอในรายวิชาที่ดูแล'} selected={selected} onSelect={setChosen}
              items={page.requests.map((item) => ({ id: item.requestId, title: `${item.groupLabel} · ฉบับ ${item.versionNumber}`, note: labels[item.status] }))} />
          )}>
            {/* ซ่อนแทนการถอดออก ข้อมูลที่กรอกค้างในคำขออื่นจึงไม่หาย */}
            {page.requests.map((item, index) => <div key={item.requestId} hidden={item.requestId !== selected}>{cards?.[index]}</div>)}
          </Split>
        </div>
      )}
      {page?.nextCursor && <button type="button" className={`${styles.secondaryButton} ${styles.more}`} onClick={more} disabled={busy}>ดูคำขอเพิ่มเติม</button>}
    </section>
  )
}

export default function ContinuationWorkspace({ area }: { area: Area }) {
  return (
    <section>
      {area === 'student' ? (
        <StudentProjectWorkspace title={headings.student.title} renderProject={(projectId) => <Requests key={projectId} area={area} projectId={projectId} />} />
      ) : (
        <>
          <PageHead title={headings[area].title}>{headings[area].description && <p>{headings[area].description}</p>}</PageHead>
          <Requests area={area} projectId={null} />
        </>
      )}
    </section>
  )
}
