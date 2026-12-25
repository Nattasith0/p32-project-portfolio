// ตัวจำลอง LINE สำหรับทดลองในเครื่อง ไม่ติดต่อ LINE จริงและไม่เก็บข้อมูลลงดิสก์
// รับ push/reply แบบเดียวกับ Messaging API และส่ง webhook ที่ลงลายเซ็นกลับไปที่ Backend
import { createHmac, randomBytes, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'

export const PEOPLE = [1, 2, 3].map((number) => ({ id: 'U' + String(number).repeat(32), name: `ผู้ใช้ LINE จำลอง ${number}` }))

export function createLineSimulator({ channelSecret, accessToken, webhookUrl }) {
  const chats = new Map(PEOPLE.map(({ id }) => [id, { blocked: false, messages: [] }]))
  const replyTokens = new Map()
  const accepted = new Set()
  // ทดสอบบริการล่ม: ตั้งเป็นรหัสสถานะที่ต้องการให้ push ตอบ
  const control = { pushStatus: null }

  const note = (userId, from, text) => chats.get(userId).messages.push({ from, text, at: new Date().toISOString() })

  async function sendEvent(userId, event) {
    const body = JSON.stringify({ destination: 'simulator', events: [{
      mode: 'active', timestamp: Date.now(), webhookEventId: randomUUID(), deliveryContext: { isRedelivery: false },
      source: { type: 'user', userId }, ...event,
    }] })
    const response = await fetch(webhookUrl, {
      method: 'POST', signal: AbortSignal.timeout(10000), body,
      headers: { 'Content-Type': 'application/json', 'x-line-signature': createHmac('sha256', channelSecret).update(body).digest('base64') },
    })
    await response.body?.cancel()
    return response.status
  }

  function newReplyToken(userId) {
    const token = randomBytes(16).toString('hex')
    replyTokens.set(token, userId)
    return token
  }

  async function say(userId, text) {
    note(userId, 'me', text)
    return sendEvent(userId, { type: 'message', replyToken: newReplyToken(userId), message: { id: randomUUID(), type: 'text', text } })
  }

  async function setBlocked(userId, blocked) {
    chats.get(userId).blocked = blocked
    return sendEvent(userId, blocked ? { type: 'unfollow' } : { type: 'follow', replyToken: newReplyToken(userId) })
  }

  const readTexts = (body) => Array.isArray(body.messages) && body.messages.length >= 1 && body.messages.length <= 5 &&
    body.messages.every((message) => message?.type === 'text' && typeof message.text === 'string' && message.text.length >= 1 && message.text.length <= 5000)
    ? body.messages.map((message) => message.text) : null

  // คืนรหัสสถานะตามเอกสาร Messaging API
  function api(path, headers, body) {
    if (headers.authorization !== `Bearer ${accessToken}`) return 401
    const texts = readTexts(body)
    if (path === '/v2/bot/message/push') {
      if (control.pushStatus) return control.pushStatus
      const key = headers['x-line-retry-key']
      if (key && accepted.has(key)) return 409
      const chat = chats.get(body.to)
      if (!texts || !chat) return 400
      if (key) accepted.add(key)
      // ผู้ใช้ที่บล็อกไว้ LINE ตอบ 200 แต่ข้อความไม่ถึง
      if (!chat.blocked) texts.forEach((text) => note(body.to, 'p32', text))
      return 200
    }
    if (path === '/v2/bot/message/reply') {
      const userId = replyTokens.get(body.replyToken)
      if (!texts || !userId || headers['x-line-retry-key']) return 400
      replyTokens.delete(body.replyToken)
      texts.forEach((text) => note(userId, 'p32', text))
      return 200
    }
    return 404
  }

  const server = createServer(async (request, response) => {
    const send = (status, value) => response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(value))
    try {
      const { pathname, searchParams } = new URL(request.url, 'http://simulator')
      if (request.method === 'GET' && pathname === '/') {
        const page = await readFile(new URL('./chat.html', import.meta.url))
        return response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }).end(page)
      }
      if (request.method === 'GET' && pathname === '/chat') {
        const chat = chats.get(searchParams.get('user'))
        return chat ? send(200, { people: PEOPLE, ...chat }) : send(404, {})
      }
      if (request.method !== 'POST') return send(404, {})
      let text = ''
      for await (const chunk of request) {
        text += chunk
        if (text.length > 100000) return send(413, {})
      }
      const body = JSON.parse(text)
      if (pathname.startsWith('/v2/')) return send(api(pathname, request.headers, body), {})
      if (!chats.has(body.user)) return send(400, {})
      if (pathname === '/chat/say' && typeof body.text === 'string' && body.text.trim()) return send(200, { webhook: await say(body.user, body.text.trim().slice(0, 5000)) })
      if (pathname === '/chat/blocked' && typeof body.blocked === 'boolean') return send(200, { webhook: await setBlocked(body.user, body.blocked) })
      return send(400, {})
    } catch {
      return send(502, {})
    }
  })

  return {
    say, setBlocked, sendEvent, control,
    messages: (userId) => chats.get(userId).messages.filter((message) => message.from === 'p32').map((message) => message.text),
    async listen(port = 0) {
      server.listen(port, '127.0.0.1')
      await once(server, 'listening')
      // ไม่รั้งโปรแกรมที่เรียกใช้ไว้ เมื่อส่วนอื่นเริ่มไม่สำเร็จหรือปิดไปแล้ว
      server.unref()
      return `http://127.0.0.1:${server.address().port}`
    },
    close: () => { server.closeAllConnections(); server.close() },
  }
}
