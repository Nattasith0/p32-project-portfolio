'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import type { WorkspaceAccess, WorkspaceRole } from '../../api/reportMenuApi'
import type { User } from '../../types/auth'
import Avatar from '../account/Avatar'
import { avatarPath } from '../../api/profileApi'
import AppIcon from '../ui/AppIcon'
import { roleLabels } from './workspaceNavigation'
import { focusLinks, navigationGroups, workspaceDestination } from './focusNavigation'
import AppLogo from './AppLogo'
import HeaderMenu from './HeaderMenu'
import WorkspaceDraftGuard from './WorkspaceDraftGuard'
import { useWorkspaceDraft } from './workspaceDraftContext'
import styles from './FocusWorkspaceShell.module.css'

function Shell({ user, access, activeRole, pathname, logout, notifications, onOpenGuide, onRoleChange, children }: {
  user: User; access: WorkspaceAccess | null; activeRole: WorkspaceRole | null; pathname: string
  logout: ReactNode; notifications: ReactNode; onOpenGuide: () => void; onRoleChange: (role: WorkspaceRole) => void; children: ReactNode
}) {
  const router = useRouter()
  const { confirmDiscard } = useWorkspaceDraft()
  const menu = useRef<HTMLDialogElement>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const roleDialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  const menuId = id + '-menu'
  const links = access && activeRole ? focusLinks(access, activeRole) : []
  const groups = navigationGroups(links, pathname)
  const profileEnabled = access?.items.includes('account-profile') === true
  const avatar = <Avatar name={user.displayName} src={user.avatarVersion == null ? null : avatarPath(user.avatarVersion)} size="small" />
  const roleName = activeRole ? roleLabels[activeRole] : 'บัญชีของฉัน'
  const canSwitch = access !== null && access.roles.length > 1

  function chooseRole(role: WorkspaceRole) {
    if (!access?.roles.includes(role)) return
    if (role !== activeRole) {
      if (!confirmDiscard()) return
      onRoleChange(role)
      router.push(workspaceDestination(access, role, pathname))
    }
    roleDialog.current?.close()
    menu.current?.close()
  }

  // รายการบัญชีชุดเดียวกันทั้งเมนูบนจอกว้างและหน้าต่างเมนูบนจอแคบ
  const accountItems = (close: () => void) => (
    <>
      {profileEnabled && <Link href="/profile" aria-current={pathname === '/profile' ? 'page' : undefined}><AppIcon name="user" />โปรไฟล์ของฉัน</Link>}
      {canSwitch && <button type="button" aria-haspopup="dialog" onClick={() => { close(); roleDialog.current?.showModal() }}><AppIcon name="folder" />เปลี่ยนพื้นที่ทำงาน</button>}
      <button type="button" onClick={() => { close(); onOpenGuide() }}><AppIcon name="book" />คู่มือการใช้งาน</button>
      <div className={styles.logout} onClickCapture={(event) => {
        if (!confirmDiscard()) { event.preventDefault(); event.stopPropagation() }
      }}><AppIcon name="logout" />{logout}</div>
    </>
  )

  useEffect(() => { menu.current?.close() }, [pathname])
  useEffect(() => {
    const media = window.matchMedia('(min-width: 900px)')
    const close = () => { if (media.matches) menu.current?.close() }
    media.addEventListener('change', close)
    return () => media.removeEventListener('change', close)
  }, [])

  return (
    <div className={styles.shell} data-workspace-theme="focus">
      <a className={styles.skipLink} href="#workspace-main">ข้ามไปเนื้อหา</a>
      <header className={styles.header}>
        <Link className={styles.brand} href="/" aria-label="P32 หน้าหลัก"><AppLogo />P32</Link>
        <nav className={styles.primary} aria-label="หมวดงาน">
          {groups.map((group) => group.links.length > 1 ? (
            <HeaderMenu key={group.label} label={group.label} name={'เมนู' + group.label} trigger={styles.tab} current={group.active}>
              {() => group.links.map(({ href, title, short }) => <Link key={href} href={href} title={title}
                aria-current={href === pathname ? 'page' : undefined}><AppIcon name="documents" />{short}</Link>)}
            </HeaderMenu>
          ) : (
            <Link key={group.label} href={group.href} className={styles.tab}
              aria-current={group.href === pathname ? 'page' : group.active ? 'true' : undefined}>{group.label}</Link>
          ))}
        </nav>
        <div className={styles.notifications} key={'notifications' + pathname}>{notifications}</div>
        <HeaderMenu className={styles.account} align="end" name={`บัญชีของฉัน พื้นที่ทำงาน ${roleName}`} trigger={styles.accountButton}
          current={pathname === '/profile'} label={<>{avatar}<span>{roleName}</span></>}>
          {(close) => <>
            <p className={styles.accountName}><strong>{user.displayName}</strong><span>{user.username}</span></p>
            {accountItems(close)}
          </>}
        </HeaderMenu>
        <button type="button" ref={menuButton} className={styles.menuButton} aria-haspopup="dialog" aria-controls={menuId} onClick={() => menu.current?.showModal()}><AppIcon name="menu" /><span>เมนู</span></button>
      </header>
      <dialog ref={menu} id={menuId} className={styles.dialog} aria-label="เมนูพื้นที่ทำงาน">
        <div className={styles.dialogHeading}><h2>{activeRole ? roleLabels[activeRole] : 'พื้นที่ทำงาน'}</h2><button type="button" onClick={() => menu.current?.close()} aria-label="ปิดเมนู"><AppIcon name="close" /></button></div>
        <p className={styles.accountName}><strong>{user.displayName}</strong><span>{user.username}</span></p>
        <nav className={styles.mobileNavigation} aria-label="เมนูมือถือ" onClick={(event) => {
          if ((event.target as HTMLElement).closest('a')) menu.current?.close()
        }}>
          {groups.map((group) => (
            <div key={group.label} className={styles.mobileGroup}>
              {group.links.length > 1 && <h3>{group.label}</h3>}
              {group.links.map(({ href, title }) => <Link key={href} href={href} aria-current={href === pathname ? 'page' : undefined}>{title}</Link>)}
            </div>
          ))}
          <div className={styles.mobileGroup}>
            <h3>บัญชีของฉัน</h3>
            {accountItems(() => { menu.current?.close(); menuButton.current?.focus() })}
          </div>
        </nav>
      </dialog>
      <dialog ref={roleDialog} className={styles.dialog} aria-label="เปลี่ยนพื้นที่ทำงาน">
        <div className={styles.dialogHeading}><h2>เปลี่ยนพื้นที่ทำงาน</h2><button type="button" onClick={() => roleDialog.current?.close()} aria-label="ปิด"><AppIcon name="close" /></button></div>
        <div className={styles.roles} role="group" aria-label="พื้นที่ทำงานที่คุณมีสิทธิ์">
          {access?.roles.map((role) => (
            <button key={role} type="button" data-role={role} aria-pressed={role === activeRole} onClick={() => chooseRole(role)}>
              {roleLabels[role]}{role === activeRole && <AppIcon name="check" />}
            </button>
          ))}
        </div>
      </dialog>
      <main id="workspace-main" tabIndex={-1} className={styles.main}><div key={pathname} className={styles.page}>{children}</div></main>
    </div>
  )
}

export default function FocusWorkspaceShell(props: Parameters<typeof Shell>[0]) {
  return <WorkspaceDraftGuard resetKey={props.pathname} captureForms={props.pathname.endsWith('/exam-requests')}><Shell {...props} /></WorkspaceDraftGuard>
}
