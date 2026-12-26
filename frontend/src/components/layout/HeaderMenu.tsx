'use client'

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import AppIcon from '../ui/AppIcon'
import styles from './FocusWorkspaceShell.module.css'

// ปุ่มเปิดแผงลิงก์บนแถบเมนู: ปิดด้วย Escape คลิกนอกแผง เลื่อนโฟกัสออก หรือเมื่อเลือกลิงก์
export default function HeaderMenu({ label, name, trigger, className = '', current, align = 'start', children }: {
  label: ReactNode; name: string; trigger: string; className?: string; current?: boolean; align?: 'start' | 'end'
  children: (close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const id = useId()

  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  return (
    <div ref={box} className={`${styles.menu} ${className}`}
      onBlur={(event) => { if (event.relatedTarget && !box.current?.contains(event.relatedTarget)) setOpen(false) }}
      onKeyDown={(event) => { if (event.key === 'Escape' && open) { event.stopPropagation(); setOpen(false); button.current?.focus() } }}>
      <button ref={button} type="button" className={trigger} aria-expanded={open} aria-controls={id} aria-label={name}
        aria-current={current ? 'true' : undefined} onClick={() => setOpen((value) => !value)}>
        {label}<AppIcon name="chevronDown" className={styles.chevron} />
      </button>
      <div id={id} hidden={!open} className={styles.panel} data-align={align}
        onClick={(event) => { if ((event.target as HTMLElement).closest('a')) setOpen(false) }}>{children(() => setOpen(false))}</div>
    </div>
  )
}
