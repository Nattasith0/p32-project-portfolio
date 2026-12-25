// ตัวเริ่มหน้าเว็บ: Next.js ตามปกติ แต่แนบที่อยู่ของผู้ใช้ให้ Backend ก่อนทุกคำขอ
// ใช้: node server.mjs dev|start [--hostname localhost] [--port 5173]
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { appendClientAddress } from './client-address.mjs'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    hostname: { type: 'string', default: 'localhost' },
    port: { type: 'string', default: '5173' },
  },
})
const [mode] = positionals
const { hostname } = values
const port = Number(values.port)
if (!['dev', 'start'].includes(mode) || !Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('ใช้: node server.mjs dev|start [--hostname <ชื่อ>] [--port <พอร์ต>]')
  process.exit(1)
}

// ต้องตั้งก่อนโหลด Next.js; next.config.ts ใช้ P32_WEB_SERVER ตรวจว่าเริ่มผ่านไฟล์นี้
process.env.NODE_ENV = mode === 'dev' ? 'development' : 'production'
process.env.P32_WEB_SERVER = 'true'

let handle
const httpServer = createServer((request, response) => {
  appendClientAddress(request)
  void handle(request, response)
})

try {
  const { default: next } = await import('next')
  const app = next({ dev: mode === 'dev', dir: fileURLToPath(new URL('.', import.meta.url)), hostname, port, httpServer })
  handle = app.getRequestHandler()
  await app.prepare()
  httpServer.on('error', (error) => {
    console.error(error.code === 'EADDRINUSE' ? `พอร์ต ${port} ถูกใช้อยู่ หยุดหน้าเว็บเดิมก่อน` : error.message)
    process.exit(1)
  })
  httpServer.listen(port, hostname, () => console.log(`P32 web is running at http://${hostname}:${port}`))
} catch (error) {
  console.error('P32 web startup failed:', error.message)
  process.exit(1)
}
