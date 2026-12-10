'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import {
  bindingOutcomes, downloadThesisPdf, getThesis, recordBindingDecision, reviewThesis, submitThesis, ThesisError,
  thesisErrorMessage, thesisOutcomes, type ThesisArea, type ThesisCheck, type ThesisPage, type ThesisVersion,
} from '../../api/thesisReviewApi'
import { formatPdfSize, savePdfFile } from '../project-requests/pdfFiles'
import ThesisReceiptPanel, { type ReceiptStatus } from './ThesisReceiptPanel'
import styles from '../reports/ReportWorkspace.module.css'
import fields from '../continuation/ContinuationWorkspace.module.css'
import FileDrop from '../ui/FileDrop'

const dateTime = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })
const labels = { pending: 'รอที่ปรึกษาตรวจ', changes_required: 'ที่ปรึกษาส่งกลับให้แก้ไข', endorsed: 'ที่ปรึกษารับรองฉบับนี้แล้ว' }
type Props = {
  area: ThesisArea; requestId: string; awaitsCorrections?: boolean
  onReceiptStatus?: (status: ReceiptStatus) => void
}
type VersionProps = Pick<Props, 'area' | 'requestId'> & { version: ThesisVersion }

const isSessionExpired = (failure: unknown) => failure instanceof ThesisError && failure.status === 401
const isAccessLost = (failure: unknown) => failure instanceof ThesisError && [401, 403, 404].includes(failure.status)

function DateTime({ value }: { value: string }) {
  return <time dateTime={value}>{dateTime.format(new Date(value))}</time>
}

// ดาวน์โหลด PDF ของฉบับเดียวผ่าน fetch และยกเลิกคำขอค้างเมื่อฉบับนี้ถูกถอดออกจากหน้า เช่น เปลี่ยนคำขอหรือโครงงาน
function VersionDownload({ area, requestId, version }: VersionProps) {
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState('')
  const [sessionExpired, setSessionExpired] = useState(false)
  const [notice, setNotice] = useState('')
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])

  async function download() {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setDownloading(true)
    setError('')
    setSessionExpired(false)
    setNotice('')
    try {
      const file = await downloadThesisPdf(area, requestId, version.version, controller.signal)
      if (controller.signal.aborted) return
      savePdfFile(file.blob, file.filename)
      setNotice(`เริ่มดาวน์โหลดเล่มฉบับที่ ${version.version} แล้ว`)
    } catch (failure) {
      if (controller.signal.aborted) return
      setError(thesisErrorMessage(failure))
      setSessionExpired(isSessionExpired(failure))
    } finally {
      if (!controller.signal.aborted) {
        pending.current = null
        setDownloading(false)
      }
    }
  }

  return (
    <>
      <div className={fields.files}>
        <button type="button" className={styles.secondaryButton} disabled={downloading} onClick={() => void download()}
          aria-label={`ดาวน์โหลดเล่มฉบับที่ ${version.version}`}>
          {downloading ? 'กำลังดาวน์โหลด…' : `ดาวน์โหลด PDF ฉบับที่ ${version.version}`}
          {version.pdfBytes !== null && <>{' · '}{formatPdfSize(version.pdfBytes)}</>}
        </button>
      </div>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {sessionExpired && <a href="/">เข้าสู่ระบบอีกครั้ง</a>}
    </>
  )
}

// ผลของที่ปรึกษาแสดงชื่อข้อและรุ่นเช็กลิสต์ตามที่บันทึกไว้กับฉบับนี้ ไม่แทนด้วยรายการตรวจปัจจุบัน
function AdvisorReview({ version }: { version: ThesisVersion }) {
  return (
    <section className={fields.stage}>
      <h5>การตรวจและรับรองของที่ปรึกษา</h5>
      {version.reviewedAt ? (
        <>
          <p>{version.status === 'endorsed' ? 'รับรองเล่มฉบับนี้' : 'ส่งกลับให้แก้ไข'} โดย {version.reviewer} เมื่อ <DateTime value={version.reviewedAt} /></p>
          <p>รุ่นเช็กลิสต์ที่บันทึก: {version.checklistRevision}</p>
          <ol>
            {version.checks?.map((check) => (
              <li key={check.itemNumber} value={check.itemNumber}>
                {check.label ?? `ข้อ ${check.itemNumber} (ไม่มีข้อความรายการตรวจที่บันทึกไว้)`} · {thesisOutcomes[check.outcome]}
                {check.note && <p className={styles.feedback}>{check.note}</p>}
              </li>
            ))}
          </ol>
        </>
      ) : <p className={fields.fileNote}>ยังไม่มีผลตรวจของที่ปรึกษาสำหรับฉบับนี้</p>}
    </section>
  )
}

