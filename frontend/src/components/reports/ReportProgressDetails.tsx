import type { ReportProgress } from '../../api/reportProgress'
import styles from './ReportWorkspace.module.css'

export default function ReportProgressDetails({ progress }: { progress?: ReportProgress }) {
  if (!progress) return null

  return (
    <>
      <h3>สรุปผลการดำเนินงาน</h3>
      <p className={styles.feedback}>{progress.progressSummary}</p>
      <h3>งานที่จะทำต่อ</h3>
      <p className={styles.feedback}>{progress.nextSteps}</p>
    </>
  )
}
