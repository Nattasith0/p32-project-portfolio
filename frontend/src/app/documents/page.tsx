import type { Metadata } from 'next'
import DocumentHistoryWorkspace from '../../components/documents/DocumentHistoryWorkspace'

export const metadata: Metadata = { title: 'เอกสารย้อนหลัง | P32' }

export default function DocumentHistoryPage() {
  return <DocumentHistoryWorkspace />
}
