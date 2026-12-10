// ข้อความ 401 ของ client API ขึ้นต้นเหมือนกัน ใช้ตัดสินว่าจะแสดงลิงก์เข้าสู่ระบบหรือไม่
export function isSessionExpiredMessage(message: string) {
  return message.startsWith('เซสชันหมดอายุ')
}
