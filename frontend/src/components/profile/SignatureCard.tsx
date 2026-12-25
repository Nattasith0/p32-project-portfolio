'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { PrivacyError, privacyErrorMessage, setConsent } from '../../api/privacyApi'
import { getSignature, getSignatureInputError, removeSignature, SignatureError, signatureErrorMessage, signaturePath, uploadSignature } from '../../api/signatureApi'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import { ConsentCheckbox } from '../privacy/PrivacyDialog'
import type { usePrivacy } from '../privacy/usePrivacy'
import styles from '../reports/ReportWorkspace.module.css'
import FileDrop from '../ui/FileDrop'
import design from './ProfileWorkspace.module.css'

const when = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })

// CFR-07.01–07.02: รูปลายเซ็นของที่ปรึกษา แสดงเฉพาะในหน้าโปรไฟล์ของเจ้าของ
export default function SignatureCard({ privacy }: { privacy: ReturnType<typeof usePrivacy> }) {
  const [uploadedAt, setUploadedAt] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [fileKey, setFileKey] = useState(0)
  const [agreed, setAgreed] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const pending = useRef<AbortController | null>(null)
  const previewUrl = useRef<string | null>(null)
  const id = useId()
  const granted = privacy.mine?.consents.signature.granted ?? false
  const shown = granted ? uploadedAt : null

  // ไม่ยินยอมแปลว่าไม่มีรูป และระหว่างบันทึกให้ใช้ผลของการบันทึก ไม่ให้คำตอบที่อ่านก่อนมาทับ
  useEffect(() => {
    if (!granted || pending.current) return
    const controller = new AbortController()
    getSignature(controller.signal).then(
      (value) => { if (!controller.signal.aborted) setUploadedAt(value) },
      (failure) => { if (!controller.signal.aborted) setError(signatureErrorMessage(failure)) },
    )
    return () => controller.abort()
  }, [granted])

  useEffect(() => () => {
    pending.current?.abort()
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current)
  }, [])

  function chooseFile(chosen: File | null) {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current)
    previewUrl.current = chosen ? URL.createObjectURL(chosen) : null
    setFile(chosen)
    setPreview(previewUrl.current)
  }

  function clearChoice() {
    chooseFile(null)
    setFileKey((value) => value + 1)
    setError('')
  }

  async function run(write: (signal: AbortSignal) => Promise<string | null>, success: string) {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    setMessage('')
    setError('')
    try {
      const saved = await write(controller.signal)
      if (controller.signal.aborted) return
      setUploadedAt(saved)
      setConfirmRemove(false)
      setAgreed(false)
      clearChoice()
      setMessage(success)
    } catch (failure) {
      if (controller.signal.aborted) return
      // ความยินยอมถูกเปลี่ยนจากที่อื่น หรือมีประกาศฉบับใหม่ ต้องอ่านสถานะใหม่
      if (failure instanceof PrivacyError || failure instanceof SignatureError && failure.code === 'CONSENT_REQUIRED') { setAgreed(false); privacy.reload() }
      setError(failure instanceof PrivacyError ? privacyErrorMessage(failure) : signatureErrorMessage(failure))
    } finally {
      if (!controller.signal.aborted) { pending.current = null; setBusy(false) }
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const version = privacy.notice?.version
    if (!file || getSignatureInputError(file) || !granted && (!agreed || !version)) return
    void run(async (signal) => {
      if (!granted) {
        setUploadedAt(null)
        privacy.setMine(await setConsent('signature', true, version!, signal))
      }
      return uploadSignature(file, signal)
    }, 'บันทึกรูปลายเซ็นแล้ว')
  }

  if (!privacy.mine || !privacy.notice) return null
  return (
    <section className={design.card} aria-labelledby={id} aria-busy={busy}>
      <h2 id={id}>ลายเซ็นของฉัน</h2>
      <p className={design.hint}>ต้นฉบับเปิดได้เฉพาะคุณ ระบบนำไปลงในรายงานเมื่อคุณอนุมัติและยืนยันรหัสผ่านเท่านั้น</p>
      {(shown || preview) && <div className={design.avatarRow}>
        {shown && <figure className={design.signature}>
          <img src={signaturePath(shown)} alt="ลายเซ็นปัจจุบันของฉัน" />
          <figcaption>บันทึกเมื่อ {when.format(new Date(shown))}</figcaption>
        </figure>}
        {preview && <figure className={design.signature}>
          <img src={preview} alt="ตัวอย่างลายเซ็นที่เลือก" />
          <figcaption>ตัวอย่างก่อนบันทึก</figcaption>
        </figure>}
      </div>}
      <form className={design.form} onSubmit={save} noValidate key={fileKey}>
        <label htmlFor={id + '-file'}>{shown ? 'เลือกรูปใหม่เพื่อเปลี่ยน' : 'เลือกรูปลายเซ็น'}</label>
        <FileDrop hint="เลือกไฟล์ PNG (ไม่เกิน 1 MiB)" id={id + '-file'} name="image" accept="image/png" disabled={busy}
          aria-describedby={id + '-hint' + (error ? ' ' + id + '-error' : '')} aria-invalid={error ? true : undefined}
          onChange={(event) => {
            const chosen = event.target.files?.[0] ?? null
            const problem = chosen ? getSignatureInputError(chosen) : ''
            setMessage('')
            setError(problem)
            chooseFile(problem ? null : chosen)
          }} />
        <small id={id + '-hint'}>แนะนำให้ใช้พื้นหลังโปร่งใสและตัดขอบให้พอดีลายเซ็น</small>
        {!granted && <ConsentCheckbox text={privacy.notice.content.consents.signature} note="ไม่ยินยอมก็ยังแนบ PDF ที่ลงนามเองได้"
          checked={agreed} disabled={busy} onChange={setAgreed} />}
        {error && <p id={id + '-error'} role="alert" className={styles.error}>{error}</p>}
        <SessionExpiredLink message={error} />
        {message && <p role="status" className={design.notice}>{message}</p>}
        <div className={design.actions}>
          <button type="submit" className={styles.primaryButton} disabled={busy || !file || !granted && !agreed}>บันทึกลายเซ็น</button>
          {file && <button type="button" className={styles.secondaryButton} disabled={busy} onClick={clearChoice}>ยกเลิกการเลือกรูป</button>}
        </div>
      </form>
      {shown && (confirmRemove ? (
        <div className={design.actions}>
          <p>ลบรูปลายเซ็นหรือไม่</p>
          <button type="button" className={styles.primaryButton} disabled={busy} onClick={() => void run(removeSignature, 'ลบรูปลายเซ็นแล้ว')}>ยืนยันลบลายเซ็น</button>
          <button type="button" className={styles.secondaryButton} disabled={busy} onClick={() => setConfirmRemove(false)}>ยกเลิก</button>
        </div>
      ) : (
        <div className={design.actions}>
          <button type="button" className={styles.secondaryButton} disabled={busy} onClick={() => setConfirmRemove(true)}>ลบรูปลายเซ็น</button>
        </div>
      ))}
    </section>
  )
}
