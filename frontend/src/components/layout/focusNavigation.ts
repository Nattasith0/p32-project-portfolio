import type { ReportMenuItem, WorkspaceAccess, WorkspaceRole } from '../../api/reportMenuApi'
import { getWorkspaceLinks } from './workspaceNavigation'

const roleItems: Record<WorkspaceRole, readonly ReportMenuItem[]> = {
  student: ['student-report', 'student-continuation', 'student-exam-request', 'document-history', 'course-announcements', 'student-portfolio', 'special-cases'],
  advisor: ['advisor-review', 'advisor-overview', 'advisor-continuation', 'advisor-exam-requests', 'advisor-thesis-review', 'advisor-exam-corrections', 'assigned-exams', 'document-history', 'course-announcements', 'special-cases'],
  course_manager: ['course-manager-review', 'manager-overview', 'manager-continuation', 'manager-exam-requests', 'manager-thesis-binding', 'document-history', 'course-announcements', 'special-cases', 'manager-imports', 'manager-exports'],
  examiner: ['assigned-exams', 'document-history', 'course-announcements', 'special-cases'],
  portfolio_viewer: ['portfolio-viewer'],
  system_admin: ['admin-reference-imports', 'mock-import-preview'],
}

export function examWorkspaceRole(pathname: string): WorkspaceRole | null {
  if (pathname === '/student/exam-requests') return 'student'
  if (pathname === '/advisor/exam-requests') return 'advisor'
  if (pathname === '/course-manager/exam-requests') return 'course_manager'
  return null
}

export function focusMenuItems(access: WorkspaceAccess, role: WorkspaceRole): ReportMenuItem[] {
  return access.roles.includes(role) ? access.items.filter((item) => roleItems[role].includes(item)) : []
}

export function focusLinks(access: WorkspaceAccess, role: WorkspaceRole) {
  // Navigation is an intersection with server access, never a new grant of permission.
  if (!access.roles.includes(role)) return []
  const links = getWorkspaceLinks({ roles: [role], items: focusMenuItems(access, role) })
  if (role === 'course_manager' && access.items.includes('course-announcements')) {
    links.push({ href: '/courses/manage', title: 'จัดการรายวิชา', description: 'ประกาศ ปฏิทิน เอกสาร และช่วงรับรายงาน', icon: 'calendar', guide: ['เลือกรายวิชาและภาคเรียนที่ดูแล', 'จัดการประกาศ ปฏิทิน เอกสาร และช่วงรับรายงาน'] })
  }
  return links
}

export function workspaceDestination(access: WorkspaceAccess, role: WorkspaceRole, currentPath?: string): string {
  const preferred: Partial<Record<WorkspaceRole, string>> = {
    student: '/student/exam-requests', advisor: '/advisor/exam-requests', course_manager: '/course-manager/exam-requests',
    examiner: '/examiner/exam-schedules', system_admin: '/admin/roles', portfolio_viewer: '/portfolio/shared',
  }
  const links = focusLinks(access, role)
  if (currentPath && (currentPath === '/' || links.some((link) => link.href === currentPath))) return currentPath
  return links.find((link) => link.href === preferred[role])?.href ?? links[0]?.href ?? '/'
}

// Explicit role routes keep their own context; shared routes retain the chosen workspace.
export function workspaceRoleForPath(pathname: string, access: WorkspaceAccess, preferred: WorkspaceRole | null = null): WorkspaceRole | null {
  const prefixes: readonly [string, WorkspaceRole][] = [
    ['/student/', 'student'], ['/advisor/', 'advisor'], ['/course-manager/', 'course_manager'],
    ['/admin/', 'system_admin'], ['/courses/manage', 'course_manager'], ['/portfolio/', 'portfolio_viewer'],
  ]
  const required = prefixes.find(([prefix]) => pathname.startsWith(prefix))?.[1]
  if (required) return access.roles.includes(required) ? required : null
  if (pathname.startsWith('/examiner/')) {
    // หน้านี้อยู่ทั้งเมนูที่ปรึกษาและกรรมการ จึงคงพื้นที่ที่ปรึกษาเมื่อผู้ใช้เลือกไว้
    const advisor = access.roles.includes('advisor') && access.items.includes('assigned-exams')
    if (advisor && (preferred === 'advisor' || !access.roles.includes('examiner'))) return 'advisor'
    if (access.roles.includes('examiner')) return 'examiner'
  }
  return null
}

