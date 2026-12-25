import type { Metadata } from 'next'
import ImportWorkspace from '../../../components/imports/ImportWorkspace'

export const metadata: Metadata = { title: 'นำเข้ารายวิชา | P32' }

export default function ReferenceImportsPage() {
  return <ImportWorkspace role="system_admin" />
}
