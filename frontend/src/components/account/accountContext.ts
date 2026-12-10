import { createContext, useContext } from 'react'
import type { User } from '../../types/auth'

export type AccountChange = Partial<Pick<User, 'displayName' | 'avatarVersion'>>

/** ข้อมูลบัญชีชุดเดียวของ session ปัจจุบัน หัวเว็บ โปรไฟล์ และ Portfolio อ่านจากที่นี่ ไม่เก็บสำเนาของตนเอง */
export const AccountContext = createContext<{ user: User; updateUser: (change: AccountChange) => void } | null>(null)

export function useAccount() {
  const account = useContext(AccountContext)
  if (!account) throw new Error('Account context is required')
  return account
}
