import type { ExamArea, ExamRequest, ExamStatus } from '../../api/examRequestApi'

const labels: Record<ExamStatus, string> = {
  submitted: 'รอที่ปรึกษารับรอง', advisor_certified: 'รอตรวจเอกสาร', documents_complete: 'รอพิจารณาสิทธิ์สอบ',
  changes_requested: 'ส่งกลับให้แก้ไข', eligible: 'มีสิทธิ์สอบ', ineligible: 'ไม่มีสิทธิ์สอบ',
}

export const awaitsAdvisor = (item: ExamRequest) => item.advisorReview === null &&
  (item.status === 'submitted' || item.status === 'documents_complete')

export function examStatusText(item: ExamRequest): string {
  return awaitsAdvisor(item) ? item.status === 'documents_complete' ? 'เอกสารครบ · รอที่ปรึกษารับรอง' : labels.submitted : labels[item.status]
}

export function needsExamAction(item: ExamRequest, area: ExamArea): boolean {
  if (area === 'advisor') return awaitsAdvisor(item)
  if (area === 'student') return item.status === 'changes_requested'
  return item.status === 'advisor_certified' || (item.status === 'documents_complete' && !awaitsAdvisor(item)) ||
    (item.status === 'eligible' && !item.examResult)
}

export function examProgress(item: ExamRequest): number {
  if (item.schedule) return 5
  if (item.eligibility || item.status === 'eligible' || item.status === 'ineligible') return 4
  if (item.documentReview?.outcome === 'documents_complete') return awaitsAdvisor(item) ? 2 : 4
  if (item.advisorReview?.outcome === 'certified') return 3
  return 2
}

export function sortExamQueue(items: readonly ExamRequest[], area: ExamArea): ExamRequest[] {
  const versions = latestVersions(items)
  const actionable = (item: ExamRequest) => needsExamAction(item, area) && versions.get(item.projectId) === item.versionNumber
  return [...items].sort((a, b) => Number(actionable(b)) - Number(actionable(a)) ||
    Date.parse(b.submittedAt) - Date.parse(a.submittedAt) || b.versionNumber - a.versionNumber || a.requestId.localeCompare(b.requestId))
}

export function filterExamQueue(items: readonly ExamRequest[], query: string, pendingOnly: boolean, area: ExamArea): ExamRequest[] {
  const term = query.trim().toLocaleLowerCase('th')
  const versions = latestVersions(items)
  return sortExamQueue(items, area).filter((item) => (!pendingOnly || (needsExamAction(item, area) && versions.get(item.projectId) === item.versionNumber)) &&
    `${item.groupLabel} ${item.title} ${item.courseCode} ${item.versionNumber}`.toLocaleLowerCase('th').includes(term))
}

function latestVersions(items: readonly ExamRequest[]): Map<string, number> {
  const versions = new Map<string, number>()
  for (const item of items) versions.set(item.projectId, Math.max(versions.get(item.projectId) ?? 0, item.versionNumber))
  return versions
}
