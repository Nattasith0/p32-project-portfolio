import type { Metadata } from 'next'
import AdvisorExamCorrectionsWorkspace from '../../../components/exam-requests/AdvisorExamCorrectionsWorkspace'

export const metadata: Metadata = { title: 'ตรวจและรับรองเล่ม | P32' }

export default function AdvisorThesesPage() {
  return <AdvisorExamCorrectionsWorkspace mode="theses" />
}
