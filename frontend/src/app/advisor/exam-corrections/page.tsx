import type { Metadata } from 'next'
import AdvisorExamCorrectionsWorkspace from '../../../components/exam-requests/AdvisorExamCorrectionsWorkspace'

export const metadata: Metadata = { title: 'ตรวจฉบับแก้ไขหลังสอบ | P32' }

export default function AdvisorExamCorrectionsPage() {
  return <AdvisorExamCorrectionsWorkspace />
}
