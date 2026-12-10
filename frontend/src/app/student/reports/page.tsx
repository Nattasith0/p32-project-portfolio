import type { Metadata } from 'next'
import { reportRoundFromQuery } from '../../../api/reportRounds'
import StudentReportWorkspace from '../../../components/reports/StudentReportWorkspace'

export const metadata: Metadata = { title: 'ส่งรายงานโครงงาน | P32' }

export default async function StudentReportsPage({ searchParams }: { searchParams: Promise<{ round?: string | string[]; project?: string | string[] }> }) {
  const { round, project } = await searchParams
  const initialRound = reportRoundFromQuery(round)
  const initialProject = typeof project === 'string' ? project : ''
  return (
    <StudentReportWorkspace key={`${initialRound}:${initialProject}`} initialRound={initialRound} initialProject={initialProject} />
  )
}
