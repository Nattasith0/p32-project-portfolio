'use client'

import { useEffect, useState } from 'react'
import AppIcon, { type IconName } from '../ui/AppIcon'
import type { DemoAccount } from '../../server/demoAccounts'
import styles from './DemoAccounts.module.css'

const roles: Record<DemoAccount['role'], { label: string; icon: IconName }> = {
  student: { label: 'นักศึกษา', icon: 'graduation' },
  advisor: { label: 'ที่ปรึกษา', icon: 'user' },
  course_manager: { label: 'ผู้ดูแลรายวิชา', icon: 'reports' },
}

async function copyText(value: string) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value)
      return true
    }
  } catch { /* HTTP LAN may not support the Clipboard API. */ }
  const previous = document.activeElement
  const field = document.createElement('textarea')
  field.value = value
  field.readOnly = true
  field.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0'
  document.body.appendChild(field)
  let copied = false
  try {
    field.focus()
    field.select()
    copied = document.execCommand('copy')
  } catch { /* Keep the visible text selectable for manual copying. */ }
  finally {
    field.remove()
    if (previous instanceof HTMLElement) previous.focus({ preventScroll: true })
  }
  return copied
}

export default function DemoAccounts() {
  const [accounts, setAccounts] = useState<DemoAccount[]>([])
  const [message, setMessage] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    fetch('/demo-accounts', { signal: controller.signal, cache: 'no-store', credentials: 'same-origin' })
      .then(async response => response.ok ? response.json() : null)
      .then(data => {
        if (!controller.signal.aborted && Array.isArray(data?.accounts) && data.accounts.length === 3 &&
          data.accounts.every((item: DemoAccount) => Object.hasOwn(roles, item.role) &&
            typeof item.username === 'string' && typeof item.password === 'string')) setAccounts(data.accounts)
      }).catch(() => { /* Demo availability must not prevent normal login. */ })
    return () => controller.abort()
  }, [])
  if (!accounts.length) return null

  async function copy(value: string, field: string, role: string) {
    const copied = await copyText(value)
    setMessage(copied ? 'คัดลอก' + field + ' ' + role + ' แล้ว' : 'คัดลอกไม่ได้ กรุณาเลือกข้อความแล้วคัดลอกเอง')
  }

  return (
    <aside className={styles.container} aria-label="ข้อมูลบัญชีทดลอง">
      <details className={styles.panel} open>
        <summary className={styles.heading}>
          <AppIcon name="portfolio" /><span>บัญชีทดลอง</span><AppIcon name="chevronDown" className={styles.chevron} />
        </summary>
        <div className={styles.accounts}>
          {accounts.map(account => {
            const role = roles[account.role]
            return <div className={styles.account} key={account.username}>
              <div className={styles.role}><AppIcon name={role.icon} /><span>{role.label}</span></div>
              <div className={styles.credentials}>
                {([['ชื่อบัญชี', account.username], ['รหัสผ่าน', account.password]] as const).map(([label, value]) =>
                  <div className={styles.field} key={label}>
                    <span className={styles.label}>{label}:</span><code dir="ltr">{value}</code>
                    <button type="button" className={styles.copy} aria-label={'คัดลอก' + label + ' ' + role.label}
                      title={'คัดลอก' + label} onClick={() => void copy(value, label, role.label)}>
                      <AppIcon name="copy" />
                    </button>
                  </div>)}
              </div>
            </div>
          })}
        </div>
        <p className={styles.hint}>คัดลอกแล้ววางในช่องเข้าสู่ระบบ · บัญชีสาธิต</p>
      </details>
      <p className={styles.status} role="status" aria-live="polite">{message}</p>
    </aside>
  )
}
