const ADDRESS = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/
const HOST = /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/

// คืน null เมื่อไม่ได้ตั้งค่า ระบบส่วนอื่นยังทำงานได้และไม่มีการส่งอีเมล
// นอก production ส่งเข้ากล่องทดลองกล่องเดียวเสมอ เพื่อไม่ให้อีเมลหลุดไปหาคนจริงในฐานพัฒนา
export function readMailConfig(env, environment) {
  const read = (name) => (env[name] ?? '').trim()
  const user = read('P32_MAIL_USER')
  // Google แสดงรหัสเป็นกลุ่มละ 4 ตัวคั่นด้วยช่องว่าง
  const password = read('P32_MAIL_APP_PASSWORD').replace(/\s+/g, '')
  const testRecipient = read('P32_MAIL_TEST_RECIPIENT')
  if (!user && !password) return null

  if (!ADDRESS.test(user)) throw new TypeError('P32_MAIL_USER must be an email address')
  if (!password) throw new TypeError('P32_MAIL_APP_PASSWORD is required when P32_MAIL_USER is set')
  if (testRecipient && !ADDRESS.test(testRecipient)) throw new TypeError('P32_MAIL_TEST_RECIPIENT must be an email address')
  if (environment !== 'production' && !testRecipient) {
    throw new TypeError('P32_MAIL_TEST_RECIPIENT is required outside production')
  }
  const host = read('P32_MAIL_HOST') || 'smtp.gmail.com'
  if (!HOST.test(host)) throw new TypeError('P32_MAIL_HOST must be a host name')
  return { host, user, password, testRecipient: testRecipient || null }
}
