'use client'

import { useEffect, useRef, useState, type InputHTMLAttributes } from 'react'
import AppIcon from './AppIcon'
import { tooLargePdf } from './fileLimit'
import styles from './Kit.module.css'

// ช่องแนบไฟล์แบบกรอบเส้นประ ตัว input จริงคลุมทั้งกรอบ จึงยังคลิก ลากวาง ใช้คีย์บอร์ด และตรวจ required ตามเดิม
export default function FileDrop({ onChange, accept = '.pdf,application/pdf', hint = 'เลือกไฟล์ PDF หรือลากมาวาง (ไม่เกิน 5 MiB)', ...props }:
  InputHTMLAttributes<HTMLInputElement> & { hint?: string; ref?: React.Ref<HTMLInputElement> }) {
  const [name, setName] = useState('')
  const [rejected, setRejected] = useState('')
  const box = useRef<HTMLSpanElement>(null)

  // form.reset() ล้างไฟล์โดยไม่ยิง change จึงต้องล้างชื่อที่แสดงตาม
  useEffect(() => {
    const form = box.current?.closest('form')
    const clear = () => { setName(''); setRejected('') }
    form?.addEventListener('reset', clear)
    return () => form?.removeEventListener('reset', clear)
  }, [])

  return (
    <>
    <span ref={box} className={styles.drop} data-chosen={name !== ''}>
      <input {...props} type="file" accept={accept} onChange={(event) => {
        const file = event.currentTarget.files?.[0]
        const tooLarge = tooLargePdf(file, accept)
        // PLAN-07: ไม่รับไฟล์เกินเพดานไว้ตั้งแต่ตอนเลือก คำขอที่รวมกันเกินเพดานของ Next จะได้ error 500 แทนข้อความที่อ่านรู้เรื่อง
        if (tooLarge) event.currentTarget.value = ''
        setName(tooLarge ? '' : file?.name ?? '')
        setRejected(tooLarge ? file?.name ?? '' : '')
        onChange?.(event)
      }} />
      <AppIcon name={name ? 'documents' : 'upload'} />
      <span aria-hidden="true">{name || hint}</span>
    </span>
    {rejected && <span role="alert" className={styles.dropError}>ไม่ได้แนบ {rejected}: ไฟล์ PDF ต้องมีขนาดไม่เกิน 5 MiB</span>}
    </>
  )
}
