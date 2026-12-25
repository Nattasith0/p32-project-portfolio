import type { Metadata } from 'next'
import ExportWorkspace from '../../../components/exports/ExportWorkspace'

export const metadata: Metadata = { title: 'ส่งผลให้ P1P2 | P32' }

export default function CourseManagerExportsPage() {
  return <ExportWorkspace />
}
