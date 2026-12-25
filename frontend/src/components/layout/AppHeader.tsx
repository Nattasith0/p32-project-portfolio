import Link from 'next/link'
import AppLogo from './AppLogo'

// แถบบนของหน้าด้านในเมื่อยังไม่เข้าสู่ระบบ หน้าเข้าสู่ระบบมีโลโก้ในแผงของตัวเอง
export default function AppHeader() {
  return (
    <header className="app-header">
      <Link className="app-brand" href="/"><AppLogo />P32</Link>
    </header>
  )
}
