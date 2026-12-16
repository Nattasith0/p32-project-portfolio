// ขนาดเดียวกับ MAX_REPORT_PDF_BYTES ฝั่ง Backend (ตัวตัดสินจริงยังอยู่ที่ Backend)
export const MAX_PDF_BYTES = 5 * 1024 * 1024

export function tooLargePdf(file: { size: number } | undefined, accept: string): boolean {
  return accept.includes('pdf') && file !== undefined && file.size > MAX_PDF_BYTES
}
