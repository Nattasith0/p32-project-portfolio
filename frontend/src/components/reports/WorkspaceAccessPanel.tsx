'use client'

import Link from 'next/link'
import { useContext } from 'react'
import AdminHomeSummary from '../admin/AdminHomeSummary'
import CourseAnnouncementsWorkspace from '../courses/CourseAnnouncementsWorkspace'
import { WorkspaceAccessContext } from '../layout/workspaceAccessContext'
import { WorkspaceRoleContext } from '../layout/workspaceRoleContext'
import WorkQueue from '../overview/WorkQueue'
import { focusLinks, focusMenuItems } from '../layout/focusNavigation'
import { roleLabels } from '../layout/workspaceNavigation'
import { Card, Row, Rows } from '../ui/Kit'
import ApiStatus from '../system/ApiStatus'
import StudentNextTask from './StudentNextTask'
import styles from './WorkspaceAccessPanel.module.css'

export default function WorkspaceAccessPanel() {
  const access = useContext(WorkspaceAccessContext)
  const workspace = useContext(WorkspaceRoleContext)
  const role = workspace?.role ?? access?.roles[0] ?? null
  const links = access && role ? focusLinks(access, role) : []
  const visibleItems = access && role ? focusMenuItems(access, role) : []

  const queue = visibleItems.includes('advisor-review') ? 'advisor' : visibleItems.includes('manager-overview') ? 'course-manager' : null
  const student = visibleItems.includes('student-report')
  const admin = role === 'system_admin' && access?.roles.includes(role) === true

  return (
    <div className={styles.workspace}>
      {/* งานปัจจุบันเป็นหัวเรื่องที่เห็นอยู่แล้ว จึงซ่อนชื่อบทบาทไว้ให้โปรแกรมอ่านจอและการย้ายโฟกัส */}
      <h1 id="workspace-welcome-title" className={student || queue ? 'visually-hidden' : styles.title}>{role ? roleLabels[role] : 'ยินดีต้อนรับสู่ P32'}</h1>
      {student && <StudentNextTask key={`next-${role}`} />}
      {queue && <WorkQueue key={`queue-${role}`} area={queue} />}
      {/* นักศึกษา ที่ปรึกษา และผู้ดูแลเปิดหน้าจากงานและเมนูด้านบน บทบาทอื่นยังไม่มีคิวจึงแสดงรายการงานแทน */}
      {access && !student && !queue && (
        <div className={styles.home}>
          {admin && <div className={styles.homeMain}><AdminHomeSummary /></div>}
          {links.length === 0 ? <p className="workspace-notice">ยังไม่มีงานที่เปิดให้บัญชีนี้ใช้งาน ติดต่อผู้ดูแลหากสิทธิ์ไม่ตรงกับหน้าที่ของคุณ</p> : (
            <Card title="งานในพื้นที่นี้">
              <Rows>{links.map((link) => (
                <Row key={link.href} title={link.title} note={link.description}
                  action={<Link data-button href={link.href} aria-label={`เปิด ${link.title}`}>เปิด</Link>} />
              ))}</Rows>
            </Card>
          )}
        </div>
      )}
      {visibleItems.includes('course-announcements') && <CourseAnnouncementsWorkspace key={`courses-${role}`} view="overview" />}
      <div className={styles.connection}><ApiStatus /></div>
    </div>
  )
}
