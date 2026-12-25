// CFR-04.11: Next.js ไม่ส่งที่อยู่ของผู้ใช้ต่อให้ Backend เอง
// ต่อท้ายเสมอ Backend อ่านจากท้าย ค่าที่ผู้ใช้ปลอมมาจึงอยู่ด้านหน้าและไม่ถูกใช้
export function appendClientAddress(request) {
  const address = (request.socket.remoteAddress ?? '').replace(/^::ffff:(?=\d+\.)/i, '')
  const received = request.headers['x-forwarded-for']
  request.headers['x-forwarded-for'] = received ? `${received}, ${address}` : address
}
