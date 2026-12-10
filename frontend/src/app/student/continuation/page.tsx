import type { Metadata } from 'next'
import ContinuationWorkspace from '../../../components/continuation/ContinuationWorkspace'

export const metadata: Metadata = { title: 'คำขอทำโครงงานต่อ | P32' }

export default function ContinuationPage() {
  return <ContinuationWorkspace area="student" />
}
