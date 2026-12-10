import type { Metadata } from 'next'
import ContinuationWorkspace from '../../../components/continuation/ContinuationWorkspace'

export const metadata: Metadata = { title: 'พิจารณาคำขอทำโครงงานต่อ | P32' }

export default function ContinuationPage() {
  return <ContinuationWorkspace area="course-manager" />
}
