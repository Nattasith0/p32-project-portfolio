'use client'

import Link from 'next/link'
import { useContext, useEffect, useRef } from 'react'
import type { WorkspaceAccess, WorkspaceRole } from '../../api/reportMenuApi'
import AppIcon from '../ui/AppIcon'
import { getWorkspaceLinks, roleLabels } from './workspaceNavigation'
import styles from './WorkspaceGuide.module.css'
import { WorkspaceRoleContext } from './workspaceRoleContext'
import { focusLinks } from './focusNavigation'

export const workspaceGuideId = 'p32-workspace-guide'
const guideVersion = 'p32.workspaceGuide.v2'
export type GuideView = 'overview' | 'manual'

type GuideProps = {
  userId: string
  access: WorkspaceAccess | null
  isHome: boolean
  view: GuideView | null
  onViewChange: (view: GuideView | null) => void
}

type GuideStep = readonly [title: string, text: string]

const defaultSteps: readonly GuideStep[] = [
  ['เลือกพื้นที่ทำงาน', 'เปลี่ยนบทบาทได้จากเมนูบัญชีมุมขวาบน แล้วเปิดเมนูงานของพื้นที่นั้น มือถือใช้ปุ่มเมนู'],
  ['ทำตามขั้นตอน', 'อ่านรายละเอียดและเตรียมข้อมูลตามที่หน้างานระบุ'],
  ['ทวนผล', 'ตรวจสถานะหรือเปิดคู่มือเพื่อทบทวนวิธีทำ'],
]

const reportWorkflows: Partial<Record<WorkspaceRole, { href: string; description: string; steps: readonly GuideStep[] }>> = {
  student: {
    href: '/student/reports',
    description: 'ส่งรายงาน ติดตามคำขอ และจัดผลงานของคุณ',
    steps: [
      ['เลือกโครงงาน', 'เปิดเมนูส่งรายงาน แล้วเลือกโครงงานและรอบรายงาน'],
      ['ส่งให้ที่ปรึกษา', 'กรอกความก้าวหน้า แล้วแนบแบบรายงานรวมเป็น PDF'],
      ['ติดตามผล', 'ดูสถานะและข้อเสนอแนะ หากถูกส่งกลับให้ส่งฉบับแก้ไข'],
    ],
  },
  advisor: {
    href: '/advisor/reports',
    description: 'ตรวจรายงาน ให้ข้อเสนอแนะ และรับรองฉบับที่ผ่าน',
    steps: [
      ['เลือกงานรอตรวจ', 'เลือกรอบรายงานและโครงงานที่คุณดูแล'],
      ['ตรวจรายงาน', 'เปิด PDF ต้นฉบับและอ่านสรุปความก้าวหน้า'],
      ['บันทึกผลตรวจ', 'ส่งกลับพร้อมข้อเสนอแนะ หรือแนบ PDF ที่ลงลายเซ็นแล้ว'],
    ],
  },
  course_manager: {
    href: '/course-manager/reports',
    description: 'ตรวจฉบับรับรองและพิจารณางานในรายวิชาที่ดูแล',
    steps: [
      ['เปิดคิวรายงาน', 'เลือกรอบแล้วเปิดรายงานในรายวิชาที่ดูแล'],
      ['ตรวจฉบับรับรอง', 'เปิด PDF ฉบับที่ที่ปรึกษาลงลายเซ็นและแนบแล้ว'],
      ['บันทึกว่าตรวจแล้ว', 'เพิ่มหมายเหตุได้ตามต้องการ แล้วบันทึกผลตรวจ'],
    ],
  },
}

function hasSeenGuide(key: string) {
  try {
    return window.localStorage.getItem(key) === 'seen'
  } catch {
    return false
  }
}

