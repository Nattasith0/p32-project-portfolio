import AppIcon from './AppIcon'
import styles from './Steps.module.css'

export type StepState = 'done' | 'now' | 'todo' | 'unknown'
const stateText: Record<StepState, string> = { done: 'เสร็จแล้ว', now: 'ขั้นปัจจุบัน', todo: 'ยังไม่ถึง', unknown: 'ไม่ทราบสถานะ' }

// แถบขั้นตอนตามลำดับ จอกว้างเรียงแนวนอน จอแคบเป็นรายการแนวตั้ง
export default function Steps({ steps, label }: { steps: readonly { label: string; state: StepState }[]; label?: string }) {
  return (
    <ol className={styles.steps} aria-label={label}>
      {steps.map((step, index) => (
        <li key={step.label} data-state={step.state} aria-current={step.state === 'now' ? 'step' : undefined}>
          <span className={styles.dot} aria-hidden="true">{step.state === 'done' ? <AppIcon name="check" /> : index + 1}</span>
          <span>{step.label}<span className="visually-hidden"> {stateText[step.state]}</span></span>
        </li>
      ))}
    </ol>
  )
}
