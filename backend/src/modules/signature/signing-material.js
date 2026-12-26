/** แถวจาก get_report_signing_material และ get_exam_signing_material ในรูปเดียวกัน pdf เป็น null เมื่อยังลงลายเซ็นไม่ได้ */
export function readSigningMaterial(row) {
  return {
    outcome: row.outcome, pdf: row.document_pdf, image: row.signature_image, name: row.signer_name,
    signedAt: row.signed_at, signatureVersion: row.signature_version, memberCount: row.member_count,
  }
}
