// สถานะงานต่อกลุ่ม: อ่านอย่างเดียวจาก /work-overview ใช้ทั้งคิว "รอคุณ" และหน้า "ทุกกลุ่ม"
export const overviewStages = [
  ['report1', 'ร.1', 'รายงานรอบ 1'], ['report2', 'ร.2', 'รายงานรอบ 2'], ['continuation', 'ทำต่อ', 'คำขอทำต่อ'],
  ['report3', 'ร.3', 'รายงานรอบ 3'], ['examRequest', 'ขอสอบ', 'คำขอสอบ'], ['exam', 'สอบ', 'จัดสอบและผลสอบ'],
  ['correction', 'แก้ไข', 'แก้ไขหลังสอบ'], ['thesis', 'เข้าเล่ม', 'ตรวจเล่ม'], ['receipt', 'รับเล่ม', 'ตรวจรับเล่ม'],
] as const
export type OverviewStage = typeof overviewStages[number][0]
export type OverviewArea = 'advisor' | 'course-manager'

// หน้าของที่ปรึกษาไม่เปิดข้อมูลการจัดสอบและการรับเล่ม ภาพรวมจึงไม่มีสองขั้นนี้
export function stagesFor(area: OverviewArea) {
  return area === 'advisor' ? overviewStages.filter(([stage]) => stage !== 'exam' && stage !== 'receipt') : overviewStages
}

export const stateLabels = { you: 'รอคุณ', waiting: 'รอคนอื่น', done: 'ผ่านแล้ว', failed: 'ไม่ผ่าน', none: 'ยังไม่ถึง' } as const
export type OverviewState = keyof typeof stateLabels
export type OverviewCell = { state: OverviewState; since?: string; dueOn?: string }
export type OverviewProject = {
  projectId: string; groupLabel: string; courseCode: string; academicYear: number; termCode: string
  stages: Partial<Record<OverviewStage, OverviewCell>>
}

export class WorkOverviewError extends Error {
  constructor(readonly status: number) { super('Work overview request failed') }
}

const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i
const PAGE_SIZE = 20
// กันวนไม่รู้จบเมื่อคำตอบผิดปกติ รองรับ 1,000 กลุ่มต่อบัญชี
const MAX_PAGES = 50

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function calendarDate(value: unknown) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().startsWith(value)
}

function readProject(value: unknown): OverviewProject {
  const invalid = () => new TypeError('Invalid work overview project')
  if (!record(value) || typeof value.projectId !== 'string' || !uuid.test(value.projectId) || typeof value.groupLabel !== 'string' ||
      typeof value.courseCode !== 'string' || typeof value.academicYear !== 'number' || typeof value.termCode !== 'string' ||
      !record(value.stages)) throw invalid()
  const stages: OverviewProject['stages'] = {}
  for (const [key, cell] of Object.entries(value.stages)) {
    if (!overviewStages.some(([stage]) => stage === key) || !record(cell) || !Object.hasOwn(stateLabels, String(cell.state)) ||
        (cell.since !== undefined && (typeof cell.since !== 'string' || !Number.isFinite(Date.parse(cell.since)))) ||
        (cell.dueOn !== undefined && !calendarDate(cell.dueOn))) throw invalid()
    stages[key as OverviewStage] = {
      state: cell.state as OverviewState,
      ...(cell.since !== undefined && { since: cell.since as string }),
      ...(cell.dueOn !== undefined && { dueOn: cell.dueOn as string }),
    }
  }
  const { projectId, groupLabel, courseCode, academicYear, termCode } = value
  return { projectId, groupLabel, courseCode, academicYear, termCode, stages }
}

export async function loadWorkOverview(area: OverviewArea, signal: AbortSignal): Promise<OverviewProject[]> {
  const projects: OverviewProject[] = []
  let after: string | null = null
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const response: Response = await fetch(`/api/v1/${area}/work-overview${after === null ? '' : '?after=' + after}`, {
      credentials: 'same-origin', cache: 'no-store', redirect: 'error', headers: { Accept: 'application/json' }, signal,
    })
    if (response.status !== 200) throw new WorkOverviewError(response.status)
    const data: unknown = await response.json()
    signal.throwIfAborted()
    if (!record(data) || !Array.isArray(data.projects) || data.projects.length > PAGE_SIZE) throw new TypeError('Invalid work overview')
    const items = data.projects.map(readProject)
    projects.push(...items)
    if (data.nextCursor === null) return projects
    if (items.length !== PAGE_SIZE || data.nextCursor !== items.at(-1)?.projectId) throw new TypeError('Invalid work overview cursor')
    after = data.nextCursor as string
  }
  throw new TypeError('Work overview did not end')
}

const stagePages: Record<OverviewArea, Partial<Record<OverviewStage, string>>> = {
  advisor: {
    report1: '/advisor/reports?round=1', report2: '/advisor/reports?round=2', report3: '/advisor/reports?round=3',
    continuation: '/advisor/continuation', examRequest: '/advisor/exam-requests',
    correction: '/advisor/exam-corrections', thesis: '/advisor/theses',
  },
  'course-manager': {
    report1: '/course-manager/reports?round=1', report2: '/course-manager/reports?round=2', report3: '/course-manager/reports?round=3',
    continuation: '/course-manager/continuation', examRequest: '/course-manager/exam-requests', exam: '/course-manager/exam-requests',
    correction: '/course-manager/exam-requests', thesis: '/course-manager/theses', receipt: '/course-manager/theses',
  },
}

export function stagePage(area: OverviewArea, stage: OverviewStage): string | null {
  return stagePages[area][stage] ?? null
}

// งานที่รอบทบาทนี้ เรียงจากรอนานที่สุด รายการที่ไม่มีเวลาอยู่ท้าย
export function waitingTasks(area: OverviewArea, projects: readonly OverviewProject[]) {
  const time = (since: string | undefined) => since === undefined ? Number.MAX_SAFE_INTEGER : Date.parse(since)
  return projects.flatMap((project) => overviewStages.flatMap(([stage, , title]) => {
    const cell = project.stages[stage]
    const href = stagePage(area, stage)
    return cell?.state === 'you' && href !== null ? [{ ...project, stage, title, href, since: cell.since }] : []
  })).sort((a, b) => time(a.since) - time(b.since))
}

export function offeringLabel(project: Pick<OverviewProject, 'courseCode' | 'academicYear' | 'termCode'>) {
  return `${project.courseCode} เทอม ${project.termCode}/${project.academicYear}`
}

// เทอมใหม่อยู่ก่อน แต่เปิดที่เทอมซึ่งมีงานรออยู่ เทอมหน้าที่ยังว่างจะไม่บังงานปัจจุบัน
export function overviewOfferings(projects: readonly OverviewProject[]) {
  const sorted = [...projects].sort((a, b) => b.academicYear - a.academicYear ||
    b.termCode.localeCompare(a.termCode) || a.courseCode.localeCompare(b.courseCode))
  const labels = [...new Set(sorted.map(offeringLabel))]
  const waiting = sorted.find((project) => Object.values(project.stages).some((cell) => cell.state === 'you'))
  return { labels, initial: waiting ? offeringLabel(waiting) : labels[0] ?? '' }
}
