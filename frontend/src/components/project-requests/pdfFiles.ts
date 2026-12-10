// ตัวช่วยฝั่งหน้าจอสำหรับไฟล์ PDF ส่วนตัวที่ดาวน์โหลดผ่าน fetch แล้ว ใช้ร่วมในหน้ารายงานและหน้าคำขอ

const sizeNumber = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 1 })

export function formatPdfSize(bytes: number) {
  if (bytes < 1024) return sizeNumber.format(bytes) + ' ไบต์'
  if (bytes < 1024 * 1024) return sizeNumber.format(bytes / 1024) + ' KiB'
  return sizeNumber.format(bytes / (1024 * 1024)) + ' MiB'
}

// สั่งบันทึกไฟล์ด้วยชื่อที่แยกฉบับได้ แล้วคืนหน่วยความจำหลังเบราว์เซอร์เริ่มดาวน์โหลด
export function savePdfFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
