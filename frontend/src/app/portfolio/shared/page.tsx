import type { Metadata } from 'next'
import PortfolioViewerWorkspace from '../../../components/portfolio/PortfolioViewerWorkspace'

export const metadata: Metadata = { title: 'ชมผลงานผู้อื่น | P32' }

export default function SharedPortfoliosPage() {
  return <PortfolioViewerWorkspace />
}
