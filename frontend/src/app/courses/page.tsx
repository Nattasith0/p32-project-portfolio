import type { Metadata } from 'next'
import CourseAnnouncementsWorkspace from '../../components/courses/CourseAnnouncementsWorkspace'

export const metadata: Metadata = { title: 'เอกสารรายวิชา | P32' }

export default function CourseAnnouncementsPage() {
  return (
    <>
      <CourseAnnouncementsWorkspace view="documents" />
    </>
  )
}
