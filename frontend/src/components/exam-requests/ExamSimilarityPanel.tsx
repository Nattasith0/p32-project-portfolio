'use client'

import { useId } from 'react'
import { downloadSimilarityPdf, recordExamSimilarity, type ExamRequest, type SimilarityOutcome } from '../../api/examRequestApi'
import ExamActionForm from './ExamActionForm'
import ExamFileButtons from './ExamFileButtons'
import { examDateTime } from './examMessages'
import styles from '../reports/ReportWorkspace.module.css'
import fields from '../continuation/ContinuationWorkspace.module.css'
import FileDrop from '../ui/FileDrop'

const outcomeLabels: Record<SimilarityOutcome, string> = {
  acceptable: 'พิจารณาแล้วยอมรับได้', revision_required: 'พิจารณาให้กลับแก้ไข',
}

function missingMessage(version: number, latest: number | null) {
  const message = `ยังไม่มีผลตรวจความซ้ำของร่างเล่มฉบับที่ ${version}`
  return latest === null ? message : `${message} ผลตรวจล่าสุดของโครงงานเป็นของฉบับที่ ${latest} ใช้แทนฉบับนี้ไม่ได้`
}

// BRL-24: เก็บผลและหลักฐานจากการตรวจภายนอกกับร่างเล่มฉบับที่พิจารณา ระบบไม่สแกนและไม่ตัดสินสิทธิ์สอบจากตัวเลข
export default function ExamSimilarityPanel({ item, canRecord, onSaved }: {
  item: ExamRequest & { similarity: NonNullable<ExamRequest['similarity']> }
  canRecord: boolean
  onSaved: () => void
}) {
  const id = useId()
  const { checks, latestCheckedVersion } = item.similarity
  const version = item.versionNumber

  return (
    <section className={fields.decision}>
      <h3>ผลตรวจความซ้ำจากภายนอก</h3>
      {checks.length === 0 && <p className={styles.error}>{missingMessage(version, latestCheckedVersion)}</p>}
      {checks.length > 0 && latestCheckedVersion !== version && (
        <p>ฉบับที่ {latestCheckedVersion} มีผลตรวจของตัวเอง รายการด้านล่างเป็นของร่างเล่มฉบับที่ {version}</p>
      )}
      {checks.map((check) => (
        <div key={check.sequence} className={fields.stage}>
          <h5>ครั้งที่ {check.sequence} · ร่างเล่มฉบับที่ {version} · ความซ้ำร้อยละ {check.similarityPercent}</h5>
          <p>{outcomeLabels[check.outcome]} · ผู้พิจารณา {check.considerer}</p>
          {check.similarityPercent > 30 && (
            <p className={fields.fileNote}>เกินร้อยละ 30 ซึ่งคู่มือคณะข้อ 1.10.5 ให้แก้ไข ผู้รับผิดชอบรายวิชาเป็นผู้พิจารณา</p>
          )}
          <p className={styles.feedback}>{check.note}</p>
          <p>บันทึกโดย {check.recordedByName} เมื่อ{' '}
            <time dateTime={check.recordedAt}>{examDateTime.format(new Date(check.recordedAt))}</time></p>
          <ExamFileButtons version={version} files={[{
            id: 'report', label: `รายงานผลตรวจ ครั้งที่ ${check.sequence}`, size: check.reportBytes,
            load: (signal) => downloadSimilarityPdf(item, check.sequence, signal),
          }]} />
        </div>
      ))}
      {canRecord && (
        <ExamActionForm key={checks.length} heading={`บันทึกผลตรวจความซ้ำของฉบับที่ ${version}`}
          submitLabel="บันทึกผลตรวจความซ้ำ" onSaved={onSaved}
          send={(data, signal) => recordExamSimilarity(item.requestId, checks.length, data, signal)}>
          {(busy) => (
            <>
              <label htmlFor={id + '-percent'}>ร้อยละความซ้ำตามรายงาน (0–100)</label>
              <input id={id + '-percent'} className={fields.control} name="similarityPercent" inputMode="decimal"
                maxLength={6} required disabled={busy} />
              <label htmlFor={id + '-outcome'}>ผลพิจารณาของผู้รับผิดชอบ</label>
              <select id={id + '-outcome'} className={fields.control} name="outcome" defaultValue="" required disabled={busy}>
                <option value="" disabled>เลือกผล</option>
                {Object.entries(outcomeLabels).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
              </select>
              <label htmlFor={id + '-considerer'}>ชื่อหรือตำแหน่งผู้พิจารณา</label>
              <input id={id + '-considerer'} className={fields.control} name="considerer" maxLength={200} required disabled={busy} />
              <label htmlFor={id + '-note'}>รายละเอียดการพิจารณา</label>
              <textarea id={id + '-note'} name="note" rows={3} maxLength={2000} required disabled={busy} />
              <label htmlFor={id + '-report'}>รายงานผลตรวจจากภายนอก (PDF)</label>
              <FileDrop id={id + '-report'} name="report"
                aria-describedby={id + '-hint'} required disabled={busy} />
              <small id={id + '-hint'}>บันทึกแล้วแก้หรือลบไม่ได้ หากข้อมูลผิดให้บันทึกครั้งใหม่ ผลนี้ไม่เปลี่ยนสถานะคำขอ</small>
            </>
          )}
        </ExamActionForm>
      )}
    </section>
  )
}