// ผลพิจารณาเข้าเล่มเป็นอีกขั้นหนึ่งจากการรับรองของที่ปรึกษา
function BindingDecision({ version, isLatest }: { version: ThesisVersion; isLatest: boolean }) {
  const decision = version.bindingDecision
  return (
    <section className={fields.stage}>
      <h5>ผลพิจารณาเข้าเล่มของผู้ดูแลรายวิชา</h5>
      {decision ? (
        <>
          <p><strong>{bindingOutcomes[decision.outcome]}</strong></p>
          <p>บันทึกโดย {decision.decider} เมื่อ <DateTime value={decision.decidedAt} /></p>
          {decision.note && <p className={styles.feedback}>{decision.note}</p>}
        </>
      ) : (
        <p className={fields.fileNote}>
          {version.status !== 'endorsed' ? 'ยังไม่ถึงขั้นพิจารณาเข้าเล่ม ต้องมีการรับรองของที่ปรึกษาก่อน'
            : isLatest ? 'รอผู้ดูแลรายวิชาพิจารณาเข้าเล่ม' : 'ไม่มีผลพิจารณาเข้าเล่มที่บันทึกไว้สำหรับฉบับนี้'}
        </p>
      )}
    </section>
  )
}

function Version({ area, requestId, version, isLatest }: VersionProps & { isLatest: boolean }) {
  return (
    <article>
      <h4>เล่มฉบับที่ {version.version} · {labels[version.status]}</h4>
      <p>ส่งเมื่อ <DateTime value={version.submittedAt} />
        {version.submittedByName && <> · ผู้ส่ง {version.submittedByName}</>}</p>
      <VersionDownload area={area} requestId={requestId} version={version} />
      <AdvisorReview version={version} />
      <BindingDecision version={version} isLatest={isLatest} />
    </article>
  )
}

function loadError(failure: unknown, awaitsCorrections: boolean | undefined) {
  if (awaitsCorrections && failure instanceof ThesisError && failure.status === 404) {
    return 'ส่งเล่มได้เมื่อที่ปรึกษาตรวจรายการแก้ไขหลังสอบผ่านครบทุกข้อ'
  }
  return thesisErrorMessage(failure)
}

function readCheck(form: FormData, itemNumber: number): ThesisCheck {
  const outcome = form.get('outcome-' + itemNumber)
  if (outcome !== 'passed' && outcome !== 'changes_required' && outcome !== 'not_applicable') {
    throw new ThesisError(400, 'กรุณาเลือกผลตรวจให้ครบทุกข้อ')
  }
  return { itemNumber, outcome, note: String(form.get('note-' + itemNumber) ?? '').trim() || null }
}

