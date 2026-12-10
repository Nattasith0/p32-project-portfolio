import styles from '../reports/ReportWorkspace.module.css'
import { Row, Rows } from '../ui/Kit'

type Course = { courseCode: string; academicYear: number; termCode: string }
type Purpose = 'documents' | 'report' | 'exam'

const forms = {
  'ENG.P.01': 'แบบประเมินรายงานความก้าวหน้าโครงงาน',
  'ENG.P.02': 'รายงานความก้าวหน้าโครงงาน',
  'ENG.P.03': 'แบบขอสอบโครงงาน',
} as const

const downloads: Record<Purpose, { codes: (keyof typeof forms)[]; hint: string }> = {
  documents: {
    codes: ['ENG.P.01', 'ENG.P.02', 'ENG.P.03'],
    hint: 'ดาวน์โหลดไฟล์ Word เพื่อกรอกข้อมูลก่อนส่งงาน',
  },
  report: {
    codes: ['ENG.P.01', 'ENG.P.02'],
    hint: 'กรอกทั้งสองแบบ แล้วรวมเป็น PDF ไฟล์เดียวสำหรับส่งรายงานแต่ละรอบ',
  },
  exam: {
    codes: ['ENG.P.03'],
    hint: 'กรอกแบบขอสอบ ให้ที่ปรึกษาลงความเห็นและลายเซ็น แล้วแนบเป็น PDF ในคำขอสอบ',
  },
}

export default function CourseFormDownloads({ course, purpose }: { course: Course; purpose: Purpose }) {
  if (course.courseCode !== 'ENGSE212' || course.academicYear !== 2569 || course.termCode !== '2') return null

  const { codes, hint } = downloads[purpose]
  return (
    <section className={styles.panel}>
      <h2>{purpose === 'report' ? 'แบบฟอร์มของรอบนี้' : 'ดาวน์โหลดแบบฟอร์ม Word'}</h2>
      <p>{hint}</p>
      <Rows>
        {codes.map((code) => (
          <Row key={code} title={code} note={`${forms[code]} (.docx)`} action={
            <a data-button className={styles.secondaryButton} aria-label={`ดาวน์โหลด ${code} · ${forms[code]} (.docx)`}
              href={'/api/v1/courses/templates/engse212-2569-2/' + code}>ดาวน์โหลด</a>
          } />
        ))}
      </Rows>
    </section>
  )
}
