import AppBrand from './AppBrand'

export default function AppHeader() {
  return (
    <header className="app-header">
      <div className="app-header__content">
        <AppBrand />
        <span className="app-header__programme">วิศวกรรมซอฟต์แวร์</span>
      </div>
    </header>
  )
}
