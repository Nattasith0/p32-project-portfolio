import type { Metadata } from 'next'
import WorkOverviewMatrix from '../../../components/overview/WorkOverviewMatrix'

export const metadata: Metadata = { title: 'ทุกกลุ่มในรายวิชา | P32' }

export default function CourseManagerOverviewPage() {
  return <WorkOverviewMatrix area="course-manager" />
}
