import type { Metadata } from 'next'
import SystemLogs from '../../../components/admin/SystemLogs'

export const metadata: Metadata = { title: 'บันทึกตรวจสอบระบบ | P32' }

export default function SystemLogsPage() {
  return <SystemLogs />
}
