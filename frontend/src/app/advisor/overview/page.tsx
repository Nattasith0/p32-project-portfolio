import type { Metadata } from 'next'
import WorkOverviewMatrix from '../../../components/overview/WorkOverviewMatrix'

export const metadata: Metadata = { title: 'ทุกกลุ่มที่ดูแล | P32' }

export default function AdvisorOverviewPage() {
  return <WorkOverviewMatrix area="advisor" />
}
