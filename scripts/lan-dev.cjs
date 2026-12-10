const os = require('node:os')
const path = require('node:path')
const net = require('node:net')
const fs = require('node:fs')
const { parseEnv } = require('node:util')
const { spawn, spawnSync } = require('node:child_process')
const root = path.resolve(__dirname, '..')
const privateIp = (ip) => {
  const p = ip.split('.').map(Number)
  return net.isIP(ip) === 4 && (p[0] === 10 || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168))
}
const interfaces = Object.entries(os.networkInterfaces()).flatMap(([name, list]) =>
  list.filter(x => x.family === 'IPv4' && !x.internal && privateIp(x.address))
    .map(x => ({ name, address: x.address })))
const preferred = interfaces.filter(x => !/virtual|vethernet|wsl|docker|vpn/i.test(x.name))
const host = process.argv[2] || preferred[0]?.address
if (!privateIp(host || '') || !interfaces.some(x => x.address === host)) {
  console.error('Select a private IPv4 assigned to this computer: npm run dev:lan -- <IP>')
  process.exit(1)
}
const children = []
let stopping = false
function stop(code) {
  if (stopping) return
  stopping = true
  for (const child of children) {
    if (child.exitCode === null) {
      if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true, stdio: 'ignore' })
      else child.kill('SIGTERM')
    }
  }
  process.exit(code)
}
process.on('SIGINT', () => stop(0))
process.on('SIGTERM', () => stop(0))
function portFree(port, address) {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.once('error', () => reject(new Error('Port ' + port + ' is occupied. Stop the existing P32 servers first.')))
    server.listen(port, address, () => server.close(resolve))
  })
}
async function main() {
  await portFree(3001, '127.0.0.1')
  await portFree(5173, host)
  const origin = 'http://' + host + ':5173'
  const env = { ...process.env, NODE_ENV: 'development', P32_WEB_ORIGIN: origin,
    P32_ALLOW_LAN_HTTP: 'true', P32_API_ORIGIN: 'http://127.0.0.1:3001' }
  // Only these three designated demo credentials may be published in LAN demo mode.
  // Keep administrator passwords, database credentials and signing keys out of the frontend.
  delete env.P32_DEMO_ACCOUNTS_JSON
  delete env.P32_ENABLE_DEMO_ACCOUNTS
  const seedFile = path.join(root, 'backend/.env.seed')
  if (fs.existsSync(seedFile)) {
    const seed = parseEnv(fs.readFileSync(seedFile, 'utf8'))
    const definitions = [
      ['student', 'student_demo', 'P32_SEED_STUDENT_PASSWORD'],
      ['advisor', 'advisor_report_demo', 'P32_SEED_ADVISOR_PASSWORD'],
      ['course_manager', 'course_manager_report_demo', 'P32_SEED_COURSE_MANAGER_PASSWORD'],
    ]
    const accounts = definitions.map(([role, username, key]) => ({ role, username, password: seed[key] }))
    if (accounts.every(account => typeof account.password === 'string' && account.password.length >= 15 && account.password !== seed.P32_SEED_ADMIN_PASSWORD)) {
      env.P32_ENABLE_DEMO_ACCOUNTS = 'true'
      env.P32_DEMO_ACCOUNTS_JSON = JSON.stringify(accounts)
    } else console.warn('Demo account panel disabled: incomplete demo seed credentials.')
  }
  for (const [cwd, args] of [
    [path.join(root, 'backend'), ['--env-file=.env', path.join(root, 'backend/src/server.js')]],
    [path.join(root, 'frontend'), [path.join(root, 'frontend/node_modules/next/dist/bin/next'), 'dev', '--hostname', host, '--port', '5173']]
  ]) {
    const child = spawn(process.execPath, args, { cwd, env, windowsHide: true, stdio: 'inherit' })
    children.push(child)
    child.on('error', error => { console.error(error.message); stop(1) })
    child.on('exit', code => { if (!stopping) stop(code || 1) })
  }
  console.log('P32 LAN: ' + origin + ' (use this address on every test device)')
  console.log('Backend remains on 127.0.0.1:3001. Ctrl+C stops this session.')
}
main().catch(error => { console.error(error.message); stop(1) })
