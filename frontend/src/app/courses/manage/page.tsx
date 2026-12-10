import type { Metadata } from 'next'
import CourseAnnouncementsWorkspace from '../../../components/courses/CourseAnnouncementsWorkspace'

export const metadata: Metadata = { title: 'จัดการรายวิชา | P32' }

export default function ManageCourseAnnouncementsPage() {
  return (
    <>
      <CourseAnnouncementsWorkspace view="manage" />
    </>
  )
}
