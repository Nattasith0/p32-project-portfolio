import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'
import projectWork from '../../assets/project-work.webp'
import AppIcon from './AppIcon'
import styles from './TaskHero.module.css'

// กล่องงานปัจจุบันบนหน้าหลัก: บอกสิ่งที่ต้องทำหนึ่งอย่าง พร้อมปุ่มหลักปุ่มเดียว
export default function TaskHero({ label, context, title, quote, note, chip, href, action, actionLabel, children }: {
  label: string; context: ReactNode; title: string; note?: ReactNode; chip?: ReactNode
  quote?: { from: string; text: string } | null | ''; href: string; action: string; actionLabel?: string; children?: ReactNode
}) {
  return (
    <section className={styles.hero} aria-label={label}>
      <div className={styles.body}>
        <p className={styles.context}><AppIcon name="folder" />{context}</p>
        <h2>{title}</h2>
        {quote && <figure className={styles.quote}><figcaption>{quote.from}</figcaption><blockquote>{quote.text}</blockquote></figure>}
        {note && <p className={styles.note}>{note}</p>}
        <div className={styles.actions}>
          <Link href={href} aria-label={actionLabel}>{action}<AppIcon name="arrowRight" /></Link>
          {chip && <p className={styles.chip}><AppIcon name="calendar" /><span>{chip}</span></p>}
        </div>
        {children}
      </div>
      <Image className={styles.art} src={projectWork} alt="" sizes="400px" priority />
    </section>
  )
}