export function ThesisReviewContent({ area, requestId, awaitsCorrections, onReceiptStatus }: Props) {
  const [data, setData] = useState<ThesisPage | null>(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [sessionExpired, setSessionExpired] = useState(false)
  const [message, setMessage] = useState('')
  // เพิ่มทุกครั้งที่โหลดเล่มใหม่ เพื่อให้ส่วนหลักฐานส่งเล่มอ่านสถานะปัจจุบันด้วย
  const [loadCount, setLoadCount] = useState(0)
  const active = useRef<AbortController | null>(null)
  const prefix = useId()

  useEffect(() => {
    const controller = new AbortController()
    active.current = controller
    getThesis(area, requestId, null, controller.signal).then(
      (result) => { if (!controller.signal.aborted) setData(result) },
      (failure) => {
        if (controller.signal.aborted) return
        setError(loadError(failure, awaitsCorrections))
        setSessionExpired(isSessionExpired(failure))
      },
    ).finally(() => {
      if (!controller.signal.aborted) { active.current = null; setBusy(false) }
    })
    return () => { active.current?.abort(); active.current = null }
  }, [area, requestId, awaitsCorrections])

  async function run(before: number | null, save?: (signal: AbortSignal) => Promise<void>) {
    if (active.current) return
    const controller = new AbortController()
    active.current = controller
    setBusy(true)
    setError('')
    setSessionExpired(false)
    setMessage('')
    try {
      if (save) {
        await save(controller.signal)
        if (controller.signal.aborted) return
        setData(null)
        setMessage(area === 'student' ? 'ส่งเล่มให้ที่ปรึกษาแล้ว' : area === 'advisor' ? 'บันทึกผลตรวจฉบับนี้แล้ว' : 'บันทึกผลพิจารณาฉบับนี้แล้ว')
      }
      const result = await getThesis(area, requestId, before, controller.signal)
      if (!controller.signal.aborted) {
        setData((previous) => before === null || !previous
          ? result : { ...previous, versions: [...previous.versions, ...result.versions], nextBefore: result.nextBefore })
        if (before === null) setLoadCount((count) => count + 1)
      }
    } catch (failure) {
      if (!controller.signal.aborted) {
        // ล้างข้อมูลเดิมเมื่อโหลดใหม่ไม่สำเร็จ หรือ session/สิทธิ์เปลี่ยน เพื่อไม่ให้ข้อมูลที่เปิดไม่ได้แล้วค้างบนจอ
        if ((!save && before === null) || isAccessLost(failure)) setData(null)
        // เคยเปิดข้อมูลได้แล้ว การถูกปฏิเสธภายหลังเป็นเรื่องสิทธิ์ ไม่ใช่การรอผลตรวจแก้หลังสอบ
        setError(loadError(failure, awaitsCorrections && data === null))
        setSessionExpired(isSessionExpired(failure))
      }
    } finally {
      if (!controller.signal.aborted) { active.current = null; setBusy(false) }
    }
  }

  const latest = data?.versions[0]
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!data) return
    const form = new FormData(event.currentTarget)
    if (area === 'student') {
      void run(null, (signal) => submitThesis(requestId, latest?.version ?? 0, form, signal))
    } else if (area === 'course-manager' && latest?.status === 'endorsed' && !latest.bindingDecision) {
      void run(null, (signal) => recordBindingDecision(requestId, latest.version, form, signal))
    } else if (area === 'advisor' && latest?.status === 'pending') {
      void run(null, (signal) => reviewThesis(requestId, latest.version, data.checklist.map(({ itemNumber }) =>
        readCheck(form, itemNumber)), signal, data.checklistRevision))
    }
  }

  function loseAccess(failure: unknown) {
    active.current?.abort()
    active.current = null
    setBusy(false)
    setData(null)
    setMessage('')
    setError(thesisErrorMessage(failure))
    setSessionExpired(isSessionExpired(failure))
  }

  return (
    <div className={styles.workspace} aria-busy={busy}>
      <div><button type="button" className={styles.secondaryButton} disabled={busy} onClick={() => void run(null)}>โหลดสถานะเล่มล่าสุด</button></div>
      {busy && <p role="status">กำลังดำเนินการ…</p>}
      {error && <p className={styles.error} role="alert">{error}</p>}
      {sessionExpired && <a href="/">เข้าสู่ระบบอีกครั้ง</a>}
      {message && <p role="status">{message}</p>}
      {data && (
        <>
          {latest ? <Version area={area} requestId={requestId} version={latest} isLatest /> : <p>ยังไม่มีเล่มส่งตรวจ</p>}
          {area === 'student' && (!latest || latest.status === 'changes_required' || latest.bindingDecision?.outcome === 'changes_required') && (
            <form className={styles.form} key={latest?.version ?? 0} onSubmit={save}>
              <label htmlFor={prefix + '-pdf'}>ไฟล์เล่ม PDF ไม่เกิน 5 MiB</label>
              <FileDrop name="pdf" id={prefix + '-pdf'} required disabled={busy} />
              <button type="submit" className={styles.primaryButton} disabled={busy}>
                {latest ? 'ส่งเล่มฉบับแก้ไข' : 'ส่งเล่มให้ที่ปรึกษาตรวจ'}
              </button>
            </form>
          )}
          {area === 'advisor' && latest?.status === 'pending' && (
            <form className={styles.form} key={latest.version} onSubmit={save}>
              <h4>เช็กลิสต์ตรวจเล่มฉบับที่ {latest.version}</h4>
              {data.checklistRevision && <p>รุ่นเช็กลิสต์ที่จะใช้บันทึก: <strong>{data.checklistRevision}</strong></p>}
              <p>เช็กลิสต์อิงคู่มือสำหรับทดลองใช้ ข้อที่ต้องแก้ไขหรือไม่เกี่ยวข้องต้องระบุเหตุผล</p>
              {data.checklist.map(({ itemNumber, label }) => (
                <fieldset className={`${styles.form} ${styles.checkItem}`} key={itemNumber} disabled={busy}>
                  <legend>{label}</legend>
                  <label htmlFor={prefix + '-outcome-' + itemNumber}>ผลตรวจข้อ {itemNumber}</label>
                  <select name={'outcome-' + itemNumber} id={prefix + '-outcome-' + itemNumber} defaultValue="" required>
                    <option value="" disabled>เลือกผลตรวจ</option>
                    {Object.entries(thesisOutcomes).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                  </select>
                  <label htmlFor={prefix + '-note-' + itemNumber}>หมายเหตุข้อ {itemNumber}</label>
                  <textarea name={'note-' + itemNumber} id={prefix + '-note-' + itemNumber} rows={2} />
                </fieldset>
              ))}
              <p>ระบบบันทึกการรับรองเมื่อทุกข้อที่เกี่ยวข้องผ่าน ถ้ามีข้อที่ต้องแก้ไข ระบบจะส่งเล่มกลับให้นักศึกษา</p>
              <button type="submit" className={styles.primaryButton} disabled={busy}>ยืนยันผลตรวจฉบับที่ {latest.version}</button>
            </form>
          )}
          {area === 'course-manager' && latest?.status === 'endorsed' && !latest.bindingDecision && (
            <form className={styles.form} key={latest.version} onSubmit={save}>
              <h4>พิจารณาเล่มฉบับที่ {latest.version}</h4>
              <label htmlFor={prefix + '-binding-outcome'}>ผลพิจารณา</label>
              <select name="outcome" id={prefix + '-binding-outcome'} defaultValue="" required disabled={busy}>
                <option value="" disabled>เลือกผลพิจารณา</option>
                {Object.entries(bindingOutcomes).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
              </select>
              <label htmlFor={prefix + '-binding-note'}>หมายเหตุ (ระบุเหตุผลเมื่อส่งกลับ)</label>
              <textarea name="note" id={prefix + '-binding-note'} rows={3} disabled={busy} />
              <button type="submit" className={styles.primaryButton} disabled={busy}>บันทึกผลพิจารณาฉบับที่ {latest.version}</button>
            </form>
          )}
          {area !== 'advisor' && data.versions.some((version) => version.bindingDecision?.outcome === 'approved') && (
            <ThesisReceiptPanel key={loadCount} area={area} requestId={requestId} onAccessLost={loseAccess} onStatus={onReceiptStatus} />
          )}
          {data.versions.length > 1 && (
            <details className={styles.history}>
              <summary>ประวัติเล่มฉบับก่อนหน้า</summary>
              {data.versions.slice(1).map((version) => (
                <Version key={version.version} area={area} requestId={requestId} version={version} isLatest={false} />
              ))}
              {data.nextBefore !== null && <button type="button" className={styles.secondaryButton} disabled={busy}
                onClick={() => void run(data.nextBefore)}>โหลดฉบับก่อนหน้าเพิ่มเติม</button>}
            </details>
          )}
        </>
      )}
    </div>
  )
}

export default function ThesisReviewPanel(props: Props) {
  const [loaded, setLoaded] = useState(false)
  return (
    <details className={styles.panel} onToggle={(event) => { if (event.currentTarget.open) setLoaded(true) }}>
      <summary>เล่มโครงงาน: ส่งตรวจ หลักฐานส่งเล่ม และประวัติทุกฉบับ</summary>
      {loaded && <ThesisReviewContent key={props.requestId} {...props} />}
    </details>
  )
}
