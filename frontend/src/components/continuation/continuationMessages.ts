import type { ContinuationStatus } from '../../api/continuationApi'
import { ContinuationError } from '../../api/continuationApi'

export const dateTime = new Intl.DateTimeFormat('th-TH', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok',
})

export function continuationErrorMessage(error: unknown) {
  if (error instanceof ContinuationError) {
    if (error.status === 401) return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
    if (error.status === 403 || error.status === 404) return 'ไม่พบข้อมูลที่คุณมีสิทธิ์เข้าถึง'
    if (error.code === 'CONTINUATION_EXCEPTION_NOT_APPLICABLE') return 'ผลประเมินล่าสุดเข้าเกณฑ์ปกติแล้ว จึงไม่มีข้อยกเว้นให้บันทึก กรุณาโหลดข้อมูลล่าสุด'
    if (error.status === 409) return 'สถานะเปลี่ยนแล้ว กรุณาโหลดข้อมูลล่าสุด'
    if (error.status === 413) return 'ไฟล์ PDF ต้องมีขนาดไม่เกิน 5 MiB'
    if (error.status === 400 || error.status === 415) return 'กรุณาตรวจข้อความและไฟล์ PDF ก่อนบันทึก'
  }
  return 'เชื่อมต่อไม่สำเร็จ กรุณาโหลดข้อมูลล่าสุดก่อนลองอีกครั้ง'
}

export const continuationStatusLabels: Record<ContinuationStatus, string> = {
  submitted: 'รอผู้ดูแลรายวิชาบันทึกผล',
  approved: 'อนุมัติให้ทำโครงงานต่อ',
  changes_requested: 'ส่งกลับให้แก้ไข',
  withdrawal_recommended: 'แนะนำให้ถอนรายวิชา (W)',
}
