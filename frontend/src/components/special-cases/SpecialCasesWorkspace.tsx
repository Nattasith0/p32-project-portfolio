'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import {
  assignSpecialCaseRecorder, createSpecialCase, draftCaseIdAfter, incompletePeriodError, listSpecialCases, listSpecialCaseProjects, recordSpecialCaseDecision,
  SpecialCaseError, specialCaseErrorMessage, specialCaseKinds, specialCaseOutcomes, specialCasePdfUrl,
  type SpecialCase, type SpecialCaseProject,
} from '../../api/specialCaseApi'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import styles from '../reports/ReportWorkspace.module.css'
import fields from '../continuation/ContinuationWorkspace.module.css'
import FileDrop from '../ui/FileDrop'
import { PageHead, Picks, Split } from '../ui/Kit'

const dateTime = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })
// วันตามปฏิทินไม่มีเวลา จึงจัดรูปแบบด้วย UTC เพื่อไม่ให้วันเลื่อน
const day = new Intl.DateTimeFormat('th-TH', { dateStyle: 'long', timeZone: 'UTC' })

function Day({ value }: { value: string }) {
  return <time dateTime={value}>{day.format(new Date(value + 'T00:00:00Z'))}</time>
}

function CaseCard({ item, busy, onSave }: {
  item: SpecialCase
  busy: boolean
  onSave: (event: FormEvent<HTMLFormElement>, caseId: string) => void
}) {
  const id = useId()
  const decision = item.decision
  const [periodError, setPeriodError] = useState('')

  // ข้อความวันของคำร้อง I แสดงติดกับฟอร์ม เพื่อให้เห็นช่องที่ต้องแก้ก่อนส่ง
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const invalid = item.kind === 'incomplete'
      ? incompletePeriodError(String(form.get('outcome') ?? ''), String(form.get('startDate') ?? ''), String(form.get('dueDate') ?? '')) : ''
    setPeriodError(invalid)
    if (!invalid) onSave(event, item.caseId)
  }
  return (
    <article className={styles.panel}>
      <h3>{specialCaseKinds[item.kind]} · {decision ? specialCaseOutcomes[decision.outcome] : 'รอบันทึกผลพิจารณา'}</h3>
      <p className={styles.feedback}>{item.reason}</p>
      <p>บันทึกโดย {item.recordedBy} เมื่อ <time dateTime={item.recordedAt}>{dateTime.format(new Date(item.recordedAt))}</time></p>
      <a href={specialCasePdfUrl(item.caseId, 'case')}>ดาวน์โหลดหลักฐานกรณี</a>
      {decision ? (
        <div className={styles.workspace}>
          <p>ผู้มีอำนาจตามเอกสาร {decision.authority}</p>
          {decision.incompletePeriod ? (
            <p>ช่วงตามเอกสารอนุมัติคำร้อง I: <Day value={decision.incompletePeriod.startDate} /> ถึงครบกำหนด <strong><Day value={decision.incompletePeriod.dueDate} /></strong></p>
          ) : item.kind === 'incomplete' && decision.outcome === 'approved' && (
            <p className={fields.fileNote}>ผลนี้บันทึกก่อนมีช่องวันเริ่มและครบกำหนด ข้อมูลช่วงคำร้อง I ยังไม่ครบ ตรวจจากเอกสารอนุมัติ</p>
          )}
          <p className={styles.feedback}>{decision.note}</p>
          <p>บันทึกผลโดย {decision.recordedBy} เมื่อ <time dateTime={decision.recordedAt}>{dateTime.format(new Date(decision.recordedAt))}</time></p>
          <a href={specialCasePdfUrl(item.caseId, 'decision')}>ดาวน์โหลดหลักฐานผลพิจารณา</a>
        </div>
      ) : (
        <details className={fields.decision}>
          <summary>บันทึกผลจากผู้มีอำนาจ</summary>
          <form className={styles.form} onSubmit={submit}>
            <label htmlFor={id + '-outcome'}>ผลตามเอกสาร</label>
            <select id={id + '-outcome'} className={fields.control} name="outcome" defaultValue="" required disabled={busy}>
              <option value="" disabled>เลือกผล</option>
              {Object.entries(specialCaseOutcomes).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
            </select>
            <label htmlFor={id + '-authority'}>ผู้มีอำนาจตามเอกสาร</label>
            <input id={id + '-authority'} className={fields.control} name="authority" maxLength={200} required disabled={busy} />
            <label htmlFor={id + '-note'}>รายละเอียดผลพิจารณา</label>
            <textarea id={id + '-note'} name="note" rows={3} maxLength={2000} required disabled={busy} />
            {item.kind === 'incomplete' && <>
              <p id={id + '-period'} className={fields.fileNote}>เมื่ออนุมัติคำร้อง I ให้กรอกวันตามเอกสารอนุมัติของกรณีนี้ ระบบไม่เลือกระยะเวลาให้ ผลอื่นให้เว้นว่าง</p>
              <label htmlFor={id + '-start'}>วันเริ่มตามเอกสารอนุมัติ</label>
              <input id={id + '-start'} className={fields.control} type="date" name="startDate" min="2000-01-01" max="2100-12-31" aria-describedby={id + '-period'} disabled={busy} />
              <label htmlFor={id + '-due'}>วันครบกำหนดตามเอกสารอนุมัติ</label>
              <input id={id + '-due'} className={fields.control} type="date" name="dueDate" min="2000-01-01" max="2100-12-31" aria-describedby={id + '-period'} disabled={busy} />
            </>}
            <label htmlFor={id + '-pdf'}>หลักฐานผลพิจารณา PDF (ไม่เกิน 5 MiB)</label>
            <FileDrop id={id + '-pdf'} name="pdf" required disabled={busy} />
            {periodError && <p role="alert" className={styles.error}>{periodError}</p>}
            <button type="submit" className={styles.primaryButton} disabled={busy}>บันทึกผลตามเอกสาร</button>
          </form>
        </details>
      )}
    </article>
  )
}

