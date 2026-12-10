'use client'

import { useId } from 'react'
import { recordExamReview, type ReviewStage } from '../../api/examRequestApi'
import ExamActionForm from './ExamActionForm'
import styles from '../reports/ReportWorkspace.module.css'
import fields from '../continuation/ContinuationWorkspace.module.css'
import FileDrop from '../ui/FileDrop'

const config = {
  'document-review': {
    heading: 'บันทึกผลตรวจเอกสาร',
    label: 'ผลตรวจเอกสาร',
    choices: [['documents_complete', 'เอกสารครบ'], ['changes_requested', 'ส่งกลับให้แก้ไข']],
  },
  eligibility: {
    heading: 'บันทึกผลพิจารณาสิทธิ์สอบ',
    label: 'ผลตามหลักฐาน',
    choices: [['eligible', 'มีสิทธิ์สอบ'], ['ineligible', 'ไม่มีสิทธิ์สอบ']],
  },
} as const

export default function ExamReviewForm({ stage, requestId, notice, hasSimilarityEvidence = false, onSaved }: {
  stage: ReviewStage
  requestId: string
  notice?: string
  hasSimilarityEvidence?: boolean
  onSaved: () => void
}) {
  const { heading, label, choices } = config[stage]
  const final = stage === 'eligibility'
  const id = useId()

  return (
    <ExamActionForm heading={heading} onSaved={onSaved}
      send={(data, signal) => recordExamReview(requestId, stage, data, signal)}>
      {(busy) => (
        <>
          {notice && <p className={styles.error}>{notice}</p>}
          <label htmlFor={id + '-outcome'}>{label}</label>
          <select id={id + '-outcome'} className={fields.control} name="outcome" defaultValue="" required disabled={busy}>
            <option value="" disabled>เลือกผล</option>
            {choices.map(([value, text]) => <option key={value} value={value} disabled={final && value === 'eligible' && !hasSimilarityEvidence}>{text}</option>)}
          </select>
          {final && <>
            <label htmlFor={id + '-authority'}>ชื่อหรือตำแหน่งผู้พิจารณาตามหลักฐาน</label>
            <input id={id + '-authority'} className={fields.control} name="authority" maxLength={200} required disabled={busy} />
          </>}
          <label htmlFor={id + '-note'}>{final ? 'รายละเอียดผลพิจารณา' : 'หมายเหตุหรือสิ่งที่ต้องแก้ไข'}</label>
          <textarea id={id + '-note'} name="note" rows={3} maxLength={2000} required disabled={busy} />
          {final && <>
            <label htmlFor={id + '-evidence'}>หลักฐานผลพิจารณา (PDF)</label>
            <FileDrop id={id + '-evidence'} name="evidence" required disabled={busy}
              aria-describedby={id + '-hint'} />
            <small id={id + '-hint'}>ใช้เอกสารจากผู้มีอำนาจพิจารณา ขนาดไม่เกิน 5 MiB</small>
          </>}
        </>
      )}
    </ExamActionForm>
  )
}
