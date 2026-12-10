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
import { Card, PageHead, Row, Rows } from '../ui/Kit'
import ApiStatus from '../system/ApiStatus'
import ReportDashboard from './ReportDashboard'
import StudentNextTask from './StudentNextTask'
import styles from './WorkspaceAccessPanel.module.css'

export default function WorkspaceAccessPanel() {
  const access = useContext(WorkspaceAccessContext)
  const workspace = useContext(WorkspaceRoleContext)
  const role = workspace?.role ?? access?.roles[0] ?? null
  const links = access && role ? focusLinks(access, role) : []
  const visibleItems = access && role ? focusMenuItems(access, role) : []

  return (
    <div className={styles.workspace}>
      <PageHead id="workspace-welcome-title" title={role ? roleLabels[role] : 'ยินดีต้อนรับสู่ P32'}><ApiStatus /></PageHead>
      <div className={styles.home}>
        <div className={styles.homeMain}>
          {visibleItems.includes('student-report') && <StudentNextTask key={`next-${role}`} />}
          {visibleItems.includes('advisor-review') && <WorkQueue key={`queue-${role}`} area="advisor" />}
          {visibleItems.includes('manager-overview') && <WorkQueue key={`queue-${role}`} area="course-manager" />}
          {role === 'system_admin' && access?.roles.includes(role) && <AdminHomeSummary />}
          {/* นักศึกษาใช้การ์ดสถานะงานใน StudentNextTask แทนสรุปรายงานรายรอบ */}
          {access && <ReportDashboard key={`reports-${role}`} items={visibleItems.filter((item) => item !== 'student-report')} />}
        </div>
        {access && (
          <div className={styles.homeAside}>
            {links.length === 0 ? <p className="workspace-notice">ยังไม่มีงานที่เปิดให้บัญชีนี้ใช้งาน ติดต่อผู้ดูแลหากสิทธิ์ไม่ตรงกับหน้าที่ของคุณ</p> : (
              <Card title="งานในพื้นที่นี้">
                <Rows>{links.map((link) => (
                  <Row key={link.href} title={<Link href={link.href}>{link.title}</Link>} note={link.description} />
                ))}</Rows>
              </Card>
            )}
          </div>
        )}
      </div>
      {visibleItems.includes('course-announcements') && <CourseAnnouncementsWorkspace key={`courses-${role}`} view="overview" />}
    </div>
  )
}
