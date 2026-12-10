'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { committeeLabels, saveExamSchedule, scheduleErrorMessage, type CommitteeMember, type CommitteeRole, type ExamSchedule } from '../../api/examScheduleApi'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import styles from '../reports/ReportWorkspace.module.css'
import fields from '../continuation/ContinuationWorkspace.module.css'
import layout from './ExamScheduleForm.module.css'
import FileDrop from '../ui/FileDrop'

function newCommittee(roles: CommitteeRole[]) {
  return roles.map((role, index) => ({ id: index, role, name: '', username: '', affiliation: null as CommitteeMember['affiliation'] }))
}

export default function ExamScheduleForm({ requestId, schedule, onSaved }: {
  requestId: string; schedule: ExamSchedule | null; onSaved: () => void
}) {
  const id = useId()
  const pending = useRef<AbortController | null>(null)
  const nextId = useRef(schedule?.committee.length ?? 4)
  const [committee, setCommittee] = useState(() =>
    schedule?.committee.map((person, index) => ({ ...person, id: index })) ?? newCommittee(['chair', 'member', 'member', 'advisor']))
  const memberCount = committee.filter(({ role }) => role === 'member').length
  const maximumMembers = 10 - (committee.length - memberCount)

  function setMemberCount(count: number) {
    if (!Number.isInteger(count) || count < 2 || count > maximumMembers) return
    // Preserve chair/advisor rows and stable IDs when the manager changes the number of members.
    const extra = Array.from({ length: Math.max(0, count - memberCount) }, () => ({
      id: nextId.current++, role: 'member' as const, name: '', username: '', affiliation: null,
    }))
    setCommittee((current) => {
      let kept = 0
      return [...current.filter(({ role }) => role !== 'member' || ++kept <= count), ...extra]
    })
  }

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => () => pending.current?.abort(), [])

  function update(personId: number, change: Partial<CommitteeMember>) {
    setCommittee((current) => current.map((person) => person.id === personId ? { ...person, ...change } : person))
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current) return
    const data = new FormData(event.currentTarget)
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    setError('')
    try {
      await saveExamSchedule(requestId, data, schedule?.revision ?? 0, committee.map(({ role, name, username, affiliation }) => ({
        role, name, affiliation, username: username?.trim() || null,
      })), controller.signal)
      if (!controller.signal.aborted) onSaved()
    } catch (failure) {
      if (!controller.signal.aborted) setError(scheduleErrorMessage(failure))
    } finally {
      if (!controller.signal.aborted) {
        pending.current = null
        setBusy(false)
      }
    }
  }

  return (
    <details className={fields.decision}>
      <summary>{schedule ? 'แก้ไขกำหนดสอบ' : 'บันทึกกรรมการและกำหนดสอบ'}</summary>
      <form className={styles.form} onSubmit={save} aria-busy={busy}>
        <label htmlFor={id + '-date'}>วันที่สอบ</label>
        <input id={id + '-date'} className={fields.control} name="examDate" type="date" min="2000-01-01" max="2199-12-31"
          defaultValue={schedule?.examDate} required disabled={busy} />
        <label htmlFor={id + '-time'}>เวลาเริ่มสอบ (เวลาไทย)</label>
        <input id={id + '-time'} className={fields.control} name="startTime" type="time"
          defaultValue={schedule?.startTime} required disabled={busy} />
        <label htmlFor={id + '-room'}>ห้องสอบหรือสถานที่</label>
        <input id={id + '-room'} className={fields.control} name="room" defaultValue={schedule?.room}
          maxLength={200} required disabled={busy} />
        <fieldset className={layout.committee}>
          <legend>คณะกรรมการสอบ</legend>
          <p>ประธาน 1 คน กรรมการในหลักสูตรอย่างน้อย 2 คน และที่ปรึกษาอย่างน้อย 1 คน รวมไม่เกิน 10 คน รอบนี้รองรับเฉพาะบุคลากรในหลักสูตร</p>
          <label htmlFor={id + '-member-count'}>จำนวนกรรมการในหลักสูตร (ไม่รวมประธานและที่ปรึกษา)</label>
          <select id={id + '-member-count'} className={fields.control} value={memberCount} disabled={busy}
            onChange={(event) => setMemberCount(Number(event.target.value))}>
            {memberCount < 2 && <option value={memberCount} disabled>{memberCount} คน — ต้องเพิ่มให้ครบอย่างน้อย 2 คน</option>}
            {Array.from({ length: Math.max(0, maximumMembers - 1) }, (_, index) => index + 2).map((count) =>
              <option key={count} value={count}>{count} คน</option>)}
          </select>
          <small>กรอกชื่อบัญชีเมื่อต้องการให้กรรมการเปิดกำหนดสอบในระบบ หากลดจำนวน รายชื่อกรรมการท้ายรายการจะถูกนำออก</small>
          {committee.map((person, index) => (
            <fieldset className={layout.person} key={person.id}>
              <legend>รายชื่อที่ {index + 1}</legend>
              <label htmlFor={id + '-role-' + person.id}>หน้าที่</label>
              <select id={id + '-role-' + person.id} className={fields.control} value={person.role} disabled={busy}
                onChange={(event) => update(person.id, { role: event.target.value as CommitteeRole })}>
                {Object.entries(committeeLabels).map(([role, label]) => <option key={role} value={role}>{label}</option>)}
              </select>
              <label htmlFor={id + '-name-' + person.id}>ชื่อกรรมการตามเอกสาร</label>
              <input id={id + '-name-' + person.id} className={fields.control} value={person.name} maxLength={200} required disabled={busy}
                onChange={(event) => update(person.id, { name: event.target.value })} />
              <label htmlFor={id + '-username-' + person.id}>ชื่อบัญชี P32 (ถ้ามี)</label>
              <input id={id + '-username-' + person.id} className={fields.control} value={person.username ?? ''} maxLength={128} disabled={busy}
                onChange={(event) => update(person.id, { username: event.target.value })} />
              <label className={styles.signatureConfirmation}>
                <input type="checkbox" checked={person.affiliation === 'internal_program'} required disabled={busy}
                  onChange={(event) => update(person.id, { affiliation: event.target.checked ? 'internal_program' : null })} />
                ยืนยันว่าบุคคลนี้อยู่ในหลักสูตรตามหลักฐานแต่งตั้ง
              </label>
              {!person.affiliation && <small>ยังไม่ได้ยืนยันสังกัด ต้องตรวจและยืนยันก่อนบันทึกฉบับใหม่</small>}
              {committee.length > 4 && (
                <button type="button" className={styles.secondaryButton} disabled={busy}
                  onClick={() => setCommittee((current) => current.filter((member) => member.id !== person.id))}>ลบรายชื่อนี้</button>
              )}
            </fieldset>
          ))}
          {committee.length < 10 && <button type="button" className={styles.secondaryButton} disabled={busy} onClick={() => {
            const member = { id: nextId.current++, role: 'member' as const, name: '', username: '', affiliation: null }
            setCommittee((current) => [...current, member])
          }}>เพิ่มกรรมการ</button>}
        </fieldset>
        <label htmlFor={id + '-appointment'}>หลักฐานแต่งตั้งที่อนุมัติแล้ว (PDF)</label>
        <FileDrop id={id + '-appointment'} name="appointment"
          aria-describedby={id + '-hint'} required disabled={busy} />
        <small id={id + '-hint'}>แนบ ENG.P.04 หรือหลักฐานแต่งตั้งฉบับอนุมัติ ขนาดไม่เกิน 5 MiB</small>
        <label className={styles.signatureConfirmation}>
          <input type="checkbox" name="confirmed" value="true" required disabled={busy} />
          ตรวจรายชื่อและวัน เวลา ห้องสอบเทียบกับหลักฐานแล้ว
        </label>
        {error && <p role="alert" className={styles.error}>{error}</p>}
        <SessionExpiredLink message={error} />
        <button type="submit" className={styles.primaryButton} disabled={busy}>{busy ? 'กำลังบันทึก…' : 'ยืนยันและเผยแพร่กำหนดสอบ'}</button>
      </form>
    </details>
  )
}
