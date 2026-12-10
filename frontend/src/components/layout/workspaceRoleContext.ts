import { createContext } from 'react'
import type { WorkspaceRole } from '../../api/reportMenuApi'

// Presentation only. Every API request still checks the account's current server permissions.
export const WorkspaceRoleContext = createContext<{
  role: WorkspaceRole | null
  setRole: (role: WorkspaceRole) => void
  // โหลดสิทธิ์เมนูไม่สำเร็จ หน้าที่รอสิทธิ์จึงไม่ควรค้างข้อความกำลังตรวจ
  accessFailed: boolean
} | null>(null)
