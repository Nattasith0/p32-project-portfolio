'use client'

import { useEffect, useId, useRef, useState } from 'react'
import {
  dataExportErrorMessage, DataExportError, deliverExport, describeEvidence, describeExport, describeExportError, downloadExport, exportStates, getExportOverview,
  prepareExport, previewExport, readReceiptFile, recordExportReceipt, type ExportItem, type ExportOverview, type ExportPreview,
} from '../../api/dataExportApi'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import FileDrop from '../ui/FileDrop'
import { Card, PageHead, Row, Rows } from '../ui/Kit'
import fields from '../continuation/ContinuationWorkspace.module.css'
import styles from '../reports/ReportWorkspace.module.css'

const dateTime = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })

export default function ExportWorkspace() {
  const id = useId()
  const [overview, setOverview] = useState<ExportOverview | null>(null)
  const [offering, setOffering] = useState('')
  const [preview, setPreview] = useState<ExportPreview | null>(null)
  // ปุ่มที่กำลังทำงาน: load, preview, prepare หรือ <งาน>:<exportId>
  const [busy, setBusy] = useState('load')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const pending = useRef<AbortController | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    pending.current = controller
    getExportOverview(controller.signal).then((data) => {
      if (controller.signal.aborted) return
      setOverview(data)
      if (data.offerings.length === 1) setOffering(data.offerings[0].courseOfferingId)
    }, (failure) => { if (!controller.signal.aborted) setError(dataExportErrorMessage(failure)) })
      .finally(() => { if (!controller.signal.aborted) { pending.current = null; setBusy('') } })
    return () => { pending.current?.abort(); pending.current = null }
  }, [])

  async function run(name: string, operation: (signal: AbortSignal) => Promise<string>, reload = false) {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setBusy(name); setError(''); setMessage('')
    try {
      const done = await operation(controller.signal)
      if (!controller.signal.aborted) setMessage(done)
    } catch (failure) {
      if (controller.signal.aborted) return
      // ตัวอย่างที่แสดงอยู่ไม่ตรงกับข้อมูลล่าสุดแล้ว
      if (failure instanceof DataExportError && failure.code === 'EXPORT_CHANGED') setPreview(null)
      setError(dataExportErrorMessage(failure))
    } finally {
      // งานเสร็จหรือไม่ทราบผล ประวัติจากเซิร์ฟเวอร์คือสถานะจริง จึงโหลดใหม่ทั้งสองกรณี
      const latest = reload && !controller.signal.aborted ? await getExportOverview(controller.signal).catch(() => null) : null
      if (!controller.signal.aborted) {
        if (latest) setOverview(latest)
        pending.current = null
        setBusy('')
      }
    }
  }

  const showPreview = () => run('preview', async (signal) => {
    const result = await previewExport(offering, signal)
    if (!signal.aborted) setPreview(result)
    return ''
  })
  const prepare = (fingerprint: string) => run('prepare', async (signal) => {
    await prepareExport(offering, fingerprint, signal)
    if (!signal.aborted) setPreview(null)
    return 'เตรียมแพ็กแล้ว ส่งได้จากรายการด้านล่าง'
  }, true)
  const deliver = ({ exportId, batchId }: ExportItem) => run('deliver:' + exportId, async (signal) => {
    const { state } = await deliverExport(exportId, signal)
    return `แพ็ก ${batchId}: ${exportStates[state].label}`
  }, true)
  const download = ({ exportId, batchId }: ExportItem) => run('download:' + exportId, async (signal) => {
    const url = URL.createObjectURL(await downloadExport(exportId, signal))
    const link = Object.assign(document.createElement('a'), { href: url, download: `${batchId}.json` })
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    return `ดาวน์โหลดไฟล์ ${batchId}.json แล้ว`
  })
  const receive = ({ exportId, batchId }: ExportItem, file: File) => run('receipt:' + exportId, async (signal) => {
    const { state } = await recordExportReceipt(exportId, await readReceiptFile(file), signal)
    return `บันทึกใบรับผลของแพ็ก ${batchId} แล้ว: ${exportStates[state].label}`
  }, true)

  const linked = preview?.projects.filter((project) => project.projectRef !== null) ?? []
  const missing = preview?.projects.filter((project) => project.projectRef === null) ?? []

  return (
    <section aria-labelledby={id + '-title'}>
      <PageHead id={id + '-title'} title="ส่งผลให้ P1P2"><p>ความก้าวหน้าและรหัสหลักฐานที่รับรองแล้ว (IF03)</p></PageHead>
      {error && <div role="alert"><p className={styles.feedback}>{error}</p><SessionExpiredLink message={error} /></div>}
      {message && <p role="status" className={styles.feedback}>{message}</p>}
      {busy === 'load' && <p role="status">กำลังโหลด…</p>}

      {overview && <div className={styles.workspace}>
        {overview.destination === 'local' && <p className={styles.emptyState}>ช่วงทดลอง: ปุ่มส่งจะส่งไปที่ P1P2 จำลองในเครื่องนี้ ไม่ใช่ระบบจริง</p>}
        {overview.destination === 'off' && <p className={styles.emptyState}>ยังไม่ได้เชื่อมต่อกับ P1P2 ให้ดาวน์โหลดไฟล์แพ็กไปส่ง แล้วนำใบรับผลมาบันทึก</p>}

        <Card title="เตรียมแพ็ก">
          {overview.offerings.length === 0 ? <p>คุณยังไม่ได้รับมอบหมายให้ดูแลรายวิชา ติดต่อผู้ดูแลระบบ</p> : <div className={styles.form}>
            <p>ส่งเฉพาะรหัสโครงงาน จำนวนขั้นที่ผ่าน และรหัสหลักฐาน ไม่มีชื่อบุคคล คะแนน ความเห็น หรือไฟล์</p>
            <label htmlFor={id + '-course'}>รายวิชา</label>
            <select id={id + '-course'} className={fields.control} value={offering} disabled={busy !== ''} onChange={(event) => { setOffering(event.target.value); setPreview(null) }}>
              <option value="">เลือกรายวิชา</option>
              {overview.offerings.map((item) => <option key={item.courseOfferingId} value={item.courseOfferingId}>{item.courseCode} ภาคเรียน {item.termCode}/{item.academicYear}</option>)}
            </select>
            <button type="button" className={preview ? styles.secondaryButton : styles.primaryButton} disabled={busy !== '' || !offering} onClick={() => void showPreview()}>
              {busy === 'preview' ? 'กำลังรวบรวม…' : preview ? 'รวบรวมข้อมูลอีกครั้ง' : 'ดูข้อมูลที่จะส่ง'}
            </button>
          </div>}
        </Card>

        {preview && <Card title="ข้อมูลที่จะส่ง">
          <p role="status">{linked.length === 0 ? 'ยังไม่มีโครงงานที่ส่งได้' : `พร้อมส่ง ${linked.length} โครงงาน`}</p>
          <Rows>{linked.map((project) => <Row key={project.projectId} title={project.groupLabel} tag={`ผ่าน ${project.evidence.length} จาก ${preview.milestones.length} ขั้น`}
            note={`รหัส ${project.projectRef} · ${describeEvidence(project).join(', ') || 'ยังไม่มีหลักฐานที่รับรองแล้ว'}`} />)}</Rows>
          {missing.length > 0 && <div className={styles.emptyState}>
            <p>ไม่รวม {missing.length} โครงงาน เพราะไม่มีรหัสจาก P3.1 ให้นำเข้าแพ็ก IF02 ของโครงงานเหล่านี้ก่อน</p>
            <ul>{missing.map((project) => <li key={project.projectId}>{project.groupLabel}</li>)}</ul>
          </div>}
          {linked.length > 0 && <button type="button" className={styles.primaryButton} disabled={busy !== ''} onClick={() => void prepare(preview.fingerprint)}>
            {busy === 'prepare' ? 'กำลังเตรียม…' : `เตรียมแพ็ก ${linked.length} โครงงาน`}
          </button>}
        </Card>}

        <Card title="แพ็กที่เตรียมไว้">
          {overview.exports.length === 0 ? <p className={styles.emptyState}>ยังไม่มีแพ็ก</p> : <Rows>
            {overview.exports.map((item) => {
              const { label, tone } = exportStates[item.state]
              const open = item.state !== 'accepted' && item.state !== 'rejected'
              const advice = describeExport(item)
              return (
                <Row key={item.exportId} title={item.batchId} tag={label} tone={tone}
                  note={<>{item.courseCode} ภาคเรียน {item.termCode}/{item.academicYear} · {item.recordCount} โครงงาน · เตรียมโดย {item.preparedBy} เมื่อ <time dateTime={item.preparedAt}>{dateTime.format(new Date(item.preparedAt))}</time></>}>
                  {advice && <p>{advice}</p>}
                  {item.errors.length > 0 && <ul>{item.errors.map((problem, index) => <li key={index}>{describeExportError(problem)}</li>)}</ul>}
                  {item.lastAttempt && <p>
                    {item.importBatchId && `ใบรับผล ${item.importBatchId} · `}
                    {item.lastAttempt.channel === 'api' ? 'ติดต่อ P1P2 ล่าสุด ' : 'บันทึกใบรับผลล่าสุด '}
                    <time dateTime={item.lastAttempt.at}>{dateTime.format(new Date(item.lastAttempt.at))}</time>
                  </p>}
                  <div className={styles.actions}>
                    {open && overview.destination !== 'off' && <button type="button" className={styles.secondaryButton} disabled={busy !== ''} onClick={() => void deliver(item)}
                      aria-label={`${item.importBatchId ? 'ตรวจผลจาก P1P2' : 'ส่งให้ P1P2'} แพ็ก ${item.batchId}`}>
                      {busy === 'deliver:' + item.exportId ? 'กำลังติดต่อ P1P2…' : item.importBatchId ? 'ตรวจผลจาก P1P2' : item.state === 'ready' ? 'ส่งให้ P1P2' : 'ส่งอีกครั้ง'}
                    </button>}
                    <button type="button" className={styles.secondaryButton} disabled={busy !== ''} onClick={() => void download(item)} aria-label={`ดาวน์โหลดไฟล์ แพ็ก ${item.batchId}`}>
                      {busy === 'download:' + item.exportId ? 'กำลังดาวน์โหลด…' : 'ดาวน์โหลดไฟล์'}
                    </button>
                  </div>
                  {open && <details>
                    <summary>ส่งเป็นไฟล์เอง: บันทึกใบรับผล</summary>
                    <label htmlFor={`${id}-receipt-${item.exportId}`}>ไฟล์ใบรับผลจาก P1P2 ของแพ็กนี้</label>
                    <FileDrop key={`${item.exportId}-${busy}`} id={`${id}-receipt-${item.exportId}`} name="receipt" accept=".json,application/json" hint="เลือกไฟล์ JSON หรือลากมาวาง (ไม่เกิน 200 KB)"
                      disabled={busy !== ''} onChange={(event) => { const file = event.target.files?.[0]; if (file) void receive(item, file) }} />
                  </details>}
                </Row>
              )
            })}
          </Rows>}
        </Card>
      </div>}
    </section>
  )
}
