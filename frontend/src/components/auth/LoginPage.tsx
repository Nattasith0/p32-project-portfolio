import Image from 'next/image'
import projectWork from '../../assets/project-work.webp'
import AppLogo from '../layout/AppLogo'
import DemoAccounts from './DemoAccounts'
import PrivacyNoticeLink from '../privacy/PrivacyNoticeLink'
import type { ReactNode } from 'react'

// จัดวางหน้าบัญชีเท่านั้น การตรวจตัวตนและส่งฟอร์มอยู่ใน component เดิม
export default function LoginPage({ children }: { children: ReactNode }) {
  return (
    <div className="login-page">
      <section className="login-intro" aria-labelledby="welcome-heading">
        <h1 id="welcome-heading">จัดการโครงงาน<br />ให้ทุกขั้นตอนชัดเจน</h1>
        <p>ระบบบริหารและติดตามโครงงานนักศึกษา พร้อมแฟ้มสะสมผลงานดิจิทัล</p>
        <Image src={projectWork} alt="" sizes="480px" priority />
      </section>
      <div className="login-workspace">
        <p className="app-brand"><AppLogo />P32</p>
        <section aria-label="บัญชีผู้ใช้ P32">
          {children}
          <PrivacyNoticeLink />
        </section>
        <DemoAccounts />
      </div>
    </div>
  )
}
