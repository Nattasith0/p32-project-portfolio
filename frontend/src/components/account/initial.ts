/** ตัวอักษรแรกของชื่อ (นับเป็น grapheme เพื่อไม่ตัดสระ/วรรณยุกต์ครึ่งตัว) ใช้เมื่อบัญชีไม่มีรูปหรือโหลดรูปไม่สำเร็จ */
export function initialOf(name: string) {
  const text = name.trim()
  if (!text) return '?'
  if (typeof Intl.Segmenter === 'function') {
    const first = new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(text)[Symbol.iterator]().next().value
    if (first) return first.segment
  }
  return Array.from(text)[0]
}
