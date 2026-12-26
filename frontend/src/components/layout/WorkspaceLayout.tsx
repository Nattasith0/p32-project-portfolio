'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { getWorkspaceAccess, WorkspaceAccessError, type WorkspaceAccess, type WorkspaceRole } from '../../api/reportMenuApi'
import type { User } from '../../types/auth'
import { AccountContext, type AccountChange } from '../account/accountContext'
import LogoutButton from '../auth/LogoutButton'
import PrivacyGate from '../privacy/PrivacyGate'
import ReportNotifications from '../reports/ReportNotifications'
import WorkspaceGuide, { type GuideView } from './WorkspaceGuide'
import { WorkspaceAccessContext } from './workspaceAccessContext'
import { WorkspaceRoleContext } from './workspaceRoleContext'
import FocusWorkspaceShell from './FocusWorkspaceShell'
import { focusLinks, workspaceRoleForPath } from './focusNavigation'

type AccessState =
  | { status: 'loading' }
  | { status: 'error'; expired: boolean }
  | { status: 'ready'; access: WorkspaceAccess }

export default function WorkspaceLayout({ user, pathname, onLogout, onUserChange, children }: {
  user: User; pathname: string; onLogout: () => void; onUserChange: (change: AccountChange) => void; children: ReactNode
}) {
  const [state, setState] = useState<AccessState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [preferredRole, setPreferredRole] = useState<WorkspaceRole | null>(null)
  const [guideView, setGuideView] = useState<GuideView | null>(null)
  // คู่มือเปิดเองได้หลังรับทราบประกาศแล้ว ไม่ให้ซ้อนทับป๊อปอัปความเป็นส่วนตัว
  const [privacySettled, setPrivacySettled] = useState(false)
  const settlePrivacy = useCallback(() => setPrivacySettled(true), [])
  const previousPath = useRef(pathname)

  useEffect(() => {
    const controller = new AbortController()
    getWorkspaceAccess(controller.signal).then(
      (access) => {
        if (controller.signal.aborted) return
        setState({ status: 'ready', access })
        // จำพื้นที่ของเส้นทางตามบทบาทไว้ เพื่อให้หน้าร่วมที่เปิดต่อไม่กระโดดไปบทบาทแรก
        setPreferredRole((current) => workspaceRoleForPath(pathname, access, current) ?? current)
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setState({ status: 'error', expired: error instanceof WorkspaceAccessError && error.status === 401 })
      },
    )
    return () => controller.abort()
  }, [attempt, pathname])

  useEffect(() => {
    if (previousPath.current === pathname) return
    previousPath.current = pathname
    // The mobile dialog trigger is replaced on a route change. Move focus to the new page title.
    const main = document.getElementById('workspace-main')
    const heading = main?.querySelector<HTMLElement>('h1')
    if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }) }
    else main?.focus({ preventScroll: true })
  }, [pathname])

  // คงเมนูล่าสุดไว้ระหว่างอ่านสิทธิ์ของเส้นทางใหม่เพื่อไม่ให้หน้ากะพริบ ผลใหม่หรือข้อผิดพลาดแทนที่ทันที
  // ค่านี้ใช้จัดหน้าจอเท่านั้น API ยังตรวจสิทธิ์ทุกคำขอ
  const access = state.status === 'ready' ? state.access : null
  const routeRole = access ? workspaceRoleForPath(pathname, access, preferredRole) : null
  const activeRole = routeRole ?? (preferredRole && access?.roles.includes(preferredRole) ? preferredRole : access?.roles[0] ?? null)
  const visibleItems = access && activeRole ? focusLinks(access, activeRole) : []
  const hasReports = visibleItems.some(({ report }) => report)
  const account = useMemo(() => ({ user, updateUser: onUserChange }), [user, onUserChange])

  return (
    <AccountContext.Provider value={account}>
    <WorkspaceAccessContext.Provider value={access}>
      <WorkspaceRoleContext.Provider value={{ role: activeRole, setRole: setPreferredRole, accessFailed: state.status === 'error' }}>
        <FocusWorkspaceShell user={user} access={access} activeRole={activeRole} pathname={pathname}
          onRoleChange={setPreferredRole} onOpenGuide={() => setGuideView('manual')}
          logout={<LogoutButton onSuccess={onLogout} />} notifications={hasReports ? <ReportNotifications /> : null}>
          <PrivacyGate onSettled={settlePrivacy} onLogout={onLogout} />
          <WorkspaceGuide userId={user.userId} access={access} isHome={privacySettled && pathname === '/'} view={guideView} onViewChange={setGuideView} />
          {!access && state.status !== 'error' && <p role="status">กำลังโหลดพื้นที่ทำงาน…</p>}
          {state.status === 'error' && (state.expired
            ? <div className="workspace-notice"><p role="alert">เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง</p><a href="/">เข้าสู่ระบบอีกครั้ง</a></div>
            : <div className="workspace-notice"><p role="alert">โหลดบทบาทและเมนูไม่สำเร็จ</p>
              <button type="button" onClick={() => { setState({ status: 'loading' }); setAttempt((value) => value + 1) }}>โหลดใหม่</button></div>)}
          {access && !activeRole && <p className="workspace-notice">บัญชีนี้ยังไม่ได้รับมอบหมายบทบาท</p>}
          {children}
        </FocusWorkspaceShell>
      </WorkspaceRoleContext.Provider>
    </WorkspaceAccessContext.Provider>
    </AccountContext.Provider>
  )
}
