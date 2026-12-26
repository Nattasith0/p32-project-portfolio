'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { loadSystemLogs, SystemLogError, type ErrorLog, type LoginLog, type LogKind, type LogRow } from '../../api/systemLogApi'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import { Card, Row, Rows } from '../ui/Kit'

const SHOWN = 5
const dateTime = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })
const sections: { kind: LogKind; title: string; empty: string }[] = [
  { kind: 'errors', title: 'ข้อผิดพลาดล่าสุด', empty: 'ยังไม่มีข้อผิดพลาดที่บันทึกไว้' },
  { kind: 'logins', title: 'การเข้าสู่ระบบล่าสุด', empty: 'ยังไม่มีการเข้าสู่ระบบที่บันทึกไว้' },
]

function describe(kind: LogKind, row: LogRow) {
  const time = dateTime.format(new Date(row.at))
  if (kind === 'errors') {
    const item = row as ErrorLog
    return { title: `${item.method} ${item.path}`, note: `${time} · ${item.username ?? 'ไม่ได้เข้าสู่ระบบ'}`, tag: String(item.status), tone: 'bad' as const }
  }
  const ok = (row as LoginLog).outcome === 'success'
  return {
    title: row.username ? `${row.displayName} (${row.username})` : 'ไม่พบบัญชีตามชื่อที่กรอก',
    note: time, tag: ok ? 'สำเร็จ' : 'ไม่สำเร็จ', tone: ok ? 'ok' as const : 'bad' as const,
  }
}

function Latest({ kind, title, empty }: (typeof sections)[number]) {
  const [rows, setRows] = useState<LogRow[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    loadSystemLogs({ kind, from: '', to: '', account: '', requestId: '' }, null, controller.signal)
      .then((page) => setRows(page.items.slice(0, SHOWN)))
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return
        setError(failure instanceof SystemLogError && failure.status === 401
          ? 'การเข้าสู่ระบบหมดอายุ กรุณาเข้าสู่ระบบใหม่' : 'โหลดบันทึกไม่สำเร็จ กรุณารีเฟรชหน้า')
      })
    return () => controller.abort()
  }, [kind])

  return (
    <Card title={title} action={<Link data-button href="/admin/logs" aria-label={`เปิดบันทึก ${title}`}>เปิดบันทึก</Link>}>
      {error ? <><p role="alert">{error}</p><SessionExpiredLink message={error} /></>
        : rows === null ? <p role="status">กำลังโหลด…</p>
          : rows.length === 0 ? <p>{empty}</p>
            : <Rows>{rows.map((row) => <Row key={row.key} {...describe(kind, row)} />)}</Rows>}
    </Card>
  )
}

// สรุปบนหน้าหลักของผู้ดูแลระบบ อ่านจาก API เดียวกับหน้าบันทึก สิทธิ์ตรวจที่ Backend
export default function AdminHomeSummary() {
  return <>{sections.map((section) => <Latest key={section.kind} {...section} />)}</>
}