export default function WorkspaceGuide({ userId, access, isHome, view, onViewChange }: GuideProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const seen = useRef(false)
  const openedAutomatically = useRef(false)
  const preference = guideVersion + ':' + userId
  const workspace = useContext(WorkspaceRoleContext)
  const currentRole = workspace?.role ?? (access?.roles.length === 1 ? access.roles[0] : null)
  const links = access ? currentRole ? focusLinks(access, currentRole) : getWorkspaceLinks(access) : []

  useEffect(() => {
    if (!isHome || !access || view || seen.current || hasSeenGuide(preference)) return
    openedAutomatically.current = true
    onViewChange('overview')
  }, [access, isHome, onViewChange, preference, view])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!view || !dialog?.isConnected) return
    if (dialog.open) {
      dialog.scrollTop = 0
      titleRef.current?.focus({ preventScroll: true })
    } else {
      dialog.showModal()
      dialog.scrollTop = 0
    }
  }, [view])

  function closeGuide() {
    dialogRef.current?.close()
  }

  function rememberGuide() {
    seen.current = true
    onViewChange(null)
    try {
      window.localStorage.setItem(preference, 'seen')
    } catch {
      // Keep dismissal in memory while this workspace is open.
    }
    if (openedAutomatically.current) {
      openedAutomatically.current = false
      document.getElementById('workspace-main')?.focus({ preventScroll: true })
    }
  }

  const overview = view === 'overview'
  const title = overview ? 'เริ่มใช้งาน P32' : 'คู่มือการใช้งาน P32'
  const roles = currentRole ? [currentRole] : access?.roles ?? []
  const role = roles.length === 1 ? roles[0] : undefined
  const workflow = role ? reportWorkflows[role] : undefined
  const reportHelp = workflow && links.some(({ href }) => href === workflow.href) ? workflow : undefined
  const steps = reportHelp?.steps ?? defaultSteps

  return (
    <dialog id={workspaceGuideId} ref={dialogRef} className={styles.dialog} aria-labelledby="workspace-guide-title"
      onClose={rememberGuide}>
      {view && (
        <>
          <header className={styles.hero}>
            <h2 id="workspace-guide-title" ref={titleRef} tabIndex={-1}>{title}</h2>
            {roles.length > 0 && (
              <ul className={styles.roles} aria-label="บทบาทของคุณในคู่มือ">
                {roles.map((item) => <li key={item}>{roleLabels[item]}</li>)}
              </ul>
            )}
            {reportHelp && <p>{reportHelp.description}</p>}
            <p>เลือกพื้นที่ทำงานจากเมนูบัญชีมุมขวาบนเพื่อดูเมนูของบทบาทนั้น บนมือถือใช้ปุ่มเมนู แล้วกลับมาเปิดคู่มือนี้ได้ทุกหน้า</p>
            <div className={styles.heroIcons} aria-hidden="true">
              <span><AppIcon name="menu" /></span>
              <span><AppIcon name="reports" /></span>
              <span><AppIcon name="documents" /></span>
            </div>
            <button type="button" className={styles.close} aria-label="ปิดคู่มือ" onClick={closeGuide}>
              <AppIcon name="close" />
            </button>
          </header>

          <div className={styles.body}>
            {links.length > 0 ? (
              <>
                <section aria-labelledby="workspace-guide-steps">
                  <h3 id="workspace-guide-steps">เริ่มใช้งานใน 3 ขั้นตอน</h3>
                  <ol className={styles.steps}>
                    {steps.map(([stepTitle, text], index) => (
                      <li key={stepTitle}>
                        <span className={styles.stepArt} aria-hidden="true" />
                        <div>
                          <span className={styles.stepNumber} aria-hidden="true">0{index + 1}</span>
                          <strong>{stepTitle}</strong>
                          <p>{text}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </section>
                <section className={styles.menuSection} aria-labelledby="workspace-guide-menu">
                  <h3 id="workspace-guide-menu">{overview ? 'เมนูตามบทบาทของคุณ' : 'วิธีใช้เมนูตามบทบาท'}</h3>
                  <ul className={styles.menuGrid}>
                    {links.map(({ href, title: menuTitle, description, guide, icon }, index) => {
                      const label = (
                        <>
                          <span className={styles.icon}><AppIcon name={icon} /></span>
                          <span className={styles.menuCopy}><strong>{menuTitle}</strong><span>{description}</span></span>
                        </>
                      )
                      return (
                        <li key={href}>
                          {overview ? (
                            <Link className={styles.menuCard} href={href} onClick={closeGuide}>{label}</Link>
                          ) : (
                            <details className={styles.task} open={index === 0}>
                              <summary className={styles.menuCard}>{label}</summary>
                              <ol className={styles.taskSteps}>{guide.map((step) => <li key={step}>{step}</li>)}</ol>
                              <Link className={styles.taskLink} href={href} onClick={closeGuide}>ไปที่เมนู {menuTitle}</Link>
                            </details>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                </section>
              </>
            ) : <p className={styles.empty}>บัญชีนี้ยังไม่มีเมนูงานที่เปิดให้ใช้ หากต้องการสิทธิ์เพิ่มเติมให้ติดต่อผู้ดูแลระบบ</p>}
          </div>

          <footer className={styles.footer}>
            {overview && links.length > 0 && (
              <button type="button" className={styles.secondary} onClick={() => onViewChange('manual')}>
                ดูคู่มือตามบทบาท
              </button>
            )}
            <button type="button" className={styles.start} onClick={closeGuide}>
              {overview ? 'เริ่มใช้งาน' : 'กลับไปทำงาน'}
            </button>
          </footer>
        </>
      )}
    </dialog>
  )
}
