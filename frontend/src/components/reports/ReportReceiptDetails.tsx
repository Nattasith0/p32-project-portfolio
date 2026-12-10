import { describeLateness, describeReceipt, formatReportTime } from '../../api/reportReceipt'
import type { ReportReceipt } from '../../api/reportReceipt'
import styles from './ReportWorkspace.module.css'

// หลักฐานช่วงรับตามที่เก็บกับฉบับนั้น ใช้ร่วมกันในหน้านักศึกษา คิวตรวจ และเอกสารย้อนหลัง
export default function ReportReceiptDetails({ receipt, sourceRound }: {
  receipt: ReportReceipt | null | undefined
  sourceRound: number | null
}) {
  const exception = receipt?.exception
  const lateness = describeLateness(receipt, sourceRound)
  return (
    <div className={styles.receipt}>
      <p>{describeReceipt(receipt, sourceRound)}</p>
      {lateness && <p>{lateness}</p>}
      {exception && (
        <p>ผู้พิจารณา: {exception.decidedByName} · {formatReportTime(exception.decidedAt)}
          <br />เหตุผล: {exception.reason}
          <br />ขอบเขต: {exception.scope}
          <br />หมดอายุ: {exception.expiresAt === null ? 'ไม่มีข้อมูลวันหมดอายุ' : formatReportTime(exception.expiresAt)}
        </p>
      )}
    </div>
  )
}
