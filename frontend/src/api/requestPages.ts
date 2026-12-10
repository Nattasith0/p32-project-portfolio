// ใช้ร่วมกันในรายการคำขอและตัวเลือกโครงงานของหน้ารวมเอกสาร ซึ่งแบ่งหน้าละ 20 รายการด้วย cursor
const PAGE_SIZE = 20

export type RequestPage<Item> = { requests: Item[]; nextCursor: string | null }

// สิทธิ์อาจเปลี่ยนหลังโหลดหน้าแรก จึงขอทุกหน้าที่แสดงอยู่ใหม่พร้อมหน้าถัดไป ให้ server ตัดรายการที่ไม่มีสิทธิ์แล้วออก
// คืน null เมื่อหน้าหลังว่างระหว่างอ่าน (ขอบเขตเปลี่ยนกลางทาง) ผู้เรียกควรเริ่มโหลดใหม่ ข้อผิดพลาดส่งต่อให้ผู้เรียก
export async function reloadThroughNextPage<Item>(
  shownCount: number, loadPage: (after: string | null) => Promise<RequestPage<Item>>,
): Promise<RequestPage<Item> | null> {
  const pageCount = Math.ceil(shownCount / PAGE_SIZE) + 1
  const requests: Item[] = []
  let after: string | null = null
  for (let index = 0; index < pageCount; index += 1) {
    const page: RequestPage<Item> = await loadPage(after)
    if (index > 0 && page.requests.length === 0) return null
    requests.push(...page.requests)
    after = page.nextCursor
    if (after === null) break
  }
  return { requests, nextCursor: after }
}
