import type { NextConfig } from 'next'
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_SERVER } from 'next/constants.js'

// ค่าฝั่ง server เท่านั้น ห้ามเปลี่ยนเป็น NEXT_PUBLIC_* หรือใส่กุญแจ Backend
const apiOrigin = process.env.P32_API_ORIGIN ?? 'http://127.0.0.1:3003'
const target = new URL(apiOrigin)
if (!['http:', 'https:'].includes(target.protocol) || target.origin !== apiOrigin) {
  throw new Error('P32_API_ORIGIN must be a canonical HTTP(S) origin')
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  experimental: {
    // คำขอสอบมี PDF ได้ 3 ไฟล์ ไฟล์ละ 5 MiB และมีข้อมูล multipart เพิ่มเติม
    proxyClientMaxBodySize: 16 * 1024 * 1024,
  },
  async headers() {
    // PLAN-07: header พื้นฐานของหน้าเว็บ ไม่ตั้ง HSTS/CSP เต็มรูปแบบจนกว่าจะรู้ HTTPS จริงและทำ nonce (PLAN-44)
    return [{
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ],
    }]
  },
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiOrigin}/api/:path*` }]
  },
}

export default function config(phase: string): NextConfig {
  // CFR-04.11: ถ้าเริ่มด้วย next dev/start ตรงๆ ผู้ใช้จะปลอม X-Forwarded-For เพื่อเลี่ยงโควตาเข้าสู่ระบบได้
  if ([PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_SERVER].includes(phase as never) && process.env.P32_WEB_SERVER !== 'true') {
    throw new Error('เริ่มหน้าเว็บด้วย npm run dev หรือ npm run start (server.mjs) เท่านั้น')
  }
  return nextConfig
}
