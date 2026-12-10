import type { Metadata } from 'next'
import PortfolioViewerDetail from '../../../../components/portfolio/PortfolioViewerDetail'

export const metadata: Metadata = { title: 'ผลงานที่เปิดให้ชม | P32' }

export default async function SharedPortfolioPage({ params }: { params: Promise<{ shareId: string }> }) {
  const { shareId } = await params
  return <PortfolioViewerDetail shareId={shareId} />
}
