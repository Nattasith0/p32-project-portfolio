import nodemailer from 'nodemailer'

const SENDER_NAME = 'ระบบติดตามโครงงานนักศึกษา P32'

// connection ใช้เฉพาะชุดทดสอบที่ต่อเซิร์ฟเวอร์จำลองในเครื่อง ค่าปกติเข้ารหัสตั้งแต่เริ่มเชื่อมต่อ
export function createMailSender({ host, user, password, testRecipient }, connection = { port: 465, secure: true }) {
  const transport = nodemailer.createTransport({
    host, ...connection, auth: { user, pass: password },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
    disableFileAccess: true, disableUrlAccess: true,
  })
  return async function sendMail({ to, subject, text }) {
    await transport.sendMail({ from: { name: SENDER_NAME, address: user }, to: testRecipient ?? to, subject, text })
  }
}
