// ช่องของที่ปรึกษาในแบบ ENG.P.01 และ ENG.P.03 ทุกค่าเป็นสัดส่วน 0–1 ของหน้า วัดจากแบบที่รายวิชาแจก
// ตำแหน่งคือมุมซ้ายบนของช่อง

// ช่องความเห็นมีสองบรรทัด ช่องผลประเมินคือแถวกล่องกาถูก และช่องวันที่คือ วัน เดือน ปี ในบรรทัดเดียว
export const FIELD_SIZES = {
  comment: { width: 0.745, height: 0.0498 },
  evaluation: { width: 0.384, height: 0.0135 },
  date: { width: 0.307, height: 0.018 },
}

// ตำแหน่งในช่อง เทียบกับมุมซ้ายของช่อง
export const COMMENT_LINES = [0.745, 0.689]
export const EVALUATION_BOX = { width: 0.013, offsets: { excellent: 0, good: 0.075, fair: 0.12, pass: 0.223, improve: 0.296 } }
export const DATE_PARTS = { day: [0, 0.041], month: [0.087, 0.196], year: [0.241, 0.307] }

const ROW = 0.0249
const SIGNATURE_WIDTH = 0.2
const SIGNATURE_HEIGHT = SIGNATURE_WIDTH * 0.4 * (595 / 842)

// comment, signature และ date คือเส้นที่เขียนทับ ส่วน evaluation คือขอบบนของกล่อง
function place({ comment, evaluation, signature, date, left, signaturePage = 1 }) {
  return {
    signature: { page: signaturePage, x: left + 0.006, y: signature - SIGNATURE_HEIGHT, width: SIGNATURE_WIDTH },
    comment: { page: 1, x: 0.122, y: comment - FIELD_SIZES.comment.height / 2 },
    ...(evaluation === undefined ? {} : { evaluation: { page: 1, x: 0.462, y: evaluation } }),
    date: { page: signaturePage, x: left - 0.007, y: date - FIELD_SIZES.date.height },
  }
}

// สมาชิกแต่ละคนใช้หนึ่งแถวชื่อและสองแถวลงชื่อ ช่องของอาจารย์จึงเลื่อนตามจำนวนสมาชิก
// ENG.P.01 ของกลุ่ม 3 คน ส่วนลงชื่ออาจารย์ตกไปหน้า 2
export const FORMS = {
  'ENG.P.01': (members) => {
    if (members >= 3) return place({ comment: 0.838, evaluation: 0.875, signature: 0.1267, date: 0.1766, left: 0.469, signaturePage: 2 })
    const up = members === 1 ? ROW * 3 : 0
    return place({ comment: 0.739 - up, evaluation: 0.775 - up, signature: 0.8385 - up, date: 0.8884 - up, left: 0.469 })
  },
  'ENG.P.03': (members) => {
    const up = ROW * 3 * (3 - Math.min(Math.max(members, 1), 3))
    return place({ comment: 0.689 - up, signature: 0.7638 - up, date: 0.8137 - up, left: 0.454 })
  },
}

/** ตำแหน่งเริ่มต้นของทุกช่อง เอกสารที่มีหน้าน้อยกว่าแบบให้ใช้หน้าสุดท้าย */
export function startingFields(form, members, pageCount) {
  const round = (value) => Math.round(value * 10_000) / 10_000
  return Object.fromEntries(Object.entries(FORMS[form](members)).map(([name, field]) => [name, {
    ...field, page: Math.min(field.page, pageCount), x: round(field.x), y: round(field.y),
  }]))
}
