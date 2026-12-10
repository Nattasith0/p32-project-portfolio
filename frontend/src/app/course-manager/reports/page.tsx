import type { Metadata } from 'next'
import { reportRoundFromQuery } from '../../../api/reportRounds'
import CourseManagerReportWorkspace from '../../../components/reports/CourseManagerReportWorkspace'

export const metadata: Metadata = { title: 'รายงานสำหรับผู้ดูแลรายวิชา | P32' }

export default async function CourseManagerReportsPage({ searchParams }: { searchParams: Promise<{ round?: string | string[] }> }) {
  const initialRound = reportRoundFromQuery((await searchParams).round)
  return (
    <>
      <CourseManagerReportWorkspace key={initialRound} initialRound={initialRound} />
    </>
  )
}
