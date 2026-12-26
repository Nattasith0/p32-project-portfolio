import { createEmailMessage, createLineMessage } from './notification-messages.js'

const BATCH = 5

// เก็บเฉพาะรหัส เพราะข้อความผิดพลาดของบริการส่งมักมีที่อยู่ผู้รับ
export function describeDeliveryError(error) {
  const code = /^[A-Za-z0-9_]{1,40}$/.test(error?.code ?? '') ? error.code : 'UNKNOWN'
  return Number.isInteger(error?.responseCode) ? `${code}_${error.responseCode}` : code
}

function createDeliveryWorker({ channel, deliver, repository, intervalMs = 15000, logger = console }) {
  let timer = null
  let stopped = true

  async function runOnce() {
    for (;;) {
      const items = await repository.claim(channel, BATCH)
      if (!items.length) return
      for (const item of items) {
        const { deliveryId, attempt } = item
        let failure = null
        let permanent = false
        try {
          await deliver(item)
        } catch (error) {
          failure = describeDeliveryError(error)
          permanent = error?.permanent === true
          logger.error(`P32 ${channel} delivery failed`, { delivery_id: deliveryId, attempt, code: failure })
        }
        await repository.record(deliveryId, attempt, failure, permanent)
      }
    }
  }

  function schedule() {
    if (stopped) return
    timer = setTimeout(async () => {
      try {
        await runOnce()
      } catch (error) {
        // ฐานข้อมูลขัดข้องชั่วคราวต้องไม่ทำให้เซิร์ฟเวอร์หยุด รอบถัดไปลองใหม่
        logger.error(`P32 ${channel} worker failed`, { code: describeDeliveryError(error) })
      }
      schedule()
    }, intervalMs)
    timer.unref()
  }

  return {
    runOnce,
    start() { if (stopped) { stopped = false; schedule() } },
    stop() { stopped = true; clearTimeout(timer) },
  }
}

export const createEmailWorker = ({ sendMail, webOrigin, ...options }) => createDeliveryWorker({
  ...options, channel: 'email', deliver: ({ to, topic, role }) => sendMail({ to, ...createEmailMessage(topic, role, webOrigin) }),
})

// CFR-09.02: retryKey คงเดิมทุกครั้งที่ลองใหม่ LINE จึงไม่ส่งข้อความเดียวกันซ้ำ
export const createLineWorker = ({ lineClient, webOrigin, ...options }) => createDeliveryWorker({
  ...options, channel: 'line', deliver: ({ to, topic, role, retryKey }) => lineClient.push({ to, retryKey, text: createLineMessage(topic, role, webOrigin) }),
})
