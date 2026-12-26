import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { focusLinks, focusMenuItems, workspaceDestination, workspaceRoleForPath, navigationGroups } from '../src/components/layout/focusNavigation.ts'

const access = { roles: ['student', 'advisor', 'course_manager', 'examiner', 'system_admin'], items: ['student-report', 'advisor-review', 'course-manager-review', 'document-history', 'course-announcements', 'assigned-exams', 'mock-import-preview'] }

test('an admin workspace does not inherit report summaries or project-document links from other roles', () => {
  assert.deepEqual(focusMenuItems(access, 'system_admin'), ['mock-import-preview'])
  assert.deepEqual(focusLinks(access, 'system_admin').map(x => x.href), ['/admin/roles', '/admin/logs', '/admin/imports'])
  assert.deepEqual(focusMenuItems(access, 'portfolio_viewer'), [])
  const viewer = { roles: ['portfolio_viewer'], items: ['portfolio-viewer', 'account-profile'] }
  assert.deepEqual(focusLinks(viewer, 'portfolio_viewer').map(x => x.href), ['/portfolio/shared'], 'the profile entry is a header link, never a workspace link')
  assert.equal(workspaceRoleForPath('/portfolio/shared/11111111-1111-4111-8111-111111111111', viewer), 'portfolio_viewer')
  assert.equal(workspaceRoleForPath('/portfolio/shared', { roles: ['student'], items: [] }), null)
  assert.equal(workspaceDestination(viewer, 'portfolio_viewer', '/profile'), '/portfolio/shared')
})

test('role routes resolve only assigned roles and preserve advisor access to assigned exams', () => {
  for (const [path, role] of [['/student/reports', 'student'], ['/student/portfolio', 'student'], ['/advisor/theses', 'advisor'], ['/course-manager/continuation', 'course_manager'], ['/courses/manage', 'course_manager'], ['/admin/roles', 'system_admin'], ['/examiner/exam-schedules', 'examiner']]) assert.equal(workspaceRoleForPath(path, access), role)
  assert.equal(workspaceRoleForPath('/admin/roles', { roles: ['student'], items: [] }), null)
  assert.equal(workspaceRoleForPath('/examiner/exam-schedules', { roles: ['advisor'], items: ['assigned-exams'] }), 'advisor')
  assert.equal(workspaceRoleForPath('/documents', access), null)
})

test('switching roles preserves supported shared routes and excludes manager settings without server access', () => {
  assert.equal(workspaceDestination(access, 'advisor', '/documents'), '/documents')
  assert.equal(workspaceDestination(access, 'system_admin', '/documents'), '/admin/roles')
  assert.equal(workspaceDestination(access, 'system_admin', '/'), '/')
  assert.ok(focusLinks(access, 'course_manager').some(x => x.href === '/courses/manage'))
  assert.ok(!focusLinks({ roles: ['course_manager'], items: [] }, 'course_manager').some(x => x.href === '/courses/manage'))
})

test('assigned exams keep the advisor workspace only when the advisor chose it and may open that menu', () => {
  const path = '/examiner/exam-schedules'
  const both = { roles: ['advisor', 'examiner', 'student'], items: ['assigned-exams'] }
  assert.equal(workspaceRoleForPath(path, both, 'advisor'), 'advisor')
  assert.equal(workspaceRoleForPath(path, both, 'examiner'), 'examiner')
  assert.equal(workspaceRoleForPath(path, both, 'student'), 'examiner')
  assert.equal(workspaceRoleForPath(path, both), 'examiner')
  assert.equal(workspaceRoleForPath(path, { roles: ['examiner'], items: ['assigned-exams'] }, 'advisor'), 'examiner')
  assert.equal(workspaceRoleForPath(path, { roles: ['advisor', 'examiner'], items: [] }, 'advisor'), 'examiner')
  assert.equal(workspaceRoleForPath('/admin/roles', { roles: ['advisor', 'system_admin'], items: [] }, 'advisor'), 'system_admin')
})

test('PLAN-14 advisor continuation menu appears only in the advisor workspace', () => {
  const access = { roles: ['advisor', 'student'], items: ['advisor-continuation', 'student-continuation'] }
  assert.ok(focusLinks(access, 'advisor').some((link) => link.href === '/advisor/continuation'))
  assert.ok(!focusLinks(access, 'student').some((link) => link.href === '/advisor/continuation'))
  assert.equal(workspaceRoleForPath('/advisor/continuation', access), 'advisor')
  assert.equal(workspaceRoleForPath('/advisor/continuation', { roles: ['student'], items: [] }), null)
})

test('hub navigation groups only the links the role already has', () => {
  const student = { roles: ['student'], items: ['student-report', 'student-exam-request', 'special-cases', 'document-history', 'course-announcements', 'student-portfolio'] }
  const links = focusLinks(student, 'student')
  const groups = navigationGroups(links, '/student/exam-requests')
  assert.deepEqual(groups.map((group) => group.label), ['งานของฉัน', 'โครงงาน', 'เอกสาร', 'รายวิชา', 'Portfolio'])
  assert.deepEqual(groups.flatMap((group) => group.links.map((link) => link.href)).sort(), ['/', ...links.map((link) => link.href)].sort())
  const project = groups.find((group) => group.active)
  assert.equal(project.label, 'โครงงาน')
  assert.deepEqual(project.links.map((link) => link.short), ['รายงาน', 'คำขอสอบ', 'กรณีพิเศษ'])
  assert.equal(project.href, project.links[0].href)
})

test('hub navigation keeps admin pages as top tabs and marks shared portfolio detail pages', () => {
  const admin = navigationGroups(focusLinks({ roles: ['system_admin'], items: ['mock-import-preview'] }, 'system_admin'), '/admin/imports')
  assert.deepEqual(admin.map((group) => group.label), ['งานของฉัน', 'บัญชีและบทบาท', 'บันทึกตรวจสอบระบบ', 'ตรวจแพ็กจำลอง'])
  assert.deepEqual(admin.filter((group) => group.active).map((group) => group.label), ['ตรวจแพ็กจำลอง'])
  const viewer = navigationGroups(focusLinks({ roles: ['portfolio_viewer'], items: ['portfolio-viewer'] }, 'portfolio_viewer'), '/portfolio/shared/11111111-1111-4111-8111-111111111111')
  assert.equal(viewer.find((group) => group.active).label, 'Portfolio')
  assert.deepEqual(navigationGroups([], '/profile').map((group) => [group.label, group.active]), [['งานของฉัน', false]])
})

test('every workspace link opens a page that exists in the source tree', () => {
  const source = ['workspaceNavigation.ts', 'focusNavigation.ts']
    .map((name) => readFileSync(new URL('../src/components/layout/' + name, import.meta.url), 'utf8')).join('')
  const paths = [...new Set([...source.matchAll(/href: '(\/[^']*)'/g)].map((match) => match[1]))]
  assert.ok(paths.includes('/admin/logs') && paths.length > 20)
  // CI มีเฉพาะไฟล์ใน Git จึงจับหน้าที่ถูก .gitignore ข้ามไปได้
  for (const path of paths) assert.ok(existsSync(new URL(`../src/app${path === '/' ? '' : path}/page.tsx`, import.meta.url)), path)
})
