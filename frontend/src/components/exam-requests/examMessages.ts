// ข้อความและรูปแบบเวลาที่ใช้ร่วมกันในหน้าคำขอสอบของทั้งสามบทบาท
import { ExamRequestError, ExamRequestInputError } from '../../api/examRequestApi'

export const examDateTime = new Intl.DateTimeFormat('th-TH', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok',
})

export function examErrorMessage(error: unknown) {
  if (error instanceof ExamRequestInputError) return error.message
  if (error instanceof ExamRequestError) {
    if (error.status === 401) return 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
    if (error.status === 403 || error.status === 404) return 'ไม่พบข้อมูลที่คุณมีสิทธิ์เข้าถึง'
    if (error.code === 'SIGNED_DOCUMENT_ALREADY_USED') {
      return 'PDF นี้ใช้รับรองคำขอฉบับอื่นของโครงงานแล้ว กรุณาแนบเอกสารที่ลงนามสำหรับฉบับนี้'
    }
    if (error.code === 'EXAM_SIMILARITY_REQUIRED') {
      return 'กรุณาบันทึกผลและหลักฐานตรวจความซ้ำจากภายนอกของร่างเล่มฉบับนี้ก่อนบันทึกมีสิทธิ์สอบ'
    }
    if (error.status === 409) return 'สถานะคำขอเปลี่ยนแล้ว กรุณาโหลดข้อมูลล่าสุด'
    if (error.status === 413) return 'ไฟล์ PDF ต้องมีขนาดไม่เกิน 5 MiB ต่อไฟล์'
    if (error.status === 400 || error.status === 415) return 'กรุณาตรวจข้อมูลและไฟล์ PDF ที่กำหนด'
  }
  return 'เชื่อมต่อไม่สำเร็จ กรุณาโหลดข้อมูลล่าสุดก่อนลองอีกครั้ง'
}
