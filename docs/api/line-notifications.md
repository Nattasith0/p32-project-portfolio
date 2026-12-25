# แจ้งเตือนทาง LINE

รองรับ CFR-09.02 และช่องทาง LINE ของ CFR-09.01, 09.03–09.21 ตรวจกับ[ตัวจำลอง LINE](../../backend/examples/line-simulator/simulator.mjs) ในเครื่องแล้ว 25 ธันวาคม 2569 **ยังไม่เคยส่งผ่าน LINE จริง**

เหตุการณ์ ผู้รับ การลองใหม่ และเนื้อหาใช้ชุดเดียวกับ[อีเมล](email-notifications.md) ข้อความ LINE สั้นกว่า คือหัวข้อ สิ่งที่ต้องทำ และลิงก์ เปิดหรือปิดแยกจากอีเมล ค่าเริ่มต้นปิด

## การเชื่อมต่อบัญชี

1. ผู้ใช้กด "เชื่อมต่อ LINE" ที่ `/profile` ได้รหัส 8 ตัว ใช้ได้ครั้งเดียวภายใน 10 นาที ขอใหม่แล้วรหัสเดิมใช้ไม่ได้
2. ผู้ใช้ส่งรหัสในแชตของบัญชี LINE โครงงาน LINE เรียก webhook ของระบบ ระบบจึงรู้ว่าบัญชี LINE นั้นเป็นของใคร
3. เชื่อมต่อแล้วเปิดรับทันที เพราะผู้ใช้ขอรหัสเพื่อรับแจ้งเตือน

- ฐานข้อมูลเก็บเฉพาะ hash ของรหัส และเก็บรหัสผู้ใช้ LINE เฉพาะระหว่างที่เชื่อมต่อ ไม่ส่งรหัสผู้ใช้ LINE ออกทาง API
- บัญชี LINE หนึ่งบัญชีเชื่อมกับบัญชี P32 ได้บัญชีเดียว เจ้าของเปลี่ยนไปใช้ LINE อีกบัญชีได้ด้วยรหัสใหม่
- ยกเลิกที่หน้าโปรไฟล์ หรือบล็อกบัญชีโครงงานใน LINE ระบบลบรหัสผู้ใช้ LINE และยกเลิกรายการที่ค้าง

## เส้นทาง

| คำขอ | ผล |
| --- | --- |
| `GET /api/v1/notification-settings` | มี `line: { linked, enabled, mode, account }` เพิ่มจาก `email` |
| `PUT /api/v1/notification-settings/line` | JSON `{ enabled }` ยังไม่เชื่อมต่อตอบ 409 `LINE_NOT_LINKED` |
| `POST /api/v1/notification-settings/line/link-code` | 201 `{ code, expiresAt }` เซิร์ฟเวอร์ยังไม่ตั้งค่า LINE ตอบ 409 `LINE_NOT_AVAILABLE` |
| `DELETE /api/v1/notification-settings/line/link` | ยกเลิกการเชื่อมต่อ คืนค่าเดียวกับ GET |
| `POST /api/v1/line/webhook` | LINE เรียกเอง ไม่มี session ตรวจ `x-line-signature` (HMAC-SHA256) จาก body ดิบก่อนอ่าน ไม่ถูกต้องตอบ 401 |

`mode` เป็น `off`, `simulator` หรือ `on` ไม่ได้ตั้งค่า LINE จะไม่มีเส้นทาง webhook

## การส่ง

- ใช้ตาราง `email_deliveries` ร่วมกับอีเมล แยกด้วยคอลัมน์ `channel` แต่ละช่องทางส่งและลองใหม่แยกกัน
- `retry_key` คงเดิมทุกครั้งที่ลองใหม่ LINE จึงไม่ส่งข้อความเดียวกันซ้ำ ([เอกสาร LINE](https://developers.line.biz/en/docs/messaging-api/retrying-api-request/)) คำตอบ 409 นับว่าส่งแล้ว
- 5xx, 429 และหมดเวลา ลองใหม่ไม่เกิน 3 ครั้ง ส่วน 4xx อื่นหยุดทันทีเพราะลองซ้ำก็ได้ผลเดิม
- โควตาของเดือนหมด LINE จะปฏิเสธข้อความ ยังไม่มีการเตือนผู้ดูแลเรื่องโควตา ดูได้จาก `LINE_429` ใน `email_delivery_attempts`

## ทดลองในเครื่อง

`npm.cmd --prefix backend run demo:start` เปิดตัวจำลองที่ `http://127.0.0.1:5180` ให้เอง มีผู้ใช้ LINE จำลอง 3 คน ข้อความอยู่ในหน่วยความจำและหายเมื่อปิด

## เปิดส่งจริง (ยังไม่ได้ทำ)

ต้องมี LINE Official Account พร้อม Messaging API channel และเว็บแบบ HTTPS ที่ใช้ใบรับรองที่เบราว์เซอร์ทั่วไปเชื่อถือ ([ข้อกำหนด webhook](https://developers.line.biz/en/docs/messaging-api/building-bot/))

1. คัดลอก `backend/.env.line.example` เป็น `backend/.env.line` แล้วเจ้าของกรอกเอง ไฟล์นี้ไม่ขึ้น Git ใช้กับ `npm start` และ `npm run dev` ส่วนฐานสาธิตใช้ตัวจำลองเสมอ
2. ตั้ง Webhook URL เป็น `https://<เว็บจริง>/api/v1/line/webhook` เปิด Use webhook และปิดข้อความตอบกลับอัตโนมัติ
3. ตรวจโควตาข้อความฟรีของแพ็กเกจก่อนเปิดให้ผู้ใช้ทั้งรายวิชา

`P32_LINE_SIMULATOR_ORIGIN` ใช้ได้เฉพาะ `http://127.0.0.1` และห้ามใช้ใน production

migration `1794488400000` ตรวจด้วย `checks/line-notification-http.mjs`, `backend/test/line-client.test.js` และ `backend/test/line.config.test.js`
