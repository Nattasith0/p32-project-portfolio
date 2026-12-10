// วันที่จากแบบฟอร์มรูปแบบ YYYY-MM-DD (ค.ศ. 2000–2100) ที่มีอยู่จริงในปฏิทิน คืน null เมื่อใช้ไม่ได้
// ช่วงปีกันการกรอกปี พ.ศ. ลงในช่องปี ค.ศ.
export function readCalendarDate(value) {
  if (typeof value !== 'string' || !/^(20\d\d|2100)-\d\d-\d\d$/.test(value)) return null
  const date = new Date(value + 'T00:00:00Z')
  return !Number.isNaN(date.valueOf()) && date.toISOString().startsWith(value) ? value : null
}
