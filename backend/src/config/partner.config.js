// คืน null เมื่อไม่ได้ตั้งค่า หน้าเว็บยังเตรียมแพ็กและดาวน์โหลดไฟล์ได้ แต่ส่งผ่าน API ไม่ได้
// CFR-01.04: กุญแจอยู่ใน Backend เท่านั้น ข้อความผิดพลาดจึงไม่แสดงค่าที่ตั้งไว้
export function readPartnerConfig(env, environment) {
  const read = (name) => (env[name] ?? '').trim()
  const origin = read('P32_P1P2_API_ORIGIN')
  const apiKey = read('P32_P1P2_API_KEY')
  if (!origin && !apiKey) return null

  let url
  try { url = new URL(origin) } catch { throw new TypeError('P32_P1P2_API_ORIGIN must be an origin such as https://p1p2.example') }
  const local = url.protocol === 'http:' && url.hostname === '127.0.0.1' && environment !== 'production'
  if (url.origin !== origin || (url.protocol !== 'https:' && !local)) {
    throw new TypeError('P32_P1P2_API_ORIGIN must use https, or http://127.0.0.1 with a port outside production')
  }
  if (!/^[\x21-\x7E]{16,200}$/.test(apiKey)) throw new TypeError('P32_P1P2_API_KEY must be 16-200 characters without spaces')
  return { mode: local ? 'local' : 'on', origin, apiKey }
}
