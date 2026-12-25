'use client'

import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent, PointerEvent } from 'react'
import {
  EVALUATIONS, fieldNames, fieldSize, getSigningLayout, getSigningPreview, MAX_COMMENT_LENGTH, moveFields,
  SIGNATURE_WIDTH, signDocument, SigningApiError, signingErrorMessage,
} from '../../api/signingApi'
import type { Evaluation, FieldName, SigningFields, SigningLayout } from '../../api/signingApi'
import { AuthApiError } from '../../api/authApi'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import workspace from '../reports/ReportWorkspace.module.css'
import styles from './SigningForm.module.css'

const STEP = 0.005
const MOVES: Record<string, [number, number]> = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] }
const LABELS: Record<FieldName, string> = { signature: 'ลายเซ็น', comment: 'ความเห็น', evaluation: 'ผลประเมิน', date: 'วันที่' }

function message(error: unknown, fallback: string) {
  if (error instanceof AuthApiError && error.status === 401) return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
  return signingErrorMessage(error) ?? fallback
}

/**
 * ลงลายเซ็นในแบบ ENG.P.01 หรือ ENG.P.03: กรอกความเห็นและผลประเมิน เลื่อนช่องให้ตรงแบบ ดูตัวอย่าง แล้วใส่รหัสผ่าน
 * path คือที่อยู่ของเอกสารจาก reportSigningPath หรือ examSigningPath ให้ใส่ key ใหม่เมื่อเปลี่ยนเอกสาร
 */
