// header พื้นฐานทุกคำตอบของ API (PLAN-07)
// SAMEORIGIN/frame-ancestors 'self' ให้หน้าเว็บของระบบฝังตัวอ่าน PDF ผ่าน proxy เดียวกันได้
// ไม่ตั้ง HSTS ที่นี่ เพราะขึ้นกับ HTTPS จริงของเครื่องที่ติดตั้ง (PLAN-44)
export function securityHeaders(request, response, next) {
  response.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'SAMEORIGIN',
    'Content-Security-Policy': "frame-ancestors 'self'",
  })
  next()
}
