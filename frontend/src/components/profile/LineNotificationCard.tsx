'use client'

import { useEffect, useId, useRef, useState } from 'react'
import {
  getLineSettings, lineModeNote, notificationSettingsErrorMessage, requestLineCode, setLineEnabled, unlinkLine, type LineLinkCode, type LineSettings,
} from '../../api/notificationSettingsApi'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import styles from '../reports/ReportWorkspace.module.css'
import { events } from './EmailNotificationCard'
import design from './ProfileWorkspace.module.css'

const CHECK_EVERY = 3000

// CFR-09.02: ผูก LINE ด้วยรหัสใช้ครั้งเดียวที่ผู้ใช้ส่งในแชตเอง หน้านี้คอยดูจนเชื่อมต่อสำเร็จ
export default function LineNotificationCard({ roles }: { roles: string[] }) {
  const [settings, setSettings] = useState<LineSettings | null>(null)
  const [link, setLink] = useState<LineLinkCode | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const pending = useRef<AbortController | null>(null)
  const id = useId()

  useEffect(() => {
    const controller = new AbortController()
    getLineSettings(controller.signal).then(
      (value) => { if (!controller.signal.aborted) { setSettings(value); setError('') } },
      (failure) => { if (!controller.signal.aborted) setError(notificationSettingsErrorMessage(failure)) },
    )
    return () => controller.abort()
  }, [attempt])
  useEffect(() => () => pending.current?.abort(), [])

  // ระหว่างแสดงรหัส ตรวจเป็นระยะว่าเชื่อมต่อแล้วหรือรหัสหมดอายุ ตรวจไม่สำเร็จก็ลองรอบถัดไป
  useEffect(() => {
    if (!link) return undefined
    const controller = new AbortController()
    const timer = setInterval(async () => {
      if (Date.parse(link.expiresAt) <= Date.now()) {
        setLink(null)
        setMessage('รหัสหมดอายุแล้ว กดเชื่อมต่อ LINE เพื่อขอรหัสใหม่')
        return
      }
      const value = await getLineSettings(controller.signal).catch(() => null)
      if (controller.signal.aborted || !value?.linked) return
      setSettings(value)
      setLink(null)
      setMessage('เชื่อมต่อ LINE แล้ว เริ่มรับแจ้งเตือนได้เลย')
    }, CHECK_EVERY)
    return () => { controller.abort(); clearInterval(timer) }
  }, [link])

  async function run(action: (signal: AbortSignal) => Promise<string>) {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const done = await action(controller.signal)
      if (!controller.signal.aborted) setMessage(done)
    } catch (failure) {
      if (!controller.signal.aborted) setError(notificationSettingsErrorMessage(failure))
    } finally {
      if (!controller.signal.aborted) { pending.current = null; setBusy(false) }
    }
  }
  const connect = () => run(async (signal) => {
    const code = await requestLineCode(signal)
    if (!signal.aborted) setLink(code)
    return ''
  })
  const change = (enabled: boolean) => run(async (signal) => {
    const saved = await setLineEnabled(enabled, signal)
    if (!signal.aborted) setSettings(saved)
    return saved.enabled ? 'เปิดรับแจ้งเตือนทาง LINE แล้ว' : 'ปิดรับแจ้งเตือนทาง LINE แล้ว'
  })
  const disconnect = () => run(async (signal) => {
    const saved = await unlinkLine(signal)
    if (!signal.aborted) setSettings(saved)
    return 'ยกเลิกการเชื่อมต่อ LINE แล้ว'
  })

  if (!roles.some((role) => Object.hasOwn(events, role))) return null
  const note = settings ? lineModeNote[settings.mode] : ''
  return (
    <section className={design.card} aria-labelledby={id} aria-busy={busy}>
      <h2 id={id}>แจ้งเตือนทาง LINE</h2>
      {settings && <>
        {note && <p id={id + '-mode'} className={design.notice}>{note}</p>}
        {settings.linked ? <>
          <label className={design.toggle}>
            <input type="checkbox" role="switch" checked={settings.enabled} disabled={busy} aria-describedby={note ? `${id}-mode ${id}-about` : id + '-about'}
              onChange={(event) => void change(event.target.checked)} />
            <span>รับการแจ้งเตือนทาง LINE</span>
          </label>
          <div className={design.actions}>
            <button type="button" className={styles.secondaryButton} disabled={busy} onClick={() => void disconnect()}>ยกเลิกการเชื่อมต่อ LINE</button>
          </div>
        </> : settings.mode !== 'off' && settings.account && <>
          {link ? <>
            <ol className={design.events}>
              <li>เปิด <a href={settings.account.url} target="_blank" rel="noreferrer">{settings.account.id}</a>{settings.mode === 'on' && ' แล้วกดเพิ่มเพื่อน'}</li>
              <li>ส่งรหัสนี้ในแชต แล้วกลับมาที่หน้านี้</li>
            </ol>
            <p className={design.linkCode} aria-label={`รหัสเชื่อมต่อ ${link.code.split('').join(' ')}`}>{link.code}</p>
            <p className={design.hint}>ใช้ได้ครั้งเดียว ถึง {new Date(link.expiresAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น. อย่าส่งรหัสนี้ให้ผู้อื่น</p>
          </> : <div className={design.actions}>
            <button type="button" className={styles.primaryButton} disabled={busy} onClick={() => void connect()}>เชื่อมต่อ LINE</button>
          </div>}
        </>}
        <p id={id + '-about'} className={design.hint}>แจ้งเรื่องเดียวกับอีเมล บอกประเภทงานพร้อมลิงก์เข้าระบบ ไม่มีชื่อบุคคล ผล หรือความเห็น ส่งผ่านบริการของ LINE ยกเลิกการเชื่อมต่อแล้วระบบลบรหัสผู้ใช้ LINE ของคุณ</p>
      </>}
      {!settings && !error && <p role="status" className={design.hint}>กำลังโหลดการตั้งค่า</p>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
      <SessionExpiredLink message={error} />
      {!settings && error && <button type="button" className={styles.secondaryButton} onClick={() => { setError(''); setAttempt((value) => value + 1) }}>ลองอีกครั้ง</button>}
      {message && <p role="status" className={design.notice}>{message}</p>}
    </section>
  )
}
