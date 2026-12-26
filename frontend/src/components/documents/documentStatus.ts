import type { DocumentType, HubDocument } from '../../api/documentHubApi'

export const MISSING = 'ยังไม่มีข้อมูล'

const statusLabels: Record<DocumentType, Record<string, string>> = {
  report: { awaiting_advisor: 'รอที่ปรึกษาตรวจ', changes_requested: 'ที่ปรึกษาส่งกลับให้แก้ไข', advisor_approved: 'ที่ปรึกษารับรองแล้ว' },
  continuation: { submitted: 'รอบันทึกผล', approved: 'อนุมัติให้ทำโครงงานต่อ', changes_requested: 'ส่งกลับให้แก้ไข', withdrawal_recommended: 'แนะนำให้ถอนรายวิชา (W)' },
  exam: { submitted: 'รอที่ปรึกษารับรอง', advisor_certified: 'ที่ปรึกษารับรองแล้ว รอตรวจเอกสาร', documents_complete: 'เอกสารครบ', changes_requested: 'ส่งกลับให้แก้ไข', eligible: 'มีสิทธิ์สอบ', ineligible: 'ไม่มีสิทธิ์สอบ' },
  similarity: { acceptable: 'พิจารณาแล้วยอมรับได้', revision_required: 'พิจารณาให้กลับแก้ไข' },
  assessment: { meets_normal: 'เข้าเกณฑ์ปกติ', below_normal: 'ไม่เข้าเกณฑ์ปกติ' },
  announcement: { current: 'บันทึกปัจจุบัน', superseded: 'ถูกบันทึกใหม่แทนแล้ว' },
  appointment: { current: 'ฉบับปัจจุบัน', superseded: 'ถูกแทนที่แล้ว' },
  correction: { pending: 'รอตรวจ', accepted: 'ผ่านการตรวจ', changes_required: 'ส่งกลับให้แก้ไข' },
  thesis: { pending: 'รอที่ปรึกษาตรวจ', endorsed: 'ที่ปรึกษารับรองแล้ว รอผู้ดูแลรายวิชาพิจารณา', changes_required: 'ที่ปรึกษาส่งกลับให้แก้ไข' },
  receipt: { pending: 'รอผู้ดูแลรายวิชาตรวจรับ', accepted: 'ตรวจรับแล้ว', returned: 'ส่งกลับแก้หลักฐาน' },
}
// ผลของผู้ดูแลรายวิชาหลังที่ปรึกษารับรองเล่ม ใช้แทนสถานะของที่ปรึกษา
const bindingStatusLabels: Record<string, string> = {
  approved: 'อนุมัติเข้าเล่มแล้ว', changes_required: 'ผู้ดูแลรายวิชาส่งกลับให้แก้ไข',
}

export function documentStatusLabel(document: Pick<HubDocument, 'type' | 'status' | 'binding'>) {
  if (document.type === 'thesis' && document.binding) return bindingStatusLabels[document.binding.outcome] ?? MISSING
  return statusLabels[document.type][document.status] ?? MISSING
}
