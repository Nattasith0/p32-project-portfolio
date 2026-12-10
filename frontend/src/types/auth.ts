/** ข้อมูลบัญชีที่ UI ใช้ได้ ไม่รวมรหัสผ่านหรือสิทธิ์จาก client */
export type User = {
  userId: string
  username: string
  displayName: string
  /** เวอร์ชันรูปโปรไฟล์จากบัญชีเดียวกัน null = ใช้ตัวย่อชื่อ; ไม่มีค่า = Backend ยังไม่เปิดโปรไฟล์ */
  avatarVersion?: number | null
}

export type LoginInput = { username: string; password: string }

/** เมื่อ authenticated ต้องมี user เสมอ; สถานะอื่นต้องไม่มี user */
export type SessionState =
  | { status: 'authenticated'; user: User }
  | { status: 'loading'; user: null }
  | { status: 'unauthenticated'; user: null }
  | { status: 'error'; user: null }
