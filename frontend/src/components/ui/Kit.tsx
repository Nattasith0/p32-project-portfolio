import { useId, type ReactNode } from 'react'
import styles from './Kit.module.css'

export type Tone = 'ok' | 'bad' | 'wait' | 'idle'

// หัวหน้าแบบแถบขาว: ชื่อหน้าซ้าย ข้อมูลประกอบหรือตัวเลือกขวา
export function PageHead({ title, id, children }: { title: string; id?: string; children?: ReactNode }) {
  return <header className={styles.head}><h1 id={id}>{title}</h1>{children}</header>
}

export function Card({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section className={styles.card} aria-labelledby={id}>
      <h3 id={id}>{title}</h3>
      {children}
    </section>
  )
}

export function Rows({ children }: { children: ReactNode }) {
  return <ul className={styles.rows}>{children}</ul>
}

export function Row({ title, note, tag, tone = 'idle', action, children }: {
  title: ReactNode; note?: ReactNode; tag?: string; tone?: Tone; action?: ReactNode; children?: ReactNode
}) {
  return (
    <li className={styles.row}>
      <div className={styles.text}><strong>{title}</strong>{note && <span>{note}</span>}</div>
      {tag && <span className={styles.tag} data-tone={tone}>{tag}</span>}
      {action}
      {children && <div className={styles.extra}>{children}</div>}
    </li>
  )
}

// สองคอลัมน์: รายการให้เลือกทางซ้าย รายละเอียดของรายการทางขวา
export function Split({ list, children }: { list: ReactNode; children: ReactNode }) {
  return <div className={styles.split}><div className={styles.side}>{list}</div><div className={styles.pane}>{children}</div></div>
}

export function Picks({ label, items, selected, onSelect }: {
  label: string
  items: { id: string; title: ReactNode; note?: ReactNode }[]
  selected: string
  onSelect: (id: string) => void
}) {
  const id = useId()
  return (
    <div className={styles.picks} role="group" aria-labelledby={id}>
      <h2 id={id}>{label}</h2>
      {items.map((item) => (
        <button key={item.id} type="button" data-value={item.id} aria-pressed={item.id === selected} onClick={() => onSelect(item.id)}>
          <strong>{item.title}</strong>
          {item.note && <span>{item.note}</span>}
        </button>
      ))}
    </div>
  )
}
