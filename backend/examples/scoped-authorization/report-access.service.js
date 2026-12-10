const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const REPORT_ACCESS_RULES = new Map([
  ['submit_report', { role: 'student', relationship: 'isProjectMember' }],
  ['review_as_advisor', { role: 'advisor', relationship: 'isProjectAdvisor' }],
  ['review_as_course_manager', { role: 'course_manager', relationship: 'managesProjectCourse' }],
])

export function createReportAccessService({ authorizationService, projectAccessRepository } = {}) {
  if (typeof authorizationService?.hasAnyRole !== 'function' ||
      typeof projectAccessRepository?.findAccessForProject !== 'function') {
    throw new TypeError('Role authorization and project access dependencies are required')
  }

  // Route ฝั่ง Backend กำหนด action และส่ง userId จาก session ที่ตรวจแล้ว
  async function canAccessReport({ userId, projectId, action } = {}) {
    const rule = REPORT_ACCESS_RULES.get(action)
    if (!rule) throw new TypeError('A known report action is required')

    if (typeof projectId !== 'string' || projectId.length !== 36 || !UUID_PATTERN.test(projectId)) {
      throw new TypeError('A valid project identifier is required')
    }

    const hasRole = await authorizationService.hasAnyRole({ userId, allowedRoles: [rule.role] })
    if (typeof hasRole !== 'boolean') throw new TypeError('Invalid role authorization decision')
    if (!hasRole) return false

    const target = { userId: userId.toLowerCase(), projectId: projectId.toLowerCase() }

    // Repository อ่านความสัมพันธ์ของผู้ใช้และโครงงานคู่นี้จากฐานข้อมูล
    // ขอบเขตผู้ดูแลวิชาต้องอ้างจากโครงงานในฐานข้อมูล
    const access = await projectAccessRepository.findAccessForProject(target)
    if (access === null) return false

    if (access?.userId !== target.userId || access?.projectId !== target.projectId ||
        !Object.hasOwn(access, rule.relationship) || typeof access[rule.relationship] !== 'boolean') {
      throw new TypeError('Invalid project access result')
    }

    return access[rule.relationship]
  }

  return { canAccessReport }
}
