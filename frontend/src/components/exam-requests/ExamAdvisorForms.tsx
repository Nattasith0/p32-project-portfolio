'use client'

import { useId, useState } from 'react'
import { certifyExamRequest, returnExamRequest } from '../../api/examRequestApi'
import ExamActionForm from './ExamActionForm'
import styles from '../reports/ReportWorkspace.module.css'
import FileDrop from '../ui/FileDrop'

// FR-07.04 และ FR-07.06: รับรองพร้อมเอกสารลงนาม หรือส่งกลับพร้อมข้อเสนอแนะ ผูกกับคำขอฉบับที่แสดงอยู่
export default function ExamAdvisorForms({ requestId, version, onSaved }: {
  requestId: string
  version: number
  onSaved: () => void
}) {
  const id = useId()
  const [outcome, setOutcome] = useState<'certify' | 'return'>('certify')
  return (
    <>
      <fieldset className={styles.reviewChoices}>
        <legend>ผลพิจารณาของที่ปรึกษา</legend>
        <label><input type="radio" name={id + '-outcome'} checked={outcome === 'certify'} onChange={() => setOutcome('certify')} />รับรองพร้อม PDF ลงนาม</label>
        <label><input type="radio" name={id + '-outcome'} checked={outcome === 'return'} onChange={() => setOutcome('return')} />ส่งกลับให้แก้ไข</label>
      </fieldset>
      <div hidden={outcome !== 'certify'}>
      <ExamActionForm heading={`รับรองคำขอฉบับที่ ${version}`} submitLabel="ยืนยันรับรองคำขอ" onSaved={onSaved}
        send={(data, signal) => certifyExamRequest(requestId, data, signal)}>
        {(busy) => (
          <>
            <label htmlFor={id + '-signed'}>เอกสารที่ลงลายเซ็นแล้ว (PDF)</label>
            <FileDrop id={id + '-signed'} name="signed"
              aria-describedby={id + '-signed-hint'} required disabled={busy} />
            <small id={id + '-signed-hint'}>ลงนามด้วยวิธีที่สะดวก เช่น เซ็นบน PDF หรือพิมพ์ เซ็น แล้วสแกน ขนาดไม่เกิน 5 MiB</small>
            <label htmlFor={id + '-note'}>หมายเหตุ (ไม่บังคับ)</label>
            <textarea id={id + '-note'} name="note" rows={3} maxLength={2000} disabled={busy} />
            <label className={styles.signatureConfirmation}>
              <input type="checkbox" name="confirmed" value="true" disabled={busy} required />
              ฉันตรวจแล้วว่า PDF มีลายเซ็นรับรองและตรงกับคำขอและร่างเล่มฉบับที่ {version}
            </label>
          </>
        )}
      </ExamActionForm>
      </div>
      <div hidden={outcome !== 'return'}>
      <ExamActionForm heading={`ส่งกลับให้แก้ไขฉบับที่ ${version}`} submitLabel="ส่งคำขอกลับ" onSaved={onSaved}
        send={(data, signal) => returnExamRequest(requestId, data, signal)}>
        {(busy) => (
          <>
            <label htmlFor={id + '-return'}>ข้อเสนอแนะสำหรับนักศึกษา</label>
            <textarea id={id + '-return'} name="note" rows={3} maxLength={2000} required disabled={busy} />
          </>
        )}
      </ExamActionForm>
      </div>
    </>
  )
}
