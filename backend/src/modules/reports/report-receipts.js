// หลักฐานช่วงรับของรายงานเก็บแยกจากฉบับ ฉบับที่ส่งก่อนมีการบันทึกจะได้ receipt เป็น null
// สิทธิ์ของแต่ละบทบาทตรวจซ้ำใน p32.list_report_receipts
export async function attachReportReceipts(database, { userId, role }, items, targetOf) {
  const targets = items.map(targetOf)
  if (targets.every((target) => !target)) return items
  const { rows: [{ receipts }] } = await database.query(
    'SELECT p32.list_report_receipts($1::uuid, $2::text, $3::uuid[]) AS receipts',
    [userId, role, [...new Set(targets.filter(Boolean).map((target) => target.projectId))]],
  )
  return items.map((item, index) => {
    const target = targets[index]
    if (!target) return item
    return { ...item, receipt: receipts[`${target.projectId}:${target.roundNumber}:${target.versionNumber}`] ?? null }
  })
}