type CasesPage = Awaited<ReturnType<typeof listSpecialCases>>

function ProjectCases({ project }: { project: SpecialCaseProject }) {
  const { projectId } = project
  const [page, setPage] = useState<CasesPage | null>(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const pending = useRef<AbortController | null>(null)
  const draft = useRef<string | null>(null)
  const prefix = useId()

  useEffect(() => {
    const controller = new AbortController()
    pending.current = controller
    listSpecialCases(projectId, null, controller.signal).then(
      (data) => { if (!controller.signal.aborted) setPage(data) },
      (failure) => { if (!controller.signal.aborted) setError(specialCaseErrorMessage(failure)) },
    ).finally(() => { if (!controller.signal.aborted) { pending.current = null; setBusy(false) } })
    return () => { pending.current?.abort(); pending.current = null }
  }, [projectId])

  async function run(after: string | null, write?: (signal: AbortSignal) => Promise<void>, success?: string) {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    setError('')
    setMessage('')
    try {
      if (write) {
        await write(controller.signal)
        if (controller.signal.aborted) return
        setMessage(success ?? '')
      }
      const data = await listSpecialCases(projectId, after, controller.signal)
      if (!controller.signal.aborted) {
        setPage((current) => after && current
          ? { ...data, cases: [...current.cases, ...data.cases] } : data)
      }
    } catch (failure) {
      if (!controller.signal.aborted) {
        // session หมดให้คงฟอร์มไว้ ข้อความที่พิมพ์จะได้ไม่หาย
        if (failure instanceof SpecialCaseError && [403, 404].includes(failure.status)) setPage(null)
        setError(specialCaseErrorMessage(failure))
      }
    } finally {
      if (!controller.signal.aborted) { pending.current = null; setBusy(false) }
    }
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const target = event.currentTarget
    const form = new FormData(target)
    draft.current ??= crypto.randomUUID()
    const caseId = draft.current
    void run(null, async (signal) => {
      try {
        await createSpecialCase(projectId, caseId, form, signal)
      } catch (failure) {
        draft.current = draftCaseIdAfter(caseId, failure)
        throw failure
      }
      draft.current = null
      target.reset()
    }, 'บันทึกกรณีพิเศษแล้ว')
  }

  function decide(event: FormEvent<HTMLFormElement>, caseId: string) {
    const form = new FormData(event.currentTarget)
    void run(null, (signal) => recordSpecialCaseDecision(caseId, form, signal), 'บันทึกผลพิจารณาแล้ว')
  }

  function delegate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const username = String(new FormData(event.currentTarget).get('username') ?? '').trim()
    if (!username) {
      setError('กรุณากรอกชื่อบัญชีผู้บันทึก')
      return
    }
    void run(null, (signal) => assignSpecialCaseRecorder(projectId, username, signal), 'มอบหมายผู้บันทึกแล้ว')
  }

  return (
    <section className={styles.workspace} aria-busy={busy}>
      <div><button type="button" className={styles.secondaryButton} disabled={busy} onClick={() => void run(null)}>โหลดข้อมูลล่าสุด</button></div>
      {busy && <p role="status">กำลังดำเนินการ…</p>}
      {error && <p className={styles.error} role="alert">{error}</p>}
      <SessionExpiredLink message={error} />
      {message && <p role="status">{message}</p>}
      {page && <>
        {project.canDelegate && (
          <details className={styles.panel}>
            <summary>มอบหมายผู้บันทึก</summary>
            <p>{page.recorder ? 'บัญชีที่ได้รับมอบหมาย ' + page.recorder : 'ยังไม่มีผู้ได้รับมอบหมาย'}</p>
            <form className={styles.form} onSubmit={delegate}>
              <label htmlFor={prefix + '-user'}>ชื่อบัญชีที่ปรึกษาหรือกรรมการสอบของโครงงานนี้</label>
              <input id={prefix + '-user'} className={fields.control} name="username" maxLength={100} required disabled={busy} aria-describedby={prefix + '-user-hint'} />
              <p id={prefix + '-user-hint'}>เมื่อถูกถอนจากโครงงาน การมอบหมายจะสิ้นสุดทันที หากกลับมาต้องมอบหมายใหม่</p>
              <div className={styles.actions}>
                <button type="submit" className={styles.primaryButton} disabled={busy}>บันทึกการมอบหมาย</button>
                {page.recorder && <button type="button" className={styles.secondaryButton} disabled={busy} onClick={() => void run(
                  null, (signal) => assignSpecialCaseRecorder(projectId, null, signal), 'ถอนการมอบหมายแล้ว',
                )}>ถอนการมอบหมาย</button>}
              </div>
            </form>
          </details>
        )}
        <details className={styles.panel}>
          <summary>บันทึกกรณีพิเศษใหม่</summary>
          <form className={styles.form} onSubmit={create}>
            <label htmlFor={prefix + '-kind'}>ประเภทกรณี</label>
            <select id={prefix + '-kind'} className={fields.control} name="kind" defaultValue="" required disabled={busy}>
              <option value="" disabled>เลือกประเภท</option>
              {Object.entries(specialCaseKinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <label htmlFor={prefix + '-reason'}>เหตุผล</label>
            <textarea id={prefix + '-reason'} name="reason" rows={3} maxLength={2000} required disabled={busy} />
            <label htmlFor={prefix + '-pdf'}>หลักฐานกรณี PDF (ไม่เกิน 5 MiB)</label>
            <FileDrop id={prefix + '-pdf'} name="pdf" required disabled={busy} />
            <button className={styles.primaryButton} type="submit" disabled={busy}>บันทึกกรณีพิเศษ</button>
          </form>
        </details>
        {page.cases.length === 0 && <p>ยังไม่มีกรณีพิเศษของโครงงานนี้</p>}
        {page.cases.map((item) => <CaseCard key={item.caseId} item={item} busy={busy} onSave={decide} />)}
        {page.nextCursor && <div><button type="button" className={styles.secondaryButton} disabled={busy}
          onClick={() => void run(page.nextCursor)}>ดูกรณีเพิ่มเติม</button></div>}
      </>}
    </section>
  )
}

type ProjectsPage = Awaited<ReturnType<typeof listSpecialCaseProjects>>

export default function SpecialCasesWorkspace() {
  const [projects, setProjects] = useState<ProjectsPage | null>(null)
  const [page, setPage] = useState({ after: null as string | null })
  const [target, setTarget] = useState('')
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    listSpecialCaseProjects(page.after, controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) setProjects((current) => page.after && current
          ? { ...result, projects: [...current.projects, ...result.projects] } : result)
      },
      (failure) => { if (!controller.signal.aborted) setError(specialCaseErrorMessage(failure)) },
    ).finally(() => { if (!controller.signal.aborted) setBusy(false) })
    return () => controller.abort()
  }, [page])

  function load(after: string | null) {
    setError('')
    setBusy(true)
    if (after === null) { setProjects(null); setTarget('') }
    setPage({ after })
  }

  const selected = projects?.projects.find((project) => project.projectId === target)
  return (
    <section aria-busy={busy}>
      <PageHead title="กรณีพิเศษของโครงงาน"><p>กรณีและผลพิจารณาตามหลักฐานของรายวิชา</p></PageHead>
      <div className={styles.toolbar}>
        <button type="button" className={styles.secondaryButton} disabled={busy} onClick={() => load(null)}>โหลดโครงงานล่าสุด</button>
      </div>
      {busy && <p role="status">กำลังโหลดโครงงาน…</p>}
      {error && <p className={styles.error} role="alert">{error}</p>}
      <SessionExpiredLink message={error} />
      {projects?.projects.length === 0 && <p>ยังไม่มีโครงงานที่คุณได้รับสิทธิ์บันทึกกรณีพิเศษ</p>}
      {!!projects?.projects.length && (
        <Split list={(
          <>
            <Picks label="โครงงาน" selected={target} onSelect={setTarget} items={projects.projects.map((project) => ({
              id: project.projectId, title: project.groupLabel, note: `${project.courseCode} · เทอม ${project.termCode}/${project.academicYear}`,
            }))} />
            {projects.nextCursor && <div><button type="button" className={styles.secondaryButton} disabled={busy}
              onClick={() => load(projects.nextCursor)}>ดูโครงงานเพิ่มเติม</button></div>}
          </>
        )}>
          {selected ? <ProjectCases project={selected} key={selected.projectId} /> : <p className={styles.emptyState}>เลือกโครงงานจากรายการ</p>}
        </Split>
      )}
    </section>
  )
}
