'use client'

import Link from 'next/link'
import { waitingTasks } from '../../api/workOverviewApi'
import type { OverviewArea } from '../../api/workOverviewApi'
import { Card, Row, Rows } from '../ui/Kit'
import OverviewStatus from './OverviewStatus'
import { useWorkOverview } from './useWorkOverview'
import styles from './WorkOverview.module.css'

const day = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', timeZone: 'Asia/Bangkok' })

// คิวงานที่รอบทบาทนี้จากทุกขั้นตอน ลิงก์ไปหน้าเดิมของงานนั้น
export default function WorkQueue({ area }: { area: OverviewArea }) {
  const { projects, error, reload } = useWorkOverview(area)
  if (projects === null) return <Card title="รอคุณ"><OverviewStatus error={error} reload={reload} /></Card>

  const tasks = waitingTasks(area, projects)
  const waitingGroups = new Set(tasks.map((task) => task.projectId)).size
  return (
    <>
      <Card title={tasks.length ? `รอคุณ ${tasks.length} รายการ` : 'รอคุณ'}>
        {tasks.length === 0 ? <p className={styles.notice}>ยังไม่มีงานที่รอคุณ</p> : (
          <Rows>{tasks.map((task) => (
            <Row key={`${task.projectId}-${task.stage}`} title={`${task.groupLabel} ${task.title}`}
              note={`${task.courseCode} ${task.termCode}/${task.academicYear}${task.since ? ` · รอตั้งแต่ ${day.format(new Date(task.since))}` : ''}`}
              action={<Link data-button className={styles.open} href={task.href} aria-label={`เปิด ${task.groupLabel} ${task.title}`}>เปิด</Link>} />
          ))}</Rows>
        )}
        {area === 'advisor' && <Link className={styles.more} href="/advisor/overview">ดูทุกกลุ่มที่ดูแล</Link>}
      </Card>
      {area === 'course-manager' && (
        <Card title="สรุปทั้งรายวิชา">
          <Rows>
            <Row title="กลุ่มที่รอคุณ" note={`${waitingGroups} จาก ${projects.length} กลุ่ม`} />
            <Row title="ตรวจรายงานรอบ 1 แล้ว" note={`${projects.filter((project) => project.stages.report1?.state === 'done').length} กลุ่ม`} />
          </Rows>
          <Link className={styles.more} href="/course-manager/overview">ดูทุกกลุ่ม</Link>
        </Card>
      )}
    </>
  )
}
