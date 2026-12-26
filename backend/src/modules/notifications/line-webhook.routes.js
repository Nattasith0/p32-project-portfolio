import { createHmac, timingSafeEqual } from 'node:crypto'
import express, { Router } from 'express'
import { sendError } from '../courses/course-http.js'
import { describeDeliveryError } from './delivery-worker.js'
import { readLinkCode } from './line-link-code.js'

const LINE_USER = /^U[0-9a-f]{32}$/

// ลายเซ็นคำนวณจาก body ดิบด้วย channel secret จึงต้องตรวจก่อนแปลง JSON
// https://developers.line.biz/en/docs/messaging-api/verify-webhook-signature/
function signed(body, signature, channelSecret) {
  const expected = createHmac('sha256', channelSecret).update(body).digest()
  const actual = Buffer.from(typeof signature === 'string' ? signature : '', 'base64')
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

// CFR-09.02: LINE เรียกเส้นทางนี้เอง ไม่มี session จึงใช้ลายเซ็นแทน Origin และ CSRF
export function createLineWebhookRouter({ repository, lineClient, channelSecret, webOrigin, logger = console }) {
  const router = Router()
  const profile = `${webOrigin}/profile`
  const answers = {
    linked: `เชื่อมต่อแล้ว ท่านจะได้รับการแจ้งเตือนจากระบบ P32 ทาง LINE\nปิดรับหรือยกเลิกการเชื่อมต่อ: ${profile}`,
    in_use: `บัญชี LINE นี้เชื่อมต่อกับบัญชีอื่นในระบบแล้ว กรุณายกเลิกการเชื่อมต่อที่บัญชีนั้นก่อน\n${profile}`,
    invalid: `รหัสไม่ถูกต้องหรือหมดอายุ กรุณาขอรหัสใหม่ที่หน้าโปรไฟล์\n${profile}`,
    help: `กรุณาขอรหัสเชื่อมต่อที่หน้าโปรไฟล์ แล้วส่งรหัสนั้นในแชตนี้\n${profile}`,
  }

  async function handle(event) {
    const lineUserId = event?.source?.type === 'user' ? event.source.userId : undefined
    if (event?.mode !== 'active' || typeof lineUserId !== 'string' || !LINE_USER.test(lineUserId)) return null
    // บล็อกบัญชีแล้วส่งไม่ถึงอีก จึงลบรหัสผู้ใช้ LINE ทิ้ง ใช้เวลาของเหตุการณ์กันของเก่าที่ LINE ส่งซ้ำ
    if (event.type === 'unfollow') {
      if (Number.isSafeInteger(event.timestamp)) await repository.forgetLineUser(lineUserId, new Date(event.timestamp))
      return null
    }
    if (event.type === 'follow') return answers.help
    if (event.type !== 'message' || event.message?.type !== 'text') return null
    const codeHash = readLinkCode(event.message.text)
    return answers[codeHash ? await repository.confirmLineCode(codeHash, lineUserId) : 'help']
  }

  router.post('/webhook', express.raw({ type: () => true, limit: '1mb', inflate: false }), async (request, response) => {
    response.set('Cache-Control', 'no-store')
    const body = Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0)
    if (!signed(body, request.get('x-line-signature'), channelSecret)) {
      return sendError(request, response, 401, 'LINE_SIGNATURE_INVALID', 'ลายเซ็นของคำขอไม่ถูกต้อง')
    }
    let events
    try { events = JSON.parse(body.toString('utf8'))?.events } catch { events = undefined }
    if (!Array.isArray(events)) return sendError(request, response, 400, 'INVALID_LINE_WEBHOOK', 'ข้อมูลจาก LINE ไม่ถูกต้อง')

    const replies = []
    for (const event of events) {
      const text = await handle(event)
      if (text && typeof event.replyToken === 'string') replies.push({ replyToken: event.replyToken, text })
    }
    response.json({})
    // ตอบแชตหลังตอบ webhook เพราะ LINE ต้องการคำตอบเร็ว ตอบไม่สำเร็จก็ไม่กระทบการเชื่อมต่อที่บันทึกแล้ว
    for (const reply of replies) {
      lineClient.reply(reply).catch((error) => logger.error('P32 line reply failed', { code: describeDeliveryError(error) }))
    }
    return undefined
  })
  return router
}