export default function SigningForm({ path, submitLabel, onSigned }: {
  path: string
  submitLabel: string
  onSigned: (reference: string) => void
}) {
  const id = useId()
  const [layout, setLayout] = useState<SigningLayout | null>(null)
  const [failure, setFailure] = useState<unknown>(null)
  const [attempt, setAttempt] = useState(0)
  const [page, setPage] = useState(1)
  const [together, setTogether] = useState(true)
  const [comment, setComment] = useState('')
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null)
  const [password, setPassword] = useState('')
  const [preview, setPreview] = useState<{ url: string; problem: string }>({ url: '', problem: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const drag = useRef<{ x: number; y: number; names: FieldName[]; from: SigningLayout } | null>(null)
  const operation = useRef<AbortController | null>(null)
  useEffect(() => () => operation.current?.abort(), [])

  useEffect(() => {
    const controller = new AbortController()
    getSigningLayout(path, controller.signal).then((next) => {
      setLayout(next)
      setPage(next.fields.signature.page)
    }).catch((reason: unknown) => { if (!controller.signal.aborted) setFailure(reason) })
    return () => controller.abort()
  }, [path, attempt])

  // รอให้หยุดเลื่อนหรือพิมพ์ก่อนจึงขอตัวอย่างใหม่
  const fields = layout?.fields
  useEffect(() => {
    if (!fields) return
    const controller = new AbortController()
    let url = ''
    const timer = setTimeout(() => {
      getSigningPreview(path, page, { fields, comment, evaluation }, controller.signal).then((pdf) => {
        if (controller.signal.aborted) return
        url = URL.createObjectURL(pdf)
        setPreview({ url, problem: '' })
      }).catch((reason: unknown) => {
        if (!controller.signal.aborted) setPreview({ url: '', problem: message(reason, 'สร้างตัวอย่างไม่สำเร็จ กรุณาลองเลื่อนช่องหรือโหลดหน้านี้ใหม่') })
      })
    }, 600)
    return () => {
      clearTimeout(timer)
      controller.abort()
      if (url) URL.revokeObjectURL(url)
      setPreview({ url: '', problem: '' })
    }
  }, [path, page, fields, comment, evaluation])

  if (failure) {
    const needsPicture = failure instanceof SigningApiError && failure.code === 'SIGNATURE_REQUIRED'
    const text = message(failure, 'เปิดเอกสารไม่สำเร็จ กรุณาลองใหม่')
    return (
      <div className={styles.notice} role="alert">
        <p>{text}</p>
        <SessionExpiredLink message={text} />
        {needsPicture ? <a href="/profile">ไปที่หน้าโปรไฟล์</a> : (
          <button type="button" onClick={() => { setFailure(null); setAttempt((value) => value + 1) }}>ลองใหม่</button>
        )}
      </div>
    )
  }
  if (!layout) return <p role="status">กำลังเปิดเอกสารเพื่อวางลายเซ็น…</p>

  const names = fieldNames(layout.fields)
  const here = names.filter((name) => layout.fields[name]?.page === page)
  const elsewhere = names.filter((name) => layout.fields[name]?.page !== page)
  const sheet = layout.pages[page - 1]
  const setFields = (next: SigningFields) => setLayout({ ...layout, fields: next })
  const movedWith = (name: FieldName) => together ? here : [name]

  function startDrag(event: PointerEvent<HTMLButtonElement>, name: FieldName) {
    if (saving || !layout) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { x: event.clientX, y: event.clientY, names: movedWith(name), from: layout }
  }
  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    const box = event.currentTarget.parentElement?.getBoundingClientRect()
    if (!drag.current || !box) return
    const { x, y, names: moving, from } = drag.current
    setFields(moveFields(from, moving, (event.clientX - x) / box.width, (event.clientY - y) / box.height))
  }
  const endDrag = () => { drag.current = null }
  function moveByKey(event: KeyboardEvent<HTMLButtonElement>, name: FieldName) {
    const move = MOVES[event.key]
    if (!move || !layout) return
    event.preventDefault()
    setFields(moveFields(layout, movedWith(name), move[0], move[1]))
  }
  function bringHere(name: FieldName) {
    if (!layout) return
    const next = { ...layout, fields: { ...layout.fields, [name]: { ...layout.fields[name], page } } }
    setFields(moveFields(next, [name], 0, 0))
  }
  function resize(width: number) {
    if (!layout) return
    const next = { ...layout, fields: { ...layout.fields, signature: { ...layout.fields.signature, width } } }
    setFields(moveFields(next, ['signature'], 0, 0))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (operation.current || !layout) return
    if (layout.fields.evaluation && !evaluation) { setError('กรุณาเลือกผลสรุปการประเมิน'); return }
    if (!password) { setError('กรุณาใส่รหัสผ่านเพื่อยืนยัน'); return }
    const controller = new AbortController()
    operation.current = controller
    setSaving(true)
    setError('')
    try {
      const reference = await signDocument(path, { fields: layout.fields, comment, evaluation }, password, controller.signal)
      if (!controller.signal.aborted) onSigned(reference)
    } catch (reason) {
      if (!controller.signal.aborted) setError(message(reason, 'ยืนยันผลการบันทึกไม่ได้ กรุณาโหลดข้อมูลล่าสุดก่อนลองอีกครั้ง'))
    } finally {
      if (!controller.signal.aborted) {
        setPassword('')
        operation.current = null
        setSaving(false)
      }
    }
  }

  return (
    <form className={`${workspace.form} ${styles.signing}`} onSubmit={submit} aria-busy={saving}>
      <label htmlFor={id + 'comment'}>ความเห็นของที่ปรึกษา (ไม่บังคับ)</label>
      <textarea id={id + 'comment'} rows={3} maxLength={MAX_COMMENT_LENGTH} value={comment} disabled={saving}
        aria-describedby={id + 'comment-help'} onChange={(event) => setComment(event.target.value)} />
      <small id={id + 'comment-help'}>พิมพ์ลงในแบบฟอร์มสองบรรทัด นักศึกษาและผู้ดูแลรายวิชาเห็นข้อความนี้</small>
      {layout.fields.evaluation && (
        <fieldset className={workspace.reviewChoices} disabled={saving}>
          <legend>สรุปการประเมิน</legend>
          {EVALUATIONS.map(([value, label]) => (
            <label key={value}>
              <input type="radio" name={id + 'evaluation'} checked={evaluation === value} onChange={() => { setEvaluation(value); setError('') }} />
              {label}
            </label>
          ))}
        </fieldset>
      )}

      <div className={styles.controls}>
        <label htmlFor={id + 'page'}>หน้าที่กำลังดู</label>
        <select id={id + 'page'} value={page} disabled={saving} onChange={(event) => setPage(Number(event.target.value))}>
          {layout.pages.map((_, index) => <option key={index} value={index + 1}>หน้า {index + 1} จาก {layout.pages.length}</option>)}
        </select>
        <label htmlFor={id + 'size'}>ขนาดลายเซ็น</label>
        <input id={id + 'size'} type="range" min={SIGNATURE_WIDTH.min} max={SIGNATURE_WIDTH.max} step={0.01}
          value={layout.fields.signature.width} disabled={saving} onChange={(event) => resize(Number(event.target.value))} />
      </div>
      <label className={`${workspace.signatureConfirmation} ${styles.together}`}>
        <input type="checkbox" checked={together} disabled={saving} onChange={(event) => setTogether(event.target.checked)} />
        เลื่อนทุกช่องในหน้านี้พร้อมกัน
      </label>
      <div className={styles.sheet} style={{ aspectRatio: `${sheet.width} / ${sheet.height}` }}>
        {here.map((name) => {
          const field = layout.fields[name]
          const size = fieldSize(layout, name)
          return field && (
            <button key={name} type="button" className={styles.marker} data-field={name} disabled={saving}
              aria-label={`ช่อง${LABELS[name]} เลื่อนด้วยปุ่มลูกศรหรือลาก`}
              style={{ left: `${field.x * 100}%`, top: `${field.y * 100}%`, width: `${size.width * 100}%`, height: `${size.height * 100}%` }}
              onPointerDown={(event) => startDrag(event, name)} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}
              onKeyDown={(event) => moveByKey(event, name)}>
              <span>{LABELS[name]}</span>
            </button>
          )
        })}
      </div>
      {elsewhere.length > 0 && (
        <ul className={styles.elsewhere}>
          {elsewhere.map((name) => (
            <li key={name}>
              <span>{LABELS[name]}อยู่หน้า {layout.fields[name]?.page}</span>
              <button type="button" disabled={saving} onClick={() => bringHere(name)}>ย้ายมาหน้านี้</button>
            </li>
          ))}
        </ul>
      )}
      <small>ลากช่อง หรือเลือกช่องแล้วกดปุ่มลูกศร ให้ตรงกับแบบฟอร์มในตัวอย่าง ระบบใส่วันที่อนุมัติให้เอง</small>
      <div className={styles.preview} aria-busy={!preview.url && !preview.problem}>
        {preview.url ? (
          <>
            <iframe title={`ตัวอย่างหน้า ${page}`} src={preview.url + '#toolbar=0&navpanes=0&view=Fit'} />
            <a href={preview.url} target="_blank" rel="noopener noreferrer">เปิดตัวอย่างในแท็บใหม่</a>
          </>
        ) : preview.problem ? <p role="alert">{preview.problem}</p> : <p role="status">กำลังสร้างตัวอย่าง…</p>}
      </div>

      <label htmlFor={id + 'password'}>รหัสผ่านของคุณ</label>
      <input id={id + 'password'} type="password" className={workspace.dateInput} autoComplete="current-password"
        value={password} onChange={(event) => setPassword(event.target.value)} disabled={saving} aria-describedby={id + 'password-help'} required />
      <small id={id + 'password-help'}>
        ระบบจะสร้างสำเนาที่มีลายเซ็น ชื่อ เวลา และรหัสอ้างอิง ต้นฉบับยังอยู่ ผู้ดูแลรายวิชาและนักศึกษาในกลุ่มจะเห็นสำเนานี้
      </small>
      {error && <p className={workspace.error} role="alert">{error}</p>}
      <SessionExpiredLink message={error} />
      <button type="submit" className={workspace.primaryButton} disabled={saving}>{saving ? 'กำลังบันทึก…' : submitLabel}</button>
    </form>
  )
}
