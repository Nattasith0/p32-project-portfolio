import type { Metadata } from 'next'
import ImportWorkspace from '../../../components/imports/ImportWorkspace'

export const metadata: Metadata = { title: 'นำเข้าโครงงาน | P32' }

export default function CourseManagerImportsPage() {
  return <ImportWorkspace role="course_manager" />
}
