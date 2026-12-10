import SessionExpiredLink from '../auth/SessionExpiredLink'
import styles from './WorkOverview.module.css'

export default function OverviewStatus({ error, reload }: { error: string; reload: () => void }) {
  if (!error) return <p role="status" className={styles.notice}>กำลังโหลดสถานะงาน…</p>
  return (
    <div role="alert" className={styles.notice}>
      <p>{error}</p>
      <SessionExpiredLink message={error} />
      <button type="button" onClick={reload}>ลองอีกครั้ง</button>
    </div>
  )
}
