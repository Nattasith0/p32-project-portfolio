const LINE_API = 'https://api.line.me'

function loopbackOrigin(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' && url.hostname === '127.0.0.1' && url.origin === value ? value : null
  } catch {
    return null
  }
}

// คืน null เมื่อไม่ได้ตั้งค่า ระบบส่วนอื่นยังทำงานได้และไม่มีการส่ง LINE
// ตัวจำลองใช้ได้เฉพาะในเครื่อง ข้อความจึงไม่หลุดไปที่อื่นแม้ตั้งค่าผิด
export function readLineConfig(env, environment) {
  const read = (name) => (env[name] ?? '').trim()
  const channelSecret = read('P32_LINE_CHANNEL_SECRET')
  const accessToken = read('P32_LINE_CHANNEL_ACCESS_TOKEN')
  const accountId = read('P32_LINE_OFFICIAL_ACCOUNT_ID')
  const simulator = read('P32_LINE_SIMULATOR_ORIGIN')
  if (!channelSecret && !accessToken && !accountId && !simulator) return null

  if (!/^[0-9a-f]{32}$/.test(channelSecret)) throw new TypeError('P32_LINE_CHANNEL_SECRET must be the 32-character channel secret')
  if (!/^[\x21-\x7E]+$/.test(accessToken)) throw new TypeError('P32_LINE_CHANNEL_ACCESS_TOKEN is required')
  if (simulator) {
    if (environment === 'production' || !loopbackOrigin(simulator)) {
      throw new TypeError('P32_LINE_SIMULATOR_ORIGIN must be http://127.0.0.1 with a port, outside production')
    }
    return { mode: 'simulator', apiOrigin: simulator, channelSecret, accessToken, account: { id: 'ตัวจำลอง LINE', url: simulator + '/' } }
  }
  if (!/^@[a-z0-9._-]{1,30}$/.test(accountId)) throw new TypeError('P32_LINE_OFFICIAL_ACCOUNT_ID must start with @')
  return {
    mode: 'on', apiOrigin: LINE_API, channelSecret, accessToken,
    account: { id: accountId, url: `https://line.me/R/ti/p/${encodeURIComponent(accountId)}` },
  }
}
