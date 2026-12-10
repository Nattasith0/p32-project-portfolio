import type { Metadata } from 'next'
import AssignedExamWorkspace from '../../../components/exam-requests/AssignedExamWorkspace'

export const metadata: Metadata = { title: 'กำหนดสอบที่ได้รับมอบหมาย | P32' }

export default function AssignedExamsPage() {
  return <AssignedExamWorkspace />
}
