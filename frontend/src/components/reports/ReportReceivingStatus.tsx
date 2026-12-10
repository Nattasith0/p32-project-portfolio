import { describeReceiving, formatReportTime } from '../../api/reportReceipt'
import type { ReceivingWindow, ReportReceiving } from '../../api/reportReceipt'
import type { ReportRound } from '../../api/reportRounds'
import styles from './ReportWorkspace.module.css'
import { Row, Rows, type Tone } from '../ui/Kit'

const windowStateLabels: Record<ReceivingWindow['state'], string> = {
  unset: 'ยังไม่กำหนด', upcoming: 'ยังไม่เปิด', open: 'เปิดรับอยู่', closed: 'ปิดรับแล้ว',
}

const windowTones: Record<ReceivingWindow['state'], Tone> = { unset: 'idle', upcoming: 'wait', open: 'ok', closed: 'idle' }

export function ReportWindowSummary({ window }: { window: ReceivingWindow }) {
  return (
    <>
      <strong>รอบ {window.roundNumber}</strong> · {windowStateLabels[window.state]}
      {window.opensAt && <> · เปิด {formatReportTime(window.opensAt)} · ปิด {formatReportTime(window.closesAt)}</>}
      {window.conflictsWith.length > 0 && <> · ช่วงเวลาซ้อนหรือผิดลำดับกับรอบ {window.conflictsWith.join(', ')}</>}
    </>
  )
}

// สถานะ ณ ตอนโหลด การรับจริงตัดสินที่ server อีกครั้งเมื่อกดส่ง
export default function ReportReceivingStatus({ receiving, roundNumber }: { receiving: ReportReceiving; roundNumber: ReportRound }) {
  const state = receiving.next && describeReceiving(receiving.next, roundNumber)
  return (
    <div className={styles.receiving}>
      {state && <p className={state.accepting ? styles.accepting : styles.blocked}>{state.message}</p>}
      {receiving.windows[2].state === 'closed' && <p>ปิดรับทั่วไปหลังรอบ 3 แล้ว รับเฉพาะข้อยกเว้นรายฉบับจากที่ปรึกษา</p>}
      <details>
        <summary>ช่วงรับรายงานของรายวิชา (เวลาไทย)</summary>
        <Rows>
          {receiving.windows.map((window) => (
            <Row key={window.roundNumber} title={`รอบ ${window.roundNumber}`} tag={windowStateLabels[window.state]} tone={windowTones[window.state]}
              note={[
                window.opensAt && `เปิด ${formatReportTime(window.opensAt)}\nปิด ${formatReportTime(window.closesAt)}`,
                window.conflictsWith.length > 0 && `ช่วงเวลาซ้อนหรือผิดลำดับกับรอบ ${window.conflictsWith.join(', ')}`,
              ].filter(Boolean).join('\n') || undefined} />
          ))}
        </Rows>
        <p>รับตั้งแต่เวลาเปิดจนถึงก่อนเวลาปิด ส่ง ณ เวลาปิดพอดีจะไม่รับ</p>
      </details>
    </div>
  )
}
