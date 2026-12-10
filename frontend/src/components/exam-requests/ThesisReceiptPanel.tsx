'use client'

// PLAN-10 / FR-13.02–13.04: ขั้นหลังอนุมัติเข้าเล่ม นักศึกษาส่งหลักฐาน ผู้ดูแลรายวิชาตรวจรับ แยกจากผลอนุมัติเข้าเล่ม
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import {
  downloadReceiptPdf, getThesisReceipts, receiptOutcomes, receiptStatusLabels, reviewThesisReceipt, submitThesisReceipt,
  type ReceiptArea, type ReceiptPage, type ReceiptSubmission,
} from '../../api/thesisReceiptApi'
import { ThesisError, thesisErrorMessage } from '../../api/thesisReviewApi'
import { formatPdfSize, savePdfFile } from '../project-requests/pdfFiles'
import styles from '../reports/ReportWorkspace.module.css'
import fields from '../continuation/ContinuationWorkspace.module.css'
import FileDrop from '../ui/FileDrop'

const dateTime = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })

export type ReceiptStatus = keyof typeof receiptStatusLabels | null

type Props = {
  area: ReceiptArea; requestId: string
  // session หรือสิทธิ์เปลี่ยน ให้หน้าเล่มที่ครอบอยู่ล้างข้อมูลทั้งหมดด้วย
  onAccessLost: (failure: unknown) => void
  onStatus?: (status: ReceiptStatus) => void
}
type ItemProps = Pick<Props, 'area' | 'requestId' | 'onAccessLost'> & { item: ReceiptSubmission }

const isAccessLost = (failure: unknown) => failure instanceof ThesisError && [401, 403, 404].includes(failure.status)

function DateTime({ value }: { value: string }) {
  return <time dateTime={value}>{dateTime.format(new Date(value))}</time>
}

function currentStatus(data: ReceiptPage): ReceiptStatus {
  return data.approved.length ? data.submissions[0]?.status ?? 'waiting' : null
}

function ReceiptDownload({ area, requestId, item, onAccessLost }: ItemProps) {
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])

  async function download() {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setDownloading(true)
    setError('')
    setNotice('')
    try {
      const file = await downloadReceiptPdf(area, requestId, item.sequence, controller.signal)
      if (controller.signal.aborted) return
      savePdfFile(file.blob, file.filename)
      setNotice(`เริ่มดาวน์โหลดหลักฐานฉบับที่ ${item.sequence} แล้ว`)
    } catch (failure) {
      if (controller.signal.aborted) return
      if (isAccessLost(failure)) onAccessLost(failure)
      else setError(thesisErrorMessage(failure))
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
          aria-label={`ดาวน์โหลดหลักฐานส่งเล่มฉบับที่ ${item.sequence}`}>
          {downloading ? 'กำลังดาวน์โหลด…' : `ดาวน์โหลดหลักฐานฉบับที่ ${item.sequence}`}{' · '}{formatPdfSize(item.pdfBytes)}
        </button>
      </div>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
    </>
  )
}

function Submission(props: ItemProps) {
  const { item } = props
  return (
    <article>
      <h5>หลักฐานฉบับที่ {item.sequence} · อ้างเล่มฉบับที่ {item.thesisVersion} · {receiptStatusLabels[item.status]}</h5>
      <p>ส่งเมื่อ <DateTime value={item.submittedAt} /> · ผู้ส่ง {item.submittedByName}</p>
      <ReceiptDownload {...props} />
      {item.review ? (
        <>
          <p><strong>{receiptStatusLabels[item.review.outcome]}</strong> โดย {item.review.reviewer} เมื่อ <DateTime value={item.review.reviewedAt} /></p>
          {item.review.reason && <p className={styles.feedback}>{item.review.reason}</p>}
        </>
      ) : <p className={fields.fileNote}>ยังไม่มีผลตรวจรับของหลักฐานฉบับนี้</p>}
    </article>
  )
}

