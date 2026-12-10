'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import {
  CorrectionError, correctionErrorMessage, downloadCorrectionPdf, getCorrections, reviewCorrection, saveCorrectionItems,
  saveExamAnnouncement, submitCorrection, type CorrectionArea, type CorrectionCheck, type CorrectionPage, type CorrectionVersion,
} from '../../api/examCorrectionApi'
import { formatPdfSize, savePdfFile } from '../project-requests/pdfFiles'
import styles from '../reports/ReportWorkspace.module.css'
import fields from '../continuation/ContinuationWorkspace.module.css'
import ExamCorrectionDeadline from './ExamCorrectionDeadline'
import FileDrop from '../ui/FileDrop'

const dateTime = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })
const statusLabels = { pending: 'รอที่ปรึกษาตรวจ', changes_required: 'ส่งกลับให้แก้ไข', accepted: 'ผ่านการตรวจแก้ไข' }
type Props = { area: CorrectionArea; requestId: string }
type Item = CorrectionPage['items'][number]

const isSessionExpired = (failure: unknown) => failure instanceof CorrectionError && failure.status === 401

// ดาวน์โหลด PDF ของฉบับเดียวผ่าน fetch และยกเลิกคำขอค้างเมื่อฉบับนี้ถูกถอดออกจากหน้า เช่น เปลี่ยนคำขอหรือโครงงาน
function VersionDownload({ area, requestId, version }: Props & { version: CorrectionVersion }) {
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
      const file = await downloadCorrectionPdf(area, requestId, version.version, controller.signal)
      if (controller.signal.aborted) return
      savePdfFile(file.blob, file.filename)
      setNotice(`เริ่มดาวน์โหลด PDF ฉบับที่ ${version.version} แล้ว`)
    } catch (failure) {
      if (controller.signal.aborted) return
      setError(correctionErrorMessage(failure))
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
          aria-label={`ดาวน์โหลด PDF ฉบับแก้ไขที่ ${version.version}`}>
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

function Version({ area, requestId, version, items }: Props & { version: CorrectionVersion; items: Item[] }) {
  const instructions = new Map(items.map(({ itemNumber, instruction }) => [itemNumber, instruction]))
  return (
    <article>
      <h4>ฉบับที่ {version.version} · {statusLabels[version.status]}</h4>
      <p>ส่งเมื่อ <time dateTime={version.submittedAt}>{dateTime.format(new Date(version.submittedAt))}</time>
        {version.submittedByName && <> · ผู้ส่ง {version.submittedByName}</>}</p>
      <VersionDownload area={area} requestId={requestId} version={version} />
      <p className={styles.feedback}>{version.note}</p>
      {version.reviewedAt ? (
        <>
          <p>ตรวจโดย {version.reviewer} เมื่อ <time dateTime={version.reviewedAt}>{dateTime.format(new Date(version.reviewedAt))}</time></p>
          <ul>
            {version.checks.map((check) => (
              <li key={check.itemNumber}>
                ข้อ {check.itemNumber} · {check.outcome === 'accepted' ? 'ผ่าน' : 'ต้องแก้ไข'}
                {instructions.has(check.itemNumber) && <> — {instructions.get(check.itemNumber)}</>}
                {check.note && <p className={styles.feedback}>{check.note}</p>}
              </li>
            ))}
          </ul>
        </>
      ) : <p className={fields.fileNote}>ยังไม่มีผลตรวจรายข้อของฉบับนี้</p>}
    </article>
  )
}

export function ExamCorrectionContent({ area, requestId }: Props) {
  const [data, setData] = useState<CorrectionPage | null>(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [sessionExpired, setSessionExpired] = useState(false)
  const [message, setMessage] = useState('')
  const active = useRef<AbortController | null>(null)
  const prefix = useId()

  // แยกสถานะ session จากข้อความ เพื่อแสดงลิงก์เข้าสู่ระบบเมื่อ API ตอบ 401
  function showError(failure: unknown) {
    setError(failure === null ? '' : correctionErrorMessage(failure))
    setSessionExpired(failure !== null && isSessionExpired(failure))
  }

  useEffect(() => {
    const controller = new AbortController()
    active.current = controller
    getCorrections(area, requestId, null, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setData(result) })
      .catch((failure) => { if (!controller.signal.aborted) showError(failure) })
      .finally(() => {
        if (!controller.signal.aborted) { active.current = null; setBusy(false) }
      })
    return () => { active.current?.abort(); active.current = null }
  }, [area, requestId])

  async function refresh(before: number | null) {
    if (active.current) return
    const controller = new AbortController()
    active.current = controller
    setBusy(true)
    showError(null)
    setMessage('')
    try {
      const result = await getCorrections(area, requestId, before, controller.signal)
      if (!controller.signal.aborted) {
        setData((current) => before === null || current === null
          ? result
          : { ...current, versions: [...current.versions, ...result.versions], nextBefore: result.nextBefore })
      }
    } catch (failure) {
      if (!controller.signal.aborted) {
        if (before === null) setData(null)
        showError(failure)
      }
    } finally {
      if (!controller.signal.aborted) { active.current = null; setBusy(false) }
    }
  }

  async function save(event: FormEvent<HTMLFormElement>, action: (form: FormData, signal: AbortSignal) => Promise<void>, success: string) {
    event.preventDefault()
    if (active.current) return
    const form = new FormData(event.currentTarget)
    const controller = new AbortController()
    active.current = controller
    setBusy(true)
    showError(null)
    setMessage('')
    try {
      await action(form, controller.signal)
      if (controller.signal.aborted) return
      setMessage(success)
      setData(null)
      const result = await getCorrections(area, requestId, null, controller.signal)
      if (!controller.signal.aborted) setData(result)
    } catch (failure) {
      if (!controller.signal.aborted) showError(failure)
    } finally {
      if (!controller.signal.aborted) { active.current = null; setBusy(false) }
    }
  }

  const latest = data?.versions[0]
  return (
    <div className={styles.workspace} aria-busy={busy}>
      <div><button type="button" className={styles.secondaryButton} disabled={busy} onClick={() => void refresh(null)}>โหลดสถานะล่าสุด</button></div>
      {busy && <p role="status">กำลังดำเนินการ…</p>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {sessionExpired && <a href="/">เข้าสู่ระบบอีกครั้ง</a>}
      {message && <p role="status">{message}</p>}
      {data && (
        <>
          {data.window && <ExamCorrectionDeadline area={area} requestId={requestId} correctionWindow={data.window}
            hasItems={data.items.length > 0} busy={busy}
            onRecord={(event, previous) => void save(event, (form, signal) => saveExamAnnouncement(requestId, previous, form, signal), 'บันทึกวันประกาศผลแล้ว')} />}
          <section>
            <h4>รายการที่ต้องแก้ไข</h4>
            {data.items.length === 0 ? <p>ยังไม่มีรายการแก้ไขจากผลสอบ</p> : (
              <ol>{data.items.map((item) => <li className={styles.feedback} key={item.itemNumber}>{item.instruction}</li>)}</ol>
            )}
          </section>
          {data.canSetItems && data.items.length === 0 && (
            <form className={styles.form} onSubmit={(event) => void save(event, (form, signal) =>
              saveCorrectionItems(area, requestId, String(form.get('items') ?? '').split(/\r?\n/).map((item) => item.trim()).filter(Boolean), signal),
            'บันทึกรายการแก้ไขแล้ว')}>
              <label htmlFor={prefix + '-items'}>รายการแก้ไข ข้อละหนึ่งบรรทัด (1–20 ข้อ)</label>
              <textarea name="items" id={prefix + '-items'} rows={5} required disabled={busy} />
              <p>ตรวจทานให้ครบก่อนบันทึก ระบบจะใช้รายการนี้ตรวจทุกฉบับ</p>
              <button type="submit" className={styles.primaryButton} disabled={busy}>บันทึกรายการแก้ไข</button>
            </form>
          )}
          {data.items.length > 0 && !latest && <p>ยังไม่มีฉบับแก้ไขที่ส่งให้ตรวจ</p>}
          {latest && <Version area={area} requestId={requestId} version={latest} items={data.items} />}
          {area === 'student' && data.items.length > 0 && (!latest || latest.status === 'changes_required') && (
            <form className={styles.form} key={latest?.version ?? 0} onSubmit={(event) => void save(event,
              (form, signal) => submitCorrection(requestId, latest?.version ?? 0, form, signal), 'ส่งฉบับแก้ไขให้ที่ปรึกษาแล้ว')}>
              <label htmlFor={prefix + '-note'}>สรุปสิ่งที่แก้ไข</label>
              <textarea name="note" id={prefix + '-note'} rows={3} required disabled={busy} />
              <label htmlFor={prefix + '-pdf'}>PDF ฉบับแก้ไข (ไม่เกิน 5 MiB)</label>
              <FileDrop name="pdf" id={prefix + '-pdf'} required disabled={busy} />
              <button type="submit" className={styles.primaryButton} disabled={busy}>ส่งฉบับแก้ไข</button>
            </form>
          )}
          {area === 'advisor' && latest?.status === 'pending' && (
            <form className={styles.form} key={latest.version} onSubmit={(event) => void save(event, (form, signal) => {
              const checks: CorrectionCheck[] = data.items.map(({ itemNumber }) => ({
                itemNumber,
                outcome: form.get('outcome-' + itemNumber) === 'accepted' ? 'accepted' : 'changes_required',
                note: String(form.get('note-' + itemNumber) ?? '').trim() || null,
              }))
              return reviewCorrection(requestId, latest.version, checks, signal)
            }, 'บันทึกผลตรวจแล้ว')}>
              <h4>ตรวจฉบับที่ {latest.version} ทีละข้อ</h4>
              {data.items.map(({ itemNumber, instruction }) => (
                <fieldset className={`${styles.form} ${styles.checkItem}`} key={itemNumber} disabled={busy}>
                  <legend className={styles.feedback}>ข้อ {itemNumber} · {instruction}</legend>
                  <label htmlFor={prefix + '-outcome-' + itemNumber}>ผลตรวจข้อ {itemNumber}</label>
                  <select name={'outcome-' + itemNumber} id={prefix + '-outcome-' + itemNumber} required defaultValue="">
                    <option value="" disabled>เลือกผลตรวจ</option>
                    <option value="accepted">ผ่าน</option>
                    <option value="changes_required">ต้องแก้ไข</option>
                  </select>
                  <label htmlFor={prefix + '-note-' + itemNumber}>ข้อเสนอแนะ (จำเป็นเมื่อส่งกลับแก้ไข)</label>
                  <textarea name={'note-' + itemNumber} id={prefix + '-note-' + itemNumber} rows={2} />
                </fieldset>
              ))}
              <button type="submit" className={styles.primaryButton} disabled={busy}>บันทึกผลตรวจฉบับที่ {latest.version}</button>
            </form>
          )}
          {data.versions.length > 1 && (
            <details className={styles.history}>
              <summary>ประวัติฉบับก่อนหน้า</summary>
              {data.versions.slice(1).map((version) => <Version area={area} requestId={requestId} version={version} items={data.items} key={version.version} />)}
              {data.nextBefore !== null && (
                <button type="button" className={styles.secondaryButton} disabled={busy} onClick={() => void refresh(data.nextBefore)}>โหลดฉบับก่อนหน้าเพิ่มเติม</button>
              )}
            </details>
          )}
        </>
      )}
    </div>
  )
}

export default function ExamCorrectionPanel(props: Props) {
  const [loaded, setLoaded] = useState(false)
  return (
    <details className={styles.panel} onToggle={(event) => { if (event.currentTarget.open) setLoaded(true) }}>
      <summary>รายการแก้ไขหลังสอบและฉบับแก้ไข</summary>
      {loaded && <ExamCorrectionContent key={props.requestId} {...props} />}
    </details>
  )
}
