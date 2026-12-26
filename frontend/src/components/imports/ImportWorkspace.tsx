'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import {
  confirmImport, DataImportError, dataImportErrorMessage, describeChanges, getImportOverview, importStatuses, issueLabel, orderImportRows, previewImport, readPackFile, rejectReceivedBatch,
  type ImportOverview, type ImportPreview, type ImportRole, type ImportRow, type ImportSource, type ReceivedBatch,
} from '../../api/dataImportApi'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import FileDrop from '../ui/FileDrop'
import { Card, PageHead, Row, Rows } from '../ui/Kit'
import fields from '../continuation/ContinuationWorkspace.module.css'
import styles from '../reports/ReportWorkspace.module.css'
import ImportPeople from './ImportPeople'

const dateTime = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })
const PAGE = 50
const systems: Record<string, string> = { P1P2: 'P1P2', P31: 'P3.1' }

const texts = {
  course_manager: {
    title: 'นำเข้าโครงงาน', from: 'ข้อมูลโครงงานที่อนุมัติแล้วจาก P3.1 (IF02)', unit: 'โครงงาน',
    help: 'เลือกไฟล์แพ็ก JSON ที่ได้จาก P3.1 ระบบจะแสดงผลตรวจก่อน ยังไม่บันทึกจนกว่าคุณจะยืนยัน',
  },
  system_admin: {
    title: 'นำเข้ารายวิชา', from: 'ข้อมูลอ้างอิงจาก P1P2 (IF01)', unit: 'รายการ',
    help: 'เลือกไฟล์แพ็ก JSON ที่ได้จาก P1P2 ระบบจะแสดงผลตรวจก่อน ยังไม่บันทึกจนกว่าคุณจะยืนยัน',
  },
} as const

function rowNote(row: ImportRow) {
  const course = row.course ? `${row.course.courseCode} ภาคเรียน ${row.course.termCode}/${row.course.academicYear}` : row.newCourse ? `${row.courseCode} (รายวิชาใหม่)` : ''
  return [`รายการ ${row.recordId ?? 'ไม่มีรหัส'}${row.version ? ` รุ่น ${row.version}` : ''}`, course].filter(Boolean).join(' · ')
}

