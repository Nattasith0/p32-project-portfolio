import { isSessionExpiredMessage } from '../../api/sessionExpiry'

export default function SessionExpiredLink({ message }: { message: string }) {
  // ใช้ <a> เพื่อโหลดหน้าใหม่และอ่าน session ปัจจุบันจาก server
  return isSessionExpiredMessage(message) ? <p><a href="/">เข้าสู่ระบบอีกครั้ง</a></p> : null
}
