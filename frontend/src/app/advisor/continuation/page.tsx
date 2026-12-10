import type { Metadata } from 'next'
import ContinuationWorkspace from '../../../components/continuation/ContinuationWorkspace'

export const metadata: Metadata = { title: 'ประเมินการทำโครงงานต่อ | P32' }

export default function AdvisorContinuationPage() {
  return <ContinuationWorkspace area="advisor" />
}