export default function ImportWorkspace({ role }: { role: ImportRole }) {
  const text = texts[role]
  const id = useId()
  const [overview, setOverview] = useState<ImportOverview | null>(null)
  const [offering, setOffering] = useState('')
  const [managers, setManagers] = useState<Record<string, string>>({})
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [stale, setStale] = useState(false)
  const [shown, setShown] = useState(PAGE)
  const [received, setReceived] = useState<ReceivedBatch | null>(null)
  const [busy, setBusy] = useState<'' | 'load' | 'check' | 'confirm' | 'reject'>('load')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [peopleKey, setPeopleKey] = useState(0)
  const source = useRef<ImportSource | null>(null)
  const form = useRef<HTMLFormElement>(null)
  const status = useRef<HTMLParagraphElement>(null)
  const pending = useRef<AbortController | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    pending.current = controller
    getImportOverview(role, controller.signal).then((data) => {
      if (controller.signal.aborted) return
      setOverview(data)
      if (data.offerings.length === 1) setOffering(data.offerings[0].courseOfferingId)
    }, (failure) => { if (!controller.signal.aborted) setError(dataImportErrorMessage(failure)) })
      .finally(() => { if (!controller.signal.aborted) { pending.current = null; setBusy('') } })
    return () => { pending.current?.abort(); pending.current = null }
  }, [role])

  async function run(kind: 'check' | 'confirm' | 'reject', operation: (signal: AbortSignal) => Promise<void>) {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setBusy(kind); setError(''); setMessage('')
    try {
      await operation(controller.signal)
    } catch (failure) {
      if (controller.signal.aborted) return
      // ผลตรวจใช้ยืนยันต่อไม่ได้แล้ว แต่ไฟล์และค่าที่กรอกยังอยู่ ให้กดตรวจใหม่ได้ทันที
      if (failure instanceof DataImportError && ['PREVIEW_CHANGED', 'IMPORT_NOT_READY', 'BATCH_CONFLICT', 'BATCH_REJECTED', 'RECEIVED_BATCH_NOT_FOUND'].includes(failure.code)) setStale(true)
      setError(dataImportErrorMessage(failure))
    } finally {
      if (!controller.signal.aborted) { pending.current = null; setBusy('') }
    }
  }

  // เปลี่ยนไฟล์ รายวิชา หรือผู้ดูแล ผลตรวจเดิมใช้ยืนยันไม่ได้
  function reset() { source.current = null; setReceived(null); setPreview(null); setStale(false); setManagers({}); setMessage(''); setError('') }

  const options = () => ({
    courseOfferingId: role === 'course_manager' && offering ? offering : null,
    managers: Object.fromEntries(Object.entries(managers).map(([ref, name]) => [ref, name.trim()]).filter(([, name]) => name)),
  })

  function checkSource(read: () => Promise<ImportSource> | ImportSource, picked = options()) {
    void run('check', async (signal) => {
      const next = await read()
      if (signal.aborted) return
      const result = await previewImport(role, next, picked, signal)
      if (signal.aborted) return
      source.current = next
      setPreview(result); setStale(false); setShown(PAGE)
      // เปิดจากรายการด้านบน ผลอยู่ถัดลงไป จึงพาไปที่ผลตรวจ
      if ('receivedId' in next) requestAnimationFrame(() => status.current?.focus())
    })
  }

  function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (received) return checkSource(() => ({ receivedId: received.receivedId }))
    const file = new FormData(event.currentTarget).get('pack')
    if (file instanceof File) checkSource(async () => ({ batch: await readPackFile(file) }))
  }

  function open(item: ReceivedBatch) {
    if (pending.current) return
    reset()
    form.current?.reset()
    setReceived(item)
    checkSource(() => ({ receivedId: item.receivedId }), { ...options(), managers: {} })
  }

  // บันทึกสำเร็จแล้ว การโหลดประวัติไม่สำเร็จจึงไม่ทำให้ผลดูเหมือนล้มเหลว
  async function finish(done: string, signal: AbortSignal) {
    reset()
    form.current?.reset()
    setMessage(done)
    const latest = await getImportOverview(role, signal).catch(() => null)
    if (latest && !signal.aborted) setOverview(latest)
  }

  function reject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const reason = String(new FormData(event.currentTarget).get('reason') ?? '').trim()
    if (!received || !reason) return
    void run('reject', async (signal) => {
      await rejectReceivedBatch(role, received.receivedId, reason, signal)
      if (!signal.aborted) await finish(`ไม่รับแพ็ก ${received.batchId} แล้ว ผู้ส่งจะเห็นเหตุผลนี้`, signal)
    })
  }

  function confirm() {
    const current = source.current
    if (!preview?.canConfirm || stale || !current) return
    void run('confirm', async (signal) => {
      const result = await confirmImport(role, current, options(), preview.fingerprint, signal)
      if (signal.aborted) return
      setPeopleKey((value) => value + 1)
      await finish(result.replayed ? `แพ็กนี้เคยรับแล้ว ใบรับผล ${result.receiptId}` : `นำเข้าแล้ว ใบรับผล ${result.receiptId}`, signal)
    })
  }

  const problems = preview?.rows.filter((row) => row.issues.length > 0).length ?? 0
  const fresh = preview?.rows.filter((row) => row.issues.length === 0 && row.status !== 'same').length ?? 0
  const rows = preview ? orderImportRows(preview.rows) : []

  return (
    <section aria-labelledby={id + '-title'}>
      <PageHead id={id + '-title'} title={text.title}><p>{text.from}</p></PageHead>
      {error && <div role="alert"><p className={styles.feedback}>{error}</p><SessionExpiredLink message={error} /></div>}
      {message && <p role="status" className={styles.feedback}>{message}</p>}
      {busy === 'load' && <p role="status">กำลังโหลด…</p>}

      {overview && <div className={styles.workspace}>
        {overview.received.length > 0 && <Card title="แพ็กที่ระบบต้นทางส่งเข้ามา">
          <p>ยังไม่บันทึกเป็นข้อมูลจริงจนกว่าจะมีคนตรวจและยืนยัน</p>
          <Rows>
            {overview.received.map((item) => <Row key={item.receivedId} title={item.batchId} tag="รอตรวจ" tone="wait"
              note={<>จาก {systems[item.sourceSystem] ?? item.sourceSystem} · {item.recordCount} รายการ · ภาคเรียน {item.termCode}/{item.academicYear} · ส่งเมื่อ <time dateTime={item.receivedAt}>{dateTime.format(new Date(item.receivedAt))}</time></>}
              action={item.canOpen && <button type="button" className={styles.secondaryButton} aria-label={`เปิดตรวจแพ็ก ${item.batchId}`} disabled={busy !== ''} onClick={() => open(item)}>เปิดตรวจ</button>}>
              {!item.canOpen && <p>แพ็กโครงงาน (IF02) ผู้ดูแลรายวิชาเป็นผู้เปิดตรวจ หากค้างนาน ให้ตรวจว่ามีผู้ดูแลรายวิชาของภาคเรียนนี้แล้ว</p>}
            </Row>)}
          </Rows>
        </Card>}

        <Card title="ตรวจแพ็กก่อนนำเข้า">
          <form ref={form} className={styles.form} onSubmit={check}>
            {!received && <p id={id + '-help'}>{text.help}</p>}
            {role === 'course_manager' && <>
              <label htmlFor={id + '-course'}>รายวิชาสำหรับโครงงานใหม่</label>
              <select id={id + '-course'} className={fields.control} value={offering} disabled={busy !== ''} onChange={(event) => { setOffering(event.target.value); setStale(true) }}>
                <option value="">ใช้รหัสรายวิชาในแพ็ก</option>
                {overview.offerings.map((item) => <option key={item.courseOfferingId} value={item.courseOfferingId}>{item.courseCode} ภาคเรียน {item.termCode}/{item.academicYear}</option>)}
              </select>
              {overview.offerings.length === 0 && <p>คุณยังไม่ได้รับมอบหมายให้ดูแลรายวิชา ติดต่อผู้ดูแลระบบ</p>}
            </>}
            {received ? <>
              <p>กำลังตรวจแพ็ก <strong>{received.batchId}</strong> ที่ {systems[received.sourceSystem] ?? received.sourceSystem} ส่งเข้ามา</p>
              <button type="button" className={styles.secondaryButton} disabled={busy !== ''} onClick={reset}>ใช้ไฟล์แทน</button>
            </> : <><label htmlFor={id + '-pack'}>ไฟล์แพ็ก</label>
            <FileDrop id={id + '-pack'} name="pack" accept=".json,application/json" hint="เลือกไฟล์ JSON หรือลากมาวาง (ไม่เกิน 5 MiB)"
              aria-describedby={id + '-help'} required disabled={busy !== ''} onChange={reset} /></>}
            <button className={styles.primaryButton} type="submit" disabled={busy !== ''}>{busy === 'check' ? 'กำลังตรวจ…' : preview ? 'ตรวจแพ็กอีกครั้ง' : 'ตรวจแพ็ก'}</button>
          </form>
        </Card>

        {preview && <Card title={`ผลตรวจแพ็ก ${preview.batch.batchId}`}>
          <p role="status" ref={status} tabIndex={-1}>
            {preview.receiptId ? `แพ็กนี้เคยรับแล้ว ใบรับผล ${preview.receiptId}`
              : stale ? 'ข้อมูลเปลี่ยนไปหลังตรวจ กดตรวจแพ็กอีกครั้งก่อนยืนยัน'
                : problems > 0 ? `ยังนำเข้าไม่ได้ มี ${problems} จาก ${preview.rows.length} รายการที่ต้องแก้หรือรอข้อมูล`
                  : fresh === 0 ? 'ทุกรายการเคยรับแล้ว ไม่มีข้อมูลใหม่' : `พร้อมนำเข้า ${fresh} ${text.unit} ภาคเรียน ${preview.batch.termCode}/${preview.batch.academicYear}`}
          </p>
          {preview.ignoredAttachments > 0 && <p>แพ็กมีไฟล์แนบ {preview.ignoredAttachments} ไฟล์ ระบบยังไม่รับไฟล์แนบ เก็บเฉพาะรหัสเอกสารอ้างอิง</p>}
          <Rows>
            {rows.slice(0, shown).map((row, index) => {
              const details = [...row.issues.map(issueLabel), ...describeChanges(row)]
              const ref = row.newCourse ? row.target : null
              return (
                <Row key={`${row.recordId}-${index}`} title={[row.target ?? 'อ่านรหัสไม่ได้', row.title].filter(Boolean).join(' · ')} note={rowNote(row)}
                  tag={importStatuses[row.status].label} tone={importStatuses[row.status].tone}>
                  {(details.length > 0 || ref) && <>
                    {details.length > 0 && <ul>{details.map((line) => <li key={line}>{line}</li>)}</ul>}
                    {ref && <div className={fields.field}>
                      <label htmlFor={`${id}-manager-${index}`}>ชื่อบัญชีผู้ดูแลรายวิชา {row.courseCode}</label>
                      <input id={`${id}-manager-${index}`} className={fields.control} maxLength={100} autoComplete="off" spellCheck={false} value={managers[ref] ?? ''} disabled={busy !== ''}
                        onChange={(event) => { const { value } = event.target; setManagers((current) => ({ ...current, [ref]: value })); setStale(true) }} />
                    </div>}
                  </>}
                </Row>
              )
            })}
          </Rows>
          {rows.length > shown && <button type="button" className={styles.secondaryButton} onClick={() => setShown(shown + PAGE)}>แสดงเพิ่ม (อีก {rows.length - shown} รายการ)</button>}
          {preview.canConfirm && !stale && <button type="button" className={styles.primaryButton} disabled={busy !== ''} onClick={confirm}>
            {busy === 'confirm' ? 'กำลังนำเข้า…' : `ยืนยันนำเข้า ${fresh} ${text.unit}`}
          </button>}
          {received && <details className={fields.decision}>
            <summary>ไม่รับแพ็กนี้</summary>
            <form className={styles.form} onSubmit={reject}>
              <label htmlFor={id + '-reason'}>เหตุผลที่แจ้งผู้ส่ง</label>
              <textarea id={id + '-reason'} name="reason" className={fields.control} rows={3} maxLength={500} required disabled={busy !== ''} aria-describedby={id + '-reason-help'} />
              <p id={id + '-reason-help'}>ผู้ส่งต้องออกแพ็กใหม่ด้วยรหัสใหม่ แพ็กนี้จะเปิดอีกไม่ได้</p>
              <button type="submit" className={styles.secondaryButton} disabled={busy !== ''}>{busy === 'reject' ? 'กำลังบันทึก…' : 'ไม่รับแพ็ก'}</button>
            </form>
          </details>}
        </Card>}

        <ImportPeople key={peopleKey} role={role} />

        <Card title="แพ็กที่นำเข้าแล้ว">
          {overview.batches.length === 0 ? <p className={styles.emptyState}>ยังไม่มีการนำเข้า</p> : <Rows>
            {overview.batches.map((batch) => <Row key={batch.receiptId} title={batch.batchId} tag={`${batch.recordCount} รายการ`}
              note={<>นำเข้าโดย {batch.confirmedBy} เมื่อ <time dateTime={batch.confirmedAt}>{dateTime.format(new Date(batch.confirmedAt))}</time> · ใบรับผล {batch.receiptId}</>} />)}
          </Rows>}
        </Card>
      </div>}
    </section>
  )
}
