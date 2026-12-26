import { createHash, randomBytes } from 'node:crypto'

// กุญแจสุ่ม 256 บิต เดาไม่ได้ จึงเก็บเป็น SHA-256 ได้โดยไม่ต้องใช้การแฮชแบบช้า
const KEY_PATTERN = /^p32_[A-Za-z0-9_-]{43}$/

/** ช่องทางที่แต่ละระบบส่งเข้ามาได้ */
export const PARTNER_INTERFACES = { P1P2: ['IF01'], P31: ['IF02'] }

export const createPartnerKey = () => 'p32_' + randomBytes(32).toString('base64url')
export const isPartnerKey = (value) => typeof value === 'string' && KEY_PATTERN.test(value)
export const hashPartnerKey = (key) => createHash('sha256').update(key).digest()
