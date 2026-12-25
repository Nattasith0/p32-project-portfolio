'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { dataImportErrorMessage, linkImportPerson, listImportPeople, type ImportPerson, type ImportRole } from '../../api/dataImportApi'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import { Card, Row, Rows } from '../ui/Kit'
import fields from '../continuation/ContinuationWorkspace.module.css'
import styles from '../reports/ReportWorkspace.module.css'

const kinds = { student: 'นักศึกษา', staff: 'ที่ปรึกษา' } as const

function LinkForm({ person, admin, busy, onSave }: {
  person: ImportPerson; admin: boolean; busy: boolean; onSave: (username: string | null, reason: string | null) => void
}) {
  const id = useId()
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const unlink = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'unlink'
    onSave(unlink ? null : String(form.get('username')).trim(), admin ? String(form.get('reason')).trim() : null)
  }
  return (
    <details className={fields.decision}>
      <summary>{person.account ? 'แก้หรือยกเลิกการจับคู่' : 'จับคู่กับบัญชี'}</summary>
      <form className={styles.form} onSubmit={submit}>
        <label htmlFor={id + '-user'}>ชื่อบัญชีใน P32</label>
        <input id={id + '-user'} className={fields.control} name="username" maxLength={100} autoComplete="off" spellCheck={false} required={!person.account} disabled={busy} />
        {admin ? <>
          <label htmlFor={id + '-reason'}>เหตุผล</label>
          <input id={id + '-reason'} className={fields.control} name="reason" maxLength={500} required disabled={busy} />
        </> : <p className={fields.fileNote}>ตรวจว่าเป็นบัญชีของคนนี้จริงก่อนบันทึก จับคู่แล้วแก้เองไม่ได้ ต้องแจ้งผู้ดูแลระบบ</p>}
        <div className={fields.files}>
          <button type="submit" value="link" className={styles.secondaryButton} disabled={busy}>บันทึกการจับคู่</button>
          {person.account && <button type="submit" value="unlink" className={styles.secondaryButton} disabled={busy}>ยกเลิกการจับคู่</button>}
        </div>
      </form>
    </details>
  )
}

/** รหัสบุคคลจากแพ็กที่รอจับคู่กับบัญชี คนที่ยังไม่จับคู่ยังเข้าโครงงานไม่ได้ */
export default function ImportPeople({ role }: { role: ImportRole }) {
  const admin = role === 'system_admin'
  const [waiting, setWaiting] = useState(true)
  const [page, setPage] = useState<{ people: ImportPerson[]; nextCursor: string | null } | null>(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const pending = useRef<AbortController | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    pending.current = controller
    listImportPeople(role, true, null, controller.signal).then(
      (data) => { if (!controller.signal.aborted) setPage(data) },
      (failure) => { if (!controller.signal.aborted) setError(dataImportErrorMessage(failure)) },
    ).finally(() => { if (!controller.signal.aborted) { pending.current = null; setBusy(false) } })
    return () => { pending.current?.abort(); pending.current = null }
  }, [role])

  async function run(operation: (signal: AbortSignal) => Promise<void>) {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setBusy(true); setError(''); setMessage('')
    try {
      await operation(controller.signal)
    } catch (failure) {
      if (!controller.signal.aborted) setError(dataImportErrorMessage(failure))
    } finally {
      if (!controller.signal.aborted) { pending.current = null; setBusy(false) }
    }
  }

  const load = (nextWaiting: boolean, after: string | null) => run(async (signal) => {
    const data = await listImportPeople(role, nextWaiting, after, signal)
    if (signal.aborted) return
    setWaiting(nextWaiting)
    setPage((current) => after && current ? { ...data, people: [...current.people, ...data.people] } : data)
  })

  const save = (person: ImportPerson, username: string | null, reason: string | null) => run(async (signal) => {
    await linkImportPerson(role, person.personRefId, username, reason, signal)
    if (signal.aborted) return
    setMessage(username === null ? `ยกเลิกการจับคู่ ${person.ref} แล้ว` : `จับคู่ ${person.ref} แล้ว คนนี้เข้าโครงงานได้ทันที`)
    const data = await listImportPeople(role, waiting, null, signal)
    if (!signal.aborted) setPage(data)
  })

  return (
    <Card title="จับคู่รหัสบุคคลกับบัญชี" action={
      <button type="button" className={styles.secondaryButton} disabled={busy} onClick={() => void load(!waiting, null)}>{waiting ? 'ดูทั้งหมด' : 'ดูเฉพาะที่รอจับคู่'}</button>
    }>
      <p>แพ็กจาก P3.1 ระบุคนด้วยรหัส คนที่ยังไม่จับคู่จะยังไม่เห็นโครงงาน</p>
      {error && <div role="alert"><p className={styles.feedback}>{error}</p><SessionExpiredLink message={error} /></div>}
      {message && <p role="status" className={styles.feedback}>{message}</p>}
      {busy && !page && <p role="status">กำลังโหลด…</p>}
      {page && (page.people.length === 0
        ? <p className={styles.emptyState}>{waiting ? 'ไม่มีรหัสที่รอจับคู่' : 'ยังไม่มีรหัสบุคคลจากการนำเข้า'}</p>
        : <Rows>
          {page.people.map((person) => (
            <Row key={person.personRefId} title={`${kinds[person.kind]} ${person.ref}`}
              note={`${person.account ? `${person.account.displayName} (${person.account.username}) · ` : ''}${person.projects.slice(0, 3).join(', ')}${person.projects.length > 3 ? ` และอีก ${person.projects.length - 3} โครงงาน` : ''}`}
              tag={person.account ? 'จับคู่แล้ว' : 'รอจับคู่บัญชี'} tone={person.account ? 'ok' : 'wait'}>
              {person.canLink ? <LinkForm key={person.account?.username ?? ''} person={person} admin={admin} busy={busy} onSave={(username, reason) => void save(person, username, reason)} />
                : !person.account && <p>เคยจับคู่แล้วและถูกยกเลิก ให้ผู้ดูแลระบบจับคู่ใหม่</p>}
            </Row>
          ))}
        </Rows>)}
      {page?.nextCursor && <button type="button" className={styles.secondaryButton} disabled={busy} onClick={() => void load(waiting, page.nextCursor)}>แสดงเพิ่ม</button>}
    </Card>
  )
}
