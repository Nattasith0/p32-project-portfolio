import type { Metadata } from 'next'
import ImportPreviewPanel from '../../../components/admin/ImportPreviewPanel'

export const metadata: Metadata = { title: 'ตรวจแพ็กจำลอง | P32' }

export default function ImportsPage() {
  return (
    <>
      <ImportPreviewPanel />
    </>
  )
}
