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
  const sectionNav = useRef<HTMLElement>(null)
  const id = useId()
  const menuId = id + '-menu'
  const links = access && activeRole ? focusLinks(access, activeRole) : []
  const groups = navigationGroups(links, pathname)
  const section = groups.find((group) => group.active)
  const profileEnabled = access?.items.includes('account-profile') === true
  const identity = (
    <>
      <Avatar name={user.displayName} src={user.avatarVersion == null ? null : avatarPath(user.avatarVersion)} size="small" />
      <span className={styles.identityText}><strong>{user.displayName}</strong><span>{user.username}</span></span>
    </>
  )

  useEffect(() => { menu.current?.close() }, [pathname])
  // จอแคบ: เลื่อนแถบเมนูย่อยให้เห็นแท็บของหน้าปัจจุบัน โดยไม่เลื่อนหน้าในแนวตั้ง
  useEffect(() => {
    const nav = sectionNav.current
    const current = nav?.querySelector('[aria-current=page]')
    if (!nav || !current) return
    const tab = current.getBoundingClientRect()
    const bar = nav.getBoundingClientRect()
    if (tab.left < bar.left || tab.right > bar.right) nav.scrollLeft += tab.left - bar.left - (bar.width - tab.width) / 2
  }, [pathname, section?.links.length])
  useEffect(() => {
    const media = window.matchMedia('(min-width: 900px)')
    const close = () => { if (media.matches) menu.current?.close() }
    media.addEventListener('change', close)
    return () => media.removeEventListener('change', close)
  }, [])

  const navigation = (
    <>
      <Link href="/" aria-current={pathname === '/' ? 'page' : undefined}>งานของฉัน</Link>
      {links.map(({ href, title }) => <Link key={href} href={href} aria-current={href === pathname ? 'page' : undefined}>{title}</Link>)}
      <button type="button" onClick={() => { menu.current?.close(); menuButton.current?.focus(); onOpenGuide() }}>คู่มือการใช้งาน</button>
    </>
  )

  return (
    <div className={styles.shell} data-workspace-theme="focus">
      <a className={styles.skipLink} href="#workspace-main">ข้ามไปเนื้อหา</a>
      <header className={styles.header}>
        <Link className={styles.brand} href="/" aria-label="P32 หน้าหลัก">P32</Link>
        <nav className={styles.primary} aria-label="หมวดงาน">
          {groups.map((group) => <Link key={group.label} href={group.href}
            aria-current={group.href === pathname ? 'page' : group.active ? 'true' : undefined}>{group.label}</Link>)}
        </nav>
        <button type="button" className={styles.guide} onClick={onOpenGuide}>คู่มือ</button>
        <div className={styles.rolePicker}>
          <label htmlFor={id}>พื้นที่ทำงาน</label>
          <select id={id} value={activeRole !== null && access?.roles.includes(activeRole) ? activeRole : ''} disabled={!access} onChange={(event) => {
            const role = event.target.value as WorkspaceRole
            if (access?.roles.includes(role) && confirmDiscard()) { onRoleChange(role); router.push(workspaceDestination(access, role, pathname)) }
          }}>
            {!(activeRole !== null && access?.roles.includes(activeRole)) && <option value="">{access ? 'ยังไม่มีสิทธิ์ในพื้นที่นี้' : 'ยังไม่มีข้อมูลพื้นที่'}</option>}
            {access?.roles.map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}
          </select>
        </div>
        {profileEnabled
          ? <Link className={styles.identity} href="/profile" aria-label={`โปรไฟล์ของฉัน ${user.displayName}`} aria-current={pathname === '/profile' ? 'page' : undefined}>{identity}</Link>
          : <div className={styles.identity}>{identity}</div>}
        <div className={styles.notifications} key={'notifications' + pathname}>{notifications}</div>
        <div className={styles.logout} onClickCapture={(event) => {
          if (!confirmDiscard()) { event.preventDefault(); event.stopPropagation() }
        }}>{logout}</div>
        <button type="button" ref={menuButton} className={styles.menuButton} aria-haspopup="dialog" aria-controls={menuId} onClick={() => menu.current?.showModal()}><AppIcon name="menu" /><span>เมนู</span></button>
      </header>
      {section && section.links.length > 1 && (
        <nav ref={sectionNav} className={styles.navigation} aria-label={'เมนู' + section.label}>
          {section.links.map(({ href, title, short }) => <Link key={href} href={href} title={title}
            aria-current={href === pathname ? 'page' : undefined}>{short}</Link>)}
        </nav>
      )}
      <dialog ref={menu} id={menuId} className={styles.dialog} aria-label="เมนูพื้นที่ทำงาน">
        <div className={styles.dialogHeading}><h2>{activeRole ? roleLabels[activeRole] : 'พื้นที่ทำงาน'}</h2><button type="button" onClick={() => menu.current?.close()} aria-label="ปิดเมนู"><AppIcon name="close" /></button></div>
        {profileEnabled && <Link className={styles.mobileProfile} href="/profile" aria-current={pathname === '/profile' ? 'page' : undefined}
          onClick={() => menu.current?.close()}>
          <Avatar name={user.displayName} src={user.avatarVersion == null ? null : avatarPath(user.avatarVersion)} size="small" />
          <span className={styles.mobileProfileText}><strong>{user.displayName}</strong><span>โปรไฟล์ของฉัน</span></span></Link>}
        <nav className={styles.mobileNavigation} aria-label="เมนูมือถือ" onClick={(event) => {
          if ((event.target as HTMLElement).closest('a')) menu.current?.close()
        }}>{navigation}</nav>
        <div onClickCapture={(event) => {
          if (!confirmDiscard()) { event.preventDefault(); event.stopPropagation() }
        }}>{logout}</div>
      </dialog>
      <main id="workspace-main" tabIndex={-1} className={styles.main}><div key={pathname} className={styles.page}>{children}</div></main>
    </div>
  )
}

export default function FocusWorkspaceShell(props: Parameters<typeof Shell>[0]) {
  return <WorkspaceDraftGuard resetKey={props.pathname} captureForms={props.pathname.endsWith('/exam-requests')}><Shell {...props} /></WorkspaceDraftGuard>
}
