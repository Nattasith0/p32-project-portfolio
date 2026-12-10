import type { Metadata } from 'next'
import AdvisorExamCorrectionsWorkspace from '../../../components/exam-requests/AdvisorExamCorrectionsWorkspace'

export const metadata: Metadata = { title: 'พิจารณาอนุมัติเข้าเล่ม | P32' }

export default function CourseManagerThesesPage() {
  return <AdvisorExamCorrectionsWorkspace mode="binding" />
}
