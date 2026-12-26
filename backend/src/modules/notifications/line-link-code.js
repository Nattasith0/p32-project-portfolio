import { createHash, randomInt } from 'node:crypto'

// ตัดตัวที่อ่านสับสนออก (0 O 1 I) เหลือ 32 ตัว ยาว 8 ตัว เดาไม่ทันภายใน 10 นาทีที่รหัสใช้ได้
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const hash = (code) => createHash('sha256').update(code).digest()

// ฐานข้อมูลเก็บเฉพาะ hash ตัวรหัสแสดงให้เจ้าของเห็นครั้งเดียว
export function createLinkCode() {
  const code = Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
  return { code: `${code.slice(0, 4)}-${code.slice(4)}`, codeHash: hash(code) }
}

// คืน null เมื่อข้อความไม่ได้มีรูปแบบเป็นรหัส
export function readLinkCode(text) {
  const code = String(text).toUpperCase().replace(/[\s-]/g, '')
  return code.length === 8 && [...code].every((letter) => ALPHABET.includes(letter)) ? hash(code) : null
}
