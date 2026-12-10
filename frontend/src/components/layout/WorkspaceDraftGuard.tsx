'use client'

import { useCallback, useEffect, useRef, type ReactNode } from 'react'
import { WorkspaceDraftContext } from './workspaceDraftContext'

// Keep a ref rather than rerendering the shell for every keystroke. Drafts never leave the page.
export default function WorkspaceDraftGuard({ children, captureForms = true, resetKey }: { children: ReactNode; captureForms?: boolean; resetKey?: string }) {
  const dirty = useRef(false)
  // เปลี่ยนเส้นทางแล้วฟอร์มของหน้าก่อนไม่อยู่ จึงเริ่มสถานะใหม่โดยไม่ต้องสร้างโครงหน้าใหม่
  useEffect(() => { dirty.current = false }, [resetKey])
  const setDirty = useCallback((value: boolean) => { dirty.current = value }, [])
  const clear = useCallback(() => { dirty.current = false }, [])
  const confirmDiscard = useCallback(() => {
    if (!dirty.current) return true
    if (!window.confirm('มีข้อมูลที่ยังไม่ได้บันทึก ต้องการออกจากรายการนี้และทิ้งข้อมูลหรือไม่?')) return false
    clear()
    return true
  }, [clear])

  useEffect(() => {
    function beforeUnload(event: BeforeUnloadEvent) {
      if (!dirty.current) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', beforeUnload)
    return () => window.removeEventListener('beforeunload', beforeUnload)
  }, [])

  return (
    <WorkspaceDraftContext.Provider value={{ confirmDiscard, clear, setDirty }}>
      <div onInputCapture={(event) => {
        if (captureForms && (event.target as HTMLElement).closest('form')) dirty.current = true
      }} onChangeCapture={(event) => {
        if (captureForms && (event.target as HTMLElement).closest('form')) dirty.current = true
      }} onClickCapture={(event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
        const link = (event.target as HTMLElement).closest('a')
        if (!link || link.target === '_blank' || link.hasAttribute('download')) return
        const url = new URL(link.href, window.location.href)
        if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return
        if (!confirmDiscard()) { event.preventDefault(); event.stopPropagation() }
      }}>
        {children}
      </div>
    </WorkspaceDraftContext.Provider>
  )
}
