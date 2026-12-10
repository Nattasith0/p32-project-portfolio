import type { Metadata } from 'next'
import { reportRoundFromQuery } from '../../../api/reportRounds'
import AdvisorReportWorkspace from '../../../components/reports/AdvisorReportWorkspace'

export const metadata: Metadata = { title: 'ตรวจรายงานโครงงาน | P32' }

export default async function AdvisorReportsPage({ searchParams }: { searchParams: Promise<{ round?: string | string[] }> }) {
  const initialRound = reportRoundFromQuery((await searchParams).round)
  return (
    <>
      <AdvisorReportWorkspace key={initialRound} initialRound={initialRound} />
    </>
  )
}
