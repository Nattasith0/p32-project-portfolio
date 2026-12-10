import { appointmentUrl, committeeLabels, type ExamSchedule, type ExamScheduleArea } from '../../api/examScheduleApi'
import styles from '../reports/ReportWorkspace.module.css'
import { Row, Rows } from '../ui/Kit'
import AppointmentEvidence from './AppointmentEvidence'

const thaiDate = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeZone: 'UTC' })

export default function ExamScheduleDetails({ area, requestId, schedule }: {
  area: ExamScheduleArea; requestId: string; schedule: ExamSchedule
}) {
  const roles = [...new Set(schedule.committee.map((member) => member.role))]
  return (
    <section>
      <h3>กำหนดสอบที่ยืนยันแล้ว</h3>
      <Rows>
        <Row title={<><time dateTime={schedule.examDate}>{thaiDate.format(new Date(schedule.examDate + 'T00:00:00Z'))}</time> เวลา {schedule.startTime} น.</>} note={schedule.room} />
        {roles.map((role) => (
          <Row key={role} title={committeeLabels[role]} note={schedule.committee.filter((member) => member.role === role)
            .map((member) => `${member.name} (${member.affiliation === 'internal_program' ? 'ในหลักสูตร' : 'ยังไม่มีข้อมูลยืนยันสังกัด'})`).join('\n')} />
        ))}
      </Rows>
      {area === 'student'
        ? <AppointmentEvidence key={requestId + ':' + schedule.revision} requestId={requestId} currentRevision={schedule.revision} />
        : <Rows><Row title="หลักฐานแต่งตั้ง" note="PDF" action={<a data-button className={styles.secondaryButton} aria-label="ดาวน์โหลดหลักฐานแต่งตั้ง"
            href={appointmentUrl(area, requestId, schedule.revision)}>ดาวน์โหลด</a>} /></Rows>}
    </section>
  )
}
