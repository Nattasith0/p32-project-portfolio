import type { StudentReport } from '../../api/studentReportApi'

export const studentReportStatusLabels: Record<StudentReport['status'], string> = {
  awaiting_advisor: 'รอที่ปรึกษาตรวจ',
  changes_requested: 'ที่ปรึกษาส่งกลับให้แก้ไข',
  advisor_approved: 'ที่ปรึกษารับรองแล้ว',
}

export const reportDeadlineDate = new Intl.DateTimeFormat('th-TH', { dateStyle: 'long', timeZone: 'UTC' })

const notificationPages = { submitted: '/advisor/reports', changes_requested: '/student/reports', advisor_approved: '/course-manager/reports' }

// เปิดแจ้งเตือนแล้วไปที่รอบนั้นเลย หน้านักศึกษาเลือกโครงงานให้ด้วย สิทธิ์ยังตรวจที่ API ของหน้าปลายทาง
export function notificationHref({ kind, roundNumber, projectId }: { kind: keyof typeof notificationPages; roundNumber: number; projectId: string }) {
  const project = kind === 'changes_requested' ? `&project=${encodeURIComponent(projectId)}` : ''
  return `${notificationPages[kind]}?round=${roundNumber}${project}`
}
