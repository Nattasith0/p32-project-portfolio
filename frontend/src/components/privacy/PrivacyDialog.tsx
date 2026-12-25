'use client'

import { useEffect, useId, useRef, type ReactNode } from 'react'
import type { PrivacyNotice } from '../../api/privacyApi'
import styles from './Privacy.module.css'

export function NoticeSections({ notice }: { notice: PrivacyNotice }) {
  return notice.content.sections.map((part) => (
    <section key={part.heading}><h3>{part.heading}</h3><p>{part.body}</p></section>
  ))
}

export function ConsentCheckbox({ text, note, checked, disabled, onChange }: {
  text: string; note?: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void
}) {
  return (
    <div className={styles.check}>
      <label><input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} /><span>{text}</span></label>
      {note && <small>{note}</small>}
    </div>
  )
}

// ไม่ส่ง onClose แปลว่าปิดด้วย Esc หรือคลิกนอกกรอบไม่ได้ ต้องเลือกปุ่มในกรอบเท่านั้น
// ปุ่มปิดในกรอบใช้ <form method="dialog"> เพื่อให้เบราว์เซอร์คืนโฟกัสให้ปุ่มที่เปิด
export default function PrivacyDialog({ title, note, small, onClose, footer, children }: {
  title: string
  note?: string
  small?: boolean
  onClose?: () => void
  footer: ReactNode
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  const locked = !onClose

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (locked) element.setAttribute('closedby', 'none')
    if (!element.open) element.showModal()
  }, [locked])

  return (
    <dialog ref={dialog} className={small ? `${styles.dialog} ${styles.small}` : styles.dialog} aria-labelledby={id}
      onCancel={(event) => { if (locked) event.preventDefault() }}
      // เบราว์เซอร์บางตัวยอมปิดเมื่อกด Esc ซ้ำ จึงเปิดกลับทันที
      onClose={() => { if (onClose) onClose(); else if (dialog.current?.isConnected) dialog.current.showModal() }}>
      <header className={styles.head}><h2 id={id}>{title}</h2>{note && <p>{note}</p>}</header>
      <div className={styles.body} tabIndex={0}>{children}</div>
      <div className={styles.foot}>{footer}</div>
    </dialog>
  )
}
