import AppIcon from '../ui/AppIcon'
import DemoAccounts from './DemoAccounts'
import type { ReactNode } from 'react'
import type { IconName } from '../ui/AppIcon'

const features: { icon: IconName; title: string }[] = [
  { icon: 'reports', title: 'ติดตามโครงงาน' },
  { icon: 'calendar', title: 'ดูกำหนดส่ง' },
  { icon: 'portfolio', title: 'จัดทำ Portfolio' },
]

// จัดวางหน้าบัญชีเท่านั้น การตรวจตัวตนและส่งฟอร์มอยู่ใน component เดิม
export default function LoginPage({ children }: { children: ReactNode }) {
  return (
    <div className="login-page">
      <section className="login-intro" aria-labelledby="welcome-heading">
        <h1 id="welcome-heading">จัดการโครงงาน<br />ให้ทุกขั้นตอน<span>ชัดเจน</span></h1>
        <p className="login-intro__description">
          ระบบบริหารและติดตามโครงงานนักศึกษา
          พร้อมแฟ้มสะสมผลงานดิจิทัล
        </p>

        <ul className="login-features">
          {features.map((feature) => (
            <li className="login-feature" key={feature.icon}>
              <span className="login-feature__icon">
                <AppIcon name={feature.icon} />
              </span>
              <span>{feature.title}</span>
            </li>
          ))}
        </ul>

      </section>

      <div className="login-workspace">
      <section className="login-card" aria-label="บัญชีผู้ใช้ P32">
        <div className="login-card__emblem">
          <AppIcon name="graduation" />
        </div>
        {children}
        <p className="login-card__footer">สำหรับผู้ใช้งานที่ได้รับบัญชี P32</p>
      </section>
      <DemoAccounts />
      </div>
    </div>
  )
}
