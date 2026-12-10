export const MAX_REPORT_PDF_BYTES = 5 * 1024 * 1024

export function getReportPdfInputError(file: File | null) {
  if (!file || file.size < 9 || !/\.pdf$/i.test(file.name) ||
      (file.type !== '' && file.type !== 'application/pdf')) return 'กรุณาเลือกไฟล์ PDF'
  if (file.size > MAX_REPORT_PDF_BYTES) return 'ไฟล์ PDF ต้องมีขนาดไม่เกิน 5 MiB'
  return null
}

// ขนาดไฟล์ PDF ที่ฐานข้อมูลยอมเก็บ ใช้ตรวจ metadata จาก API ก่อนแสดงปุ่ม
export function isPdfSize(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 9 && value <= MAX_REPORT_PDF_BYTES
}

// ตรวจคำตอบดาวน์โหลด PDF ส่วนตัวก่อนส่งให้ผู้ใช้บันทึก ผู้เรียกตรวจรหัส 200 และแปลง error ตามโมดูลเอง
export async function readPdfResponse(response: Response, signal?: AbortSignal) {
  if (response.headers.get('content-type')?.split(';')[0].trim() !== 'application/pdf') {
    throw new TypeError('Invalid PDF response')
  }
  const blob = await response.blob()
  signal?.throwIfAborted()
  if (!isPdfSize(blob.size) || !/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(await blob.slice(0, 9).text())) {
    throw new TypeError('Invalid PDF response')
  }
  signal?.throwIfAborted()
  return blob
}
