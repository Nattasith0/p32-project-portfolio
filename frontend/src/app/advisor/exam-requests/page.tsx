import type { Metadata } from 'next'
import ExamRequestWorkspace from '../../../components/exam-requests/ExamRequestWorkspace'

export const metadata: Metadata = { title: 'รับรองคำขอสอบ | P32' }

export default function AdvisorExamRequestsPage() {
  return <ExamRequestWorkspace area="advisor" />
}
