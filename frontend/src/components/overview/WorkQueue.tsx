'use client'

import Link from 'next/link'
import { waitingTasks } from '../../api/workOverviewApi'
import type { OverviewArea, OverviewStage } from '../../api/workOverviewApi'
import { Card, Row, Rows } from '../ui/Kit'
import TaskHero from '../ui/TaskHero'
import OverviewStatus from './OverviewStatus'
import { useWorkOverview } from './useWorkOverview'
import styles from './WorkOverview.module.css'

const day = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', timeZone: 'Asia/Bangkok' })

// ชื่องานตามสิ่งที่ผู้ใช้ต้องทำ ขั้นที่ไม่ระบุใช้ชื่อขั้นจาก API
const verbs: Record<OverviewArea, Partial<Record<OverviewStage, string>>> = {
  advisor: {
    report1: 'ตรวจรายงานรอบ 1', report2: 'ตรวจรายงานรอบ 2', report3: 'ตรวจรายงานรอบ 3', continuation: 'ประเมินคำขอทำต่อ',
    examRequest: 'รับรองคำขอสอบ', correction: 'ตรวจฉบับแก้หลังสอบ', thesis: 'ตรวจและรับรองเล่ม',
  },
  'course-manager': {
    report1: 'ตรวจรายงานรอบ 1', report2: 'ตรวจรายงานรอบ 2', report3: 'ตรวจรายงานรอบ 3', continuation: 'พิจารณาคำขอทำต่อ',
    examRequest: 'พิจารณาคำขอสอบ', thesis: 'อนุมัติเข้าเล่ม',
  },
}

// คิวงานที่รอบทบาทนี้จากทุกขั้นตอน ลิงก์ไปหน้าเดิมของงานนั้น
export default function WorkQueue({ area }: { area: OverviewArea }) {
  const { projects, error, reload } = useWorkOverview(area)
  if (projects === null) return <Card title="งานที่รอคุณ"><OverviewStatus error={error} reload={reload} /></Card>

  const tasks = waitingTasks(area, projects)
  const [first, ...others] = tasks
  const waitingGroups = new Set(tasks.map((task) => task.projectId)).size
  const name = (task: typeof first) => verbs[area][task.stage] ?? task.title
  const course = (task: typeof first) => `${task.courseCode} เทอม ${task.termCode}/${task.academicYear}`
  const since = (task: typeof first) => task.since ? `รอตั้งแต่ ${day.format(new Date(task.since))}` : null
  const all = { advisor: ['/advisor/overview', 'ดูทุกกลุ่มที่ดูแล'], 'course-manager': ['/course-manager/overview', 'ดูทุกกลุ่ม'] }[area]
  const reviewed = projects.filter((project) => project.stages.report1?.state === 'done').length

  return (
    <>
      {first ? (
        <TaskHero label="งานที่รอคุณ" context={<><strong>รอคุณ {tasks.length} รายการ</strong><span>{course(first)}</span></>}
          title={name(first)} note={first.groupLabel} chip={since(first)} href={first.href} action="เปิดงานนี้"
          actionLabel={`เปิด ${first.groupLabel} ${first.title}`} />
      ) : (
        <TaskHero label="งานที่รอคุณ" context={<strong>{projects.length ? `${projects.length} กลุ่มที่ดูแล` : 'ยังไม่มีกลุ่มที่ดูแล'}</strong>}
          title="ยังไม่มีงานที่รอคุณ" href={all[0]} action={all[1]} />
      )}
      <div className={styles.layout}>
        <Card title="งานอื่นที่รอคุณ" action={<Link data-button href={all[0]}>{all[1]}</Link>}>
          {others.length === 0 ? <p className={styles.notice}>ไม่มีงานอื่นที่รออยู่</p> : (
            <Rows>{others.map((task) => (
              <Row key={`${task.projectId}-${task.stage}`} title={task.groupLabel}
                note={[name(task), course(task), since(task)].filter(Boolean).join(' · ')}
                action={<Link data-button className={styles.open} href={task.href} aria-label={`เปิด ${task.groupLabel} ${task.title}`}>เปิด</Link>} />
            ))}</Rows>
          )}
        </Card>
        <Card title={area === 'advisor' ? 'สรุปกลุ่มที่ดูแล' : 'สรุปทั้งรายวิชา'}>
          <Rows>
            <Row title="กลุ่มที่รอคุณ" note={`${waitingGroups} จาก ${projects.length} กลุ่ม`} />
            <Row title={area === 'advisor' ? 'รายงานรอบ 1 ผ่านแล้ว' : 'ตรวจรายงานรอบ 1 แล้ว'} note={`${reviewed} จาก ${projects.length} กลุ่ม`} />
          </Rows>
        </Card>
      </div>
    </>
  )
}
