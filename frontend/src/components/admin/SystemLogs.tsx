'use client'

import { useEffect, useState, type FormEvent } from 'react'
import {
  loadSystemLogs, logKinds, SystemLogError,
  type ErrorLog, type LogFilters, type LoginLog, type LogKind, type LogRow, type RoleLog,
} from '../../api/systemLogApi'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import { roleLabels } from '../layout/workspaceNavigation'
import { PageHead, Row, Rows } from '../ui/Kit'
import styles from './SystemLogs.module.css'

const dateTime = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Asia/Bangkok' })
const empty: LogFilters = { kind: 'errors', from: '', to: '', account: '', requestId: '' }

function failureMessage(error: unknown) {
  const status = error instanceof SystemLogError ? error.status : 0
  if (status === 401) return 'การเข้าสู่ระบบหมดอายุ กรุณาเข้าสู่ระบบใหม่'
  if (status === 403) return 'บัญชีนี้ไม่มีสิทธิ์ดูบันทึกตรวจสอบระบบ'
  if (status === 400) return 'ตัวกรองไม่ถูกต้อง กรุณาตรวจวันที่และรหัสคำขอ'
  return 'โหลดบันทึกไม่สำเร็จ กรุณาลองอีกครั้ง'
}

const account = (row: LogRow, unknown: string) => row.username ? `${row.displayName} (${row.username})` : unknown

function LogItem({ kind, row }: { kind: LogKind; row: LogRow }) {
  const meta = <span className={styles.meta}>{dateTime.format(new Date(row.at))} · รหัสคำขอ {row.requestId}</span>
  if (kind === 'errors') {
    const item = row as ErrorLog
    return (
      <Row title={`${item.method} ${item.path}`} note={account(item, 'ไม่ได้เข้าสู่ระบบ')} tag={String(item.status)} tone="bad">
        <span className={styles.meta}>
          {item.errorCode ? `ชนิด ${item.errorCode}` : 'ไม่ทราบชนิด'}{item.source && ` · ตำแหน่งในโค้ด ${item.source}`}
        </span>
        {meta}
      </Row>
    )
  }
  if (kind === 'logins') {
    const item = row as LoginLog
    const ok = item.outcome === 'success'
    return (
      <Row title={account(item, 'ไม่พบบัญชีตามชื่อที่กรอก')} tag={ok ? 'สำเร็จ' : 'ไม่สำเร็จ'} tone={ok ? 'ok' : 'bad'}>{meta}</Row>
    )
  }
  const item = row as RoleLog
  const role = roleLabels[item.roleCode as keyof typeof roleLabels] ?? item.roleCode
  return (
    <Row title={account(item, '')} note={`โดย ${item.actorDisplayName} (${item.actorUsername}) · เหตุผล: ${item.reason}`}
      tag={`${item.action === 'assign' ? 'เพิ่ม' : 'ถอน'} ${role}`} tone={item.action === 'assign' ? 'ok' : 'wait'}>
      {meta}
    </Row>
  )
}

export default function SystemLogs() {
  const [draft, setDraft] = useState<LogFilters>(empty)
  // หนึ่งคำค้น = ตัวกรอง + ตำแหน่งหน้า การกดค้นหาซ้ำสร้างออบเจกต์ใหม่จึงโหลดใหม่
  const [query, setQuery] = useState<{ filters: LogFilters; after: string | null }>({ filters: empty, after: null })
  const [items, setItems] = useState<LogRow[] | null>(null)
  const [cursor, setCursor] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const { filters } = query

  // คำค้นใหม่ยกเลิกคำขอเก่าเสมอ รายการจากตัวกรองเดิมจึงไม่กลับมาทับ
  useEffect(() => {
    const controller = new AbortController()
    loadSystemLogs(query.filters, query.after, controller.signal).then((page) => {
      setItems((current) => query.after === null ? page.items : [...current ?? [], ...page.items])
      setCursor(page.nextCursor)
      setLoading(false)
    }).catch((failure: unknown) => {
      if (controller.signal.aborted) return
      // เสียสิทธิ์แล้วต้องไม่คงรายการเดิมไว้บนจอ
      if (failure instanceof SystemLogError && [401, 403].includes(failure.status)) { setItems(null); setCursor(null) }
      setError(failureMessage(failure))
      setLoading(false)
    })
    return () => controller.abort()
  }, [query])

  function search(next: LogFilters) {
    setItems(null)
    setCursor(null)
    setError('')
    setLoading(true)
    setQuery({ filters: next, after: null })
  }

  function more(after: string) {
    setError('')
    setLoading(true)
    setQuery({ filters, after })
  }

  const submit = (event: FormEvent) => { event.preventDefault(); search({ ...draft }) }
  const field = (key: keyof LogFilters) => ({
    value: draft[key], onChange: (event: { target: { value: string } }) => setDraft({ ...draft, [key]: event.target.value }),
  })

  return (
    <section aria-labelledby="system-log-title">
      <PageHead title="บันทึกตรวจสอบระบบ" id="system-log-title" />
      <div className={styles.tabs} role="group" aria-label="ประเภทบันทึก">
        {(Object.keys(logKinds) as LogKind[]).map((kind) => (
          <button key={kind} type="button" aria-pressed={filters.kind === kind}
            onClick={() => { setDraft({ ...draft, kind }); search({ ...draft, kind }) }}>{logKinds[kind]}</button>
        ))}
      </div>
      <form className={styles.filters} onSubmit={submit}>
        <label>ตั้งแต่วันที่<input type="date" {...field('from')} /></label>
        <label>ถึงวันที่<input type="date" {...field('to')} /></label>
        <label>ชื่อหรือบัญชี<input type="search" maxLength={128} {...field('account')} /></label>
        <label>รหัสคำขอ<input type="search" maxLength={36} placeholder="ใช้เมื่อมีรหัสจากข้อความผิดพลาด" {...field('requestId')} /></label>
        <button type="submit">ค้นหา</button>
      </form>

      {error && <div className={styles.message} role="alert"><p>{error}</p><SessionExpiredLink message={error} /></div>}
      {loading && <p className={styles.message} role="status">กำลังโหลดบันทึก…</p>}
      {items?.length === 0 && !loading && <p className={styles.message} role="status">ไม่มีรายการตามตัวกรองนี้</p>}
      {items && items.length > 0 && (
        <div className={styles.list}>
          <p role="status">แสดง {items.length} รายการ เรียงจากล่าสุด</p>
          <Rows>{items.map((row) => <LogItem key={row.key} kind={filters.kind} row={row} />)}</Rows>
          {cursor && <button type="button" disabled={loading} onClick={() => more(cursor)}>ดูเพิ่มเติม</button>}
        </div>
      )}
    </section>
  )
}
