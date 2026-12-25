// ลองใหม่เฉพาะที่ LINE แนะนำ: 5xx, หมดเวลา และ 429 ส่วน 4xx อื่นลองซ้ำก็ได้ผลเดิม
// https://developers.line.biz/en/docs/messaging-api/retrying-api-request/
class LineError extends Error {
  constructor(code, permanent = false) {
    super('LINE request failed')
    this.code = code
    this.permanent = permanent
  }
}

export function createLineClient({ apiOrigin, accessToken, timeoutMs = 10000 }) {
  async function send(path, body, headers = {}) {
    let response
    try {
      response = await fetch(apiOrigin + path, {
        method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(timeoutMs),
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}`, ...headers },
        body: JSON.stringify(body),
      })
      // ไม่อ่านคำตอบ เพราะอาจมีรหัสผู้ใช้ LINE ปนอยู่
      await response.body?.cancel()
    } catch (error) {
      throw new LineError(error?.name === 'TimeoutError' ? 'LINE_TIMEOUT' : 'LINE_UNREACHABLE')
    }
    return response.status
  }
  const message = (text) => [{ type: 'text', text }]
  const check = (status) => {
    if (status < 200 || status > 299) throw new LineError(`LINE_${status}`, status < 500 && status !== 429)
  }

  return {
    // 409 คือ LINE รับข้อความที่ใช้ retryKey นี้ไปแล้ว
    async push({ to, text, retryKey }) {
      const status = await send('/v2/bot/message/push', { to, messages: message(text) }, { 'X-Line-Retry-Key': retryKey })
      if (status !== 409) check(status)
    },
    async reply({ replyToken, text }) {
      check(await send('/v2/bot/message/reply', { replyToken, messages: message(text) }))
    },
  }
}
