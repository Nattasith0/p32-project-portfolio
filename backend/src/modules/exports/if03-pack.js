import { randomUUID } from 'node:crypto'
import { digestJson } from '../imports/import-digest.js'

// IF03 ใช้ซองข้อมูลกลางรุ่น 1.0 (CFR-01.05) ช่อง milestone_total/milestone_done ตามไฟล์ตัวอย่างกลาง
// ส่วนรายการ evidence เป็นรูปแบบที่ P32 เสนอ รอ P1P2 ยืนยัน (TBD-02)
export const MILESTONES = ['report_1', 'report_2', 'report_3', 'thesis']

/** ส่งเฉพาะรหัสอ้างอิง ประเภท และรุ่น ไม่มีชื่อบุคคล คะแนน ความเห็น หรือไฟล์ */
function projectData({ projectRef, evidence }) {
  const items = MILESTONES.flatMap((milestone) => {
    const found = evidence.find((entry) => entry.milestone === milestone)
    return found ? [{
      source_system: 'P32', evidence_id: found.evidenceId, evidence_version: found.version,
      type: milestone === 'thesis' ? 'output' : 'progress', milestone,
    }] : []
  })
  return { approved_project_id: projectRef, milestone_total: MILESTONES.length, milestone_done: items.length, evidence: items }
}

/** เนื้อหาเดิมใช้เลขรุ่นเดิม เนื้อหาเปลี่ยนเพิ่มรุ่น ผู้รับจึงแยกการส่งซ้ำออกจากข้อมูลใหม่ได้ */
export function buildIf03Pack({ academicYear, termCode, projects }, { batchKey = randomUUID(), now = new Date() } = {}) {
  const period = { academic_year_id: `AY${academicYear}`, term_id: termCode }
  const rows = projects.filter((project) => project.projectRef !== null).map((project) => {
    const data = projectData(project)
    const digest = digestJson(['if03-record-1.0', period, data])
    const version = project.latest === null ? 1 : project.latest.digest === digest ? project.latest.version : project.latest.version + 1
    return { projectId: project.projectId, version, digest, data }
  })
  const pack = {
    schema_version: '1.0', interface_id: 'IF03', source_system: 'P32', target_system: 'P1P2',
    batch_id: `P32-IF03-${academicYear}-${termCode}-${batchKey.replaceAll('-', '').slice(0, 12).toUpperCase()}`,
    exported_at: now.toISOString(), period,
    records: rows.map(({ projectId, version, data }) => ({ source_record_id: projectId, source_record_version: version, data })),
    attachments: [],
  }
  return {
    batchId: pack.batch_id, body: JSON.stringify(pack, null, 2), checksum: digestJson(pack),
    records: rows.map(({ projectId, version, digest }) => ({ projectId, version, digest })),
  }
}