export default function ThesisReceiptPanel({ area, requestId, onAccessLost, onStatus }: Props) {
  const [data, setData] = useState<ReceiptPage | null>(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const active = useRef<AbortController | null>(null)
  const callbacks = useRef({ onAccessLost, onStatus })
  useEffect(() => { callbacks.current = { onAccessLost, onStatus } })
  const prefix = useId()

  useEffect(() => {
    const controller = new AbortController()
    active.current = controller
    getThesisReceipts(area, requestId, null, controller.signal).then(
      (result) => {
        if (controller.signal.aborted) return
        setData(result)
        callbacks.current.onStatus?.(currentStatus(result))
      },
      (failure) => {
        if (controller.signal.aborted) return
        setError(thesisErrorMessage(failure))
        if (isAccessLost(failure)) callbacks.current.onAccessLost(failure)
      },
    ).finally(() => {
      if (!controller.signal.aborted) { active.current = null; setBusy(false) }
    })
    return () => { active.current?.abort(); active.current = null }
  }, [area, requestId])

  async function run(before: number | null, save?: (signal: AbortSignal) => Promise<void>) {
    if (active.current) return
    const controller = new AbortController()
    active.current = controller
    setBusy(true)
    setError('')
    setMessage('')
    try {
      if (save) {
        await save(controller.signal)
        if (controller.signal.aborted) return
        setData(null)
        setMessage(area === 'student' ? 'ส่งหลักฐานให้ผู้ดูแลรายวิชาตรวจรับแล้ว' : 'บันทึกผลตรวจรับแล้ว')
      }
      const result = await getThesisReceipts(area, requestId, before, controller.signal)
      if (controller.signal.aborted) return
      if (before === null) {
        setData(result)
        onStatus?.(currentStatus(result))
      } else {
        setData((previous) => previous
          ? { ...previous, submissions: [...previous.submissions, ...result.submissions], nextBefore: result.nextBefore } : result)
      }
    } catch (failure) {
      if (controller.signal.aborted) return
      // โหลดใหม่ไม่สำเร็จหรือสิทธิ์เปลี่ยน ไม่ปล่อยข้อมูลเดิมค้างบนจอ
      if ((!save && before === null) || isAccessLost(failure)) setData(null)
      setError(thesisErrorMessage(failure))
      if (isAccessLost(failure)) onAccessLost(failure)
    } finally {
      if (!controller.signal.aborted) { active.current = null; setBusy(false) }
    }
  }

  const latest = data?.submissions[0]
  const status = data && currentStatus(data)
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    if (area === 'student') void run(null, (signal) => submitThesisReceipt(requestId, latest?.sequence ?? 0, form, signal))
    else if (latest?.status === 'pending') void run(null, (signal) => reviewThesisReceipt(requestId, latest.sequence, form, signal))
  }
  const itemProps = { area, requestId, onAccessLost }

  return (
    <section className={fields.stage} aria-busy={busy} aria-labelledby={prefix + '-title'}>
      <h4 id={prefix + '-title'}>หลักฐานเข้าเล่มและส่งให้อาจารย์</h4>
      <div><button type="button" className={styles.secondaryButton} disabled={busy} onClick={() => void run(null)}>โหลดสถานะหลักฐานล่าสุด</button></div>
      {busy && <p role="status">กำลังดำเนินการ…</p>}
      {error && <p className={styles.error} role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {data && !data.approved.length && <p className={fields.fileNote}>ส่งหลักฐานได้หลังผู้ดูแลรายวิชาอนุมัติเข้าเล่ม</p>}
      {data && status && (
        <>
          <p><span className={styles.statusTag}>{receiptStatusLabels[status]}</span></p>
          <p>การตรวจรับหลักฐานเป็นอีกขั้นหนึ่งจากการอนุมัติเข้าเล่ม ใช้ไฟล์เล่มที่อนุมัติซึ่งเก็บในระบบ ไม่ต้องอัปโหลดเล่มซ้ำ</p>
          {latest ? <Submission {...itemProps} item={latest} /> : <p>ยังไม่มีหลักฐานส่งเล่ม</p>}
          {area === 'student' && (!latest || latest.status === 'returned') && (
            <form className={styles.form} key={latest?.sequence ?? 0} onSubmit={save}>
              <label htmlFor={prefix + '-version'}>เล่มรุ่นที่อนุมัติซึ่งหลักฐานอ้างถึง</label>
              <select name="thesisVersion" id={prefix + '-version'} required disabled={busy}
                defaultValue={latest?.thesisVersion ?? (data.approved.length === 1 ? data.approved[0].version : '')}>
                <option value="" disabled>เลือกเล่มรุ่นที่อนุมัติ</option>
                {data.approved.map((item) => (
                  <option key={item.version} value={item.version}>
                    ฉบับที่ {item.version} · อนุมัติเมื่อ {dateTime.format(new Date(item.decidedAt))}
                  </option>
                ))}
              </select>
              <label htmlFor={prefix + '-pdf'}>หลักฐานว่าเข้าเล่มและส่งให้อาจารย์แล้ว (PDF ไม่เกิน 5 MiB)</label>
              <FileDrop name="pdf" id={prefix + '-pdf'} required disabled={busy} />
              <button type="submit" className={styles.primaryButton} disabled={busy}>
                {latest ? 'ส่งหลักฐานฉบับแก้ไข' : 'ส่งหลักฐานส่งเล่ม'}
              </button>
            </form>
          )}
          {area === 'course-manager' && latest?.status === 'pending' && (
            <form className={styles.form} key={latest.sequence} onSubmit={save}>
              <h5>ตรวจรับหลักฐานฉบับที่ {latest.sequence}</h5>
              <p>ตรวจว่าหลักฐานตรงกับเล่มฉบับที่ {latest.thesisVersion} ที่อนุมัติเข้าเล่ม</p>
              <label htmlFor={prefix + '-outcome'}>ผลตรวจรับ</label>
              <select name="outcome" id={prefix + '-outcome'} defaultValue="" required disabled={busy}>
                <option value="" disabled>เลือกผลตรวจรับ</option>
                {Object.entries(receiptOutcomes).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
              </select>
              <label htmlFor={prefix + '-reason'}>เหตุผล (จำเป็นเมื่อส่งกลับแก้หลักฐาน)</label>
              <textarea name="reason" id={prefix + '-reason'} rows={3} disabled={busy} />
              <button type="submit" className={styles.primaryButton} disabled={busy}>บันทึกผลตรวจรับหลักฐานฉบับที่ {latest.sequence}</button>
            </form>
          )}
          {data.submissions.length > 1 && (
            <details className={styles.history}>
              <summary>ประวัติหลักฐานฉบับก่อนหน้า</summary>
              {data.submissions.slice(1).map((item) => <Submission key={item.sequence} {...itemProps} item={item} />)}
              {data.nextBefore !== null && <button type="button" className={styles.secondaryButton} disabled={busy}
                onClick={() => void run(data.nextBefore)}>โหลดหลักฐานก่อนหน้าเพิ่มเติม</button>}
            </details>
          )}
        </>
      )}
    </section>
  )
}
