import type { Metadata } from 'next'
import ExamRequestWorkspace from '../../../components/exam-requests/ExamRequestWorkspace'

export const metadata: Metadata = { title: 'คำขอสอบโครงงาน | P32' }

export default function ExamRequestsPage() {
  return <ExamRequestWorkspace area="student" />
}
