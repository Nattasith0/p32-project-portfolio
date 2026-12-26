import Link from 'next/link'

export const metadata = { title: 'ไม่พบหน้านี้ | P32' }

export default function NotFound() {
  return (
    <section>
      <h1>ไม่พบหน้านี้</h1>
      <p>ลิงก์อาจเปลี่ยนไปหรือพิมพ์ไม่ครบ</p>
      <p><Link href="/">กลับหน้าหลัก</Link></p>
    </section>
  )
}
