'use client'

import { usePathname, useRouter } from 'next/navigation'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { getCurrentUser } from './api/authApi'
import AppHeader from './components/layout/AppHeader'
import WorkspaceLayout from './components/layout/WorkspaceLayout'
import SessionStatus from './components/auth/SessionStatus'
import LoginForm from './components/auth/LoginForm'
import LoginPage from './components/auth/LoginPage'
import type { AccountChange } from './components/account/accountContext'
import type { SessionState, User } from './types/auth'

export default function App({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const [sessionState, setSessionState] = useState<SessionState>({ status: 'loading', user: null })

  useEffect(() => {
    const controller = new AbortController()
    getCurrentUser(controller.signal).then(
      (user) => {
        if (controller.signal.aborted) return
        setSessionState(user === null
          ? { status: 'unauthenticated', user: null }
          : { status: 'authenticated', user })
      },
      () => {
        if (!controller.signal.aborted) setSessionState({ status: 'error', user: null })
      },
    )
    return () => controller.abort()
  }, [])

  function handleLoginSuccess(user: User) {
    setSessionState({ status: 'authenticated', user })
  }

  // โปรไฟล์ที่บันทึกแล้วอัปเดต session ฝั่งหน้าเว็บทันที ค่าเดียวกับที่ /auth/me จะคืนเมื่อโหลดใหม่
  const handleUserChange = useCallback((change: AccountChange) => {
    setSessionState((current) => current.status === 'authenticated'
      ? { status: 'authenticated', user: { ...current.user, ...change } } : current)
  }, [])

  function handleLogoutSuccess() {
    setSessionState({ status: 'unauthenticated', user: null })
    if (pathname !== '/') router.replace('/')
  }

  if (sessionState.status === 'authenticated') {
    return (
      <WorkspaceLayout key={sessionState.user.userId} user={sessionState.user} pathname={pathname}
        onLogout={handleLogoutSuccess} onUserChange={handleUserChange}>
        {children}
      </WorkspaceLayout>
    )
  }

  const isHome = pathname === '/'
  const sessionMessage = (
    <>
      <SessionStatus {...sessionState} />
      {sessionState.status === 'error' && <a href={pathname}>ตรวจสอบอีกครั้ง</a>}
    </>
  )

  return (
    <div className={isHome ? 'app app--login' : 'app app--signed-out'}>
      {!isHome && <AppHeader />}
      <main className={isHome ? 'app-main app-main--login' : 'app-main'}>
        {isHome ? (
          <LoginPage>
            {sessionState.status === 'unauthenticated' ? <LoginForm onSuccess={handleLoginSuccess} /> : (
              <div className="login-card__state">
                <h2>เข้าสู่ระบบ P32</h2>
                {sessionMessage}
              </div>
            )}
          </LoginPage>
        ) : sessionState.status === 'unauthenticated' ? (
          // หน้าด้านในต้องมีสิทธิ์จาก WorkspaceLayout จึงไม่แสดงตัวหน้าเมื่อไม่มี session (เดิมบางหน้าค้างที่การตรวจสิทธิ์)
          <div className="workspace-notice"><p role="alert">กรุณาเข้าสู่ระบบก่อนใช้หน้านี้</p><a href="/">เข้าสู่ระบบ</a></div>
        ) : sessionMessage}
      </main>
    </div>
  )
}
