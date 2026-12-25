// FR-16.06: ใบรับผลแบบกลางไม่มีรหัสแพ็ก จึงเทียบด้วย checksum ของแพ็กที่ส่ง ก่อนแสดงว่าส่งสำเร็จ
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const isCount = (value) => Number.isInteger(value) && value >= 0 && value <= 5000
const text = (value, limit) => typeof value === 'string' && value.isWellFormed()
  ? [...value.replace(/\p{Cc}+/gu, ' ').trim()].slice(0, limit).join('') : ''
const MAX_ERRORS = 20

/** ข้อความจากระบบอื่น เก็บเฉพาะช่องที่ใช้บอกจุดที่ต้องแก้ และจำกัดความยาว */
export function readPartnerErrors(value) {
  if (!Array.isArray(value)) return []
  return value.filter(isObject).slice(0, MAX_ERRORS).map((entry) => ({
    row: Number.isInteger(entry.row) && entry.row >= 0 && entry.row <= 5000 ? entry.row : null,
    field: text(entry.field, 100), message: text(entry.message, 300),
  })).filter((entry) => entry.row !== null || entry.field || entry.message)
}

const unproven = (code) => ({ state: 'unknown', code })

export function verifyReceipt(value, { checksum, recordCount, importBatchId = null }) {
  if (!isObject(value) || typeof value.import_batch_id !== 'string' || !/^[\x21-\x7E]{1,200}$/.test(value.import_batch_id) ||
      !['preview', 'committed', 'rejected'].includes(value.status) || !isCount(value.accepted_count) || !isCount(value.rejected_count)) {
    return unproven('RECEIPT_INVALID')
  }
  if (value.checksum === undefined || value.checksum === null) return unproven('RECEIPT_WITHOUT_CHECKSUM')
  if (value.checksum !== checksum || (importBatchId !== null && value.import_batch_id !== importBatchId)) return unproven('RECEIPT_MISMATCH')

  // แพ็กที่มีรายการผิดยืนยันไม่ได้ทั้งแพ็กตามเอกสารกลาง ต้องแก้แล้วส่งแพ็กใหม่
  const rejected = value.status === 'rejected' || value.rejected_count > 0
  if (value.status === 'committed' && (rejected || value.accepted_count !== recordCount)) return unproven('RECEIPT_INVALID')
  return {
    state: rejected ? 'rejected' : value.status === 'committed' ? 'accepted' : 'waiting',
    code: null, importBatchId: value.import_batch_id, errors: rejected ? readPartnerErrors(value.errors) : [],
  }
}