export function workspacePageTitle(pathname: string): string {
  if (pathname === '/') return 'ภาพรวมพื้นที่ทำงาน'
  if (pathname === '/courses/manage') return 'จัดการรายวิชา'
  const titles: Record<string, string> = {
    '/courses': 'เอกสารรายวิชา', '/documents': 'เอกสารย้อนหลังของโครงงาน',
    '/special-cases': 'กรณีพิเศษ', '/profile': 'โปรไฟล์ของฉัน', '/admin/roles': 'บัญชีและบทบาท', '/admin/logs': 'บันทึกตรวจสอบระบบ', '/admin/imports': 'ตรวจแพ็กจำลอง',
  }
  return titles[pathname] ?? 'ระบบบริหารโครงงานและ Portfolio'
}

// แถบบนแบบศูนย์โครงงาน: จัดกลุ่มลิงก์ที่ผู้ใช้มีสิทธิ์อยู่แล้ว ไม่เพิ่มเส้นทางหรือสิทธิ์ใหม่
const shortTitles: Record<string, string> = {
  '/advisor/overview': 'ทุกกลุ่ม', '/course-manager/overview': 'ทุกกลุ่ม',
  '/student/reports': 'รายงาน', '/advisor/reports': 'รายงาน', '/course-manager/reports': 'รายงาน',
  '/student/continuation': 'คำขอทำต่อ', '/advisor/continuation': 'ประเมินทำต่อ', '/course-manager/continuation': 'คำขอทำต่อ',
  '/student/exam-requests': 'คำขอสอบ', '/advisor/exam-requests': 'คำขอสอบ', '/course-manager/exam-requests': 'คำขอสอบ',
  '/advisor/theses': 'เล่ม', '/course-manager/theses': 'เล่ม', '/advisor/exam-corrections': 'แก้หลังสอบ',
  '/course-manager/imports': 'นำเข้าโครงงาน', '/course-manager/exports': 'ส่งผลให้ P1P2',
  '/examiner/exam-schedules': 'กำหนดสอบ', '/special-cases': 'กรณีพิเศษ',
  '/courses': 'ข่าวและเอกสาร', '/courses/manage': 'จัดการรายวิชา',
}

function groupLabel(href: string, title: string): string {
  if (href.startsWith('/admin/')) return title
  if (href === '/documents') return 'เอกสาร'
  if (href.startsWith('/courses')) return 'รายวิชา'
  if (href === '/student/portfolio' || href === '/portfolio/shared') return 'Portfolio'
  return 'โครงงาน'
}

export type NavigationGroup = { label: string; href: string; active: boolean; links: { href: string; title: string; short: string }[] }

export function navigationGroups(links: readonly { href: string; title: string }[], pathname: string): NavigationGroup[] {
  const order = ['โครงงาน', 'เอกสาร', 'รายวิชา', 'Portfolio']
  const groups: NavigationGroup[] = [{ label: 'งานของฉัน', href: '/', active: pathname === '/', links: [{ href: '/', title: 'งานของฉัน', short: 'งานของฉัน' }] }]
  for (const { href, title } of links) {
    const label = groupLabel(href, title)
    let group = groups.find((item) => item.label === label)
    if (!group) { group = { label, href, active: false, links: [] }; groups.push(group) }
    group.links.push({ href, title, short: shortTitles[href] ?? title })
    if (pathname === href || pathname.startsWith(href + '/')) group.active = true
  }
  const rank = (label: string) => label === 'งานของฉัน' ? -1 : order.indexOf(label)
  return groups.sort((a, b) => rank(a.label) - rank(b.label))
}
