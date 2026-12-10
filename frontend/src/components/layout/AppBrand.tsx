import Image from 'next/image'
import Link from 'next/link'
import softwareEngineeringLogo from '../../../public/software-engineering-logo.png'

export default function AppBrand({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link className="app-brand" href="/" onClick={onNavigate}>
      <span className="app-brand__logo">
        <Image src={softwareEngineeringLogo} alt="วิศวกรรมซอฟต์แวร์ RMUTL" width={72} height={36} />
      </span>
      <span className="app-brand__wordmark">
        <strong>P32</strong>
        <span>Project &amp; Portfolio</span>
      </span>
    </Link>
  )
}
