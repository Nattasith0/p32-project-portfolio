'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AuthApiError } from '../../api/authApi'
import { getRoleCatalog, RoleCatalogApiError } from '../../api/rolesApi'
import { ImportPreviewError, requestImportConfirmation, requestImportPreview } from '../../api/importPreviewApi'
import styles from './ImportPreviewPanel.module.css'
import FileDrop from '../ui/FileDrop'
import { PageHead } from '../ui/Kit'

const STATUS_LABELS = {
  ready: 'พร้อมตรวจยืนยัน',
  pending: 'รอจับคู่',
  error: 'ต้องแก้ไข',
  already_imported: 'เคยนำเข้าแล้ว',
}

const ISSUE_LABELS = new Map([
  ['INVALID_RECORD', 'รูปแบบรายการไม่ถูกต้อง'],
  ['INVALID_PROJECT_ID', 'รหัสโครงงานไม่ถูกต้อง'],
  ['PROJECT_NOT_APPROVED', 'โครงงานยังไม่อนุมัติ'],
  ['UNKNOWN_PROJECT_MEMBER', 'ตรวจรหัสสมาชิกไม่ได้'],
  ['UNKNOWN_PROJECT_ADVISOR', 'ตรวจรหัสที่ปรึกษาไม่ได้'],
  ['COURSE_MAPPING_REQUIRED', 'รายการนี้รอจับคู่รายวิชา'],
  ['INVALID_COURSE_OFFERING_ID', 'รูปแบบรหัสรายวิชาที่เปิดสอนไม่ถูกต้อง'],
  ['COURSE_OFFERING_NOT_FOUND', 'ไม่พบรหัสรายวิชาที่เปิดสอน'],
  ['COURSE_OFFERING_PERIOD_MISMATCH', 'ปีการศึกษาหรือภาคเรียนของรายวิชาไม่ตรงกับแพ็ก'],
  ['INVALID_COURSE_OFFERING', 'ข้อมูลรายวิชาที่เปิดสอนไม่ถูกต้อง'],
  ['RECORD_VERSION_CONFLICT', 'ข้อมูลขัดแย้งกับรายการรุ่นเดิม'],
  ['RECORD_VERSION_OUTDATED', 'รายการนี้เป็นรุ่นเก่ากว่าที่เคยนำเข้า'],
  ['DUPLICATE_SOURCE_RECORD', 'พบรหัสต้นทางและรุ่นซ้ำในแพ็ก'],
  ['DUPLICATE_TARGET', 'พบรายการเป้าหมายซ้ำในแพ็ก'],
])

const ERROR_LABELS = new Map([
  ['INVALID_MOCK_BATCH', 'กรุณาใช้ไฟล์ JSON แพ็กจำลอง IF01 หรือ IF02 รุ่น mock-v1'],
  ['FILE_SIZE', 'ไฟล์ต้องมีข้อมูลและขนาดไม่เกิน 16 KiB'],
  ['MOCK_DISABLED', 'API จำลองยังไม่ได้เปิดใน Backend สำหรับพัฒนา'],
  ['REQUEST_REJECTED', 'ตรวจความปลอดภัยของคำขอไม่สำเร็จ กรุณาลองอีกครั้ง'],
  ['PREVIEW_CHANGED', 'ผลตรวจเปลี่ยนไป กรุณากดตรวจแพ็กอีกครั้ง'],
  ['IMPORT_NOT_READY', 'แพ็กยังไม่พร้อมยืนยัน กรุณากดตรวจแพ็กอีกครั้ง'],
  ['BATCH_ID_CONFLICT', 'รหัสแพ็กนี้ถูกใช้กับข้อมูลอื่นแล้ว'],
  ['IMPORT_BUSY', 'กำลังมีคำขอยืนยัน กรุณาลองอีกครั้ง'],
])

type Access = 'checking' | 'ready' | 'signedOut' | 'forbidden' | 'error'
type Preview = Awaited<ReturnType<typeof requestImportPreview>>

export default function ImportPreviewPanel() {
  const [access, setAccess] = useState<Access>('checking')
  const [preview, setPreview] = useState<Preview | null>(null)
  const [receipt, setReceipt] = useState<{ receiptId: string; replayed: boolean } | null>(null)
  const previewFile = useRef<File | null>(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [action, setAction] = useState<'preview' | 'confirm' | null>(null)
  const busy = action !== null
  const request = useRef<AbortController | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    getRoleCatalog(controller.signal).then(() => {
      if (!controller.signal.aborted) setAccess('ready')
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return
      const status = error instanceof RoleCatalogApiError ? error.status : null
      setAccess(status === 401 ? 'signedOut' : status === 403 ? 'forbidden' : 'error')
    })
    return () => {
      controller.abort()
      request.current?.abort()
    }
  }, [])

    function clearResult() {
    previewFile.current = null
    setPreview(null)
    setReceipt(null)
    setErrorMessage('')
  }

  async function runRequest(kind: 'preview' | 'confirm', operation: (signal: AbortSignal) => Promise<void>) {
    if (access !== 'ready' || request.current !== null) return
    setErrorMessage('')
    const controller = new AbortController()
    request.current = controller
    setAction(kind)
    try {
      await operation(controller.signal)
    } catch (error) {
      if (controller.signal.aborted) return
      const code = error instanceof ImportPreviewError ? error.code : null
      if (code === 'AUTH_REQUIRED' || (error instanceof AuthApiError && error.status === 401)) {
        clearResult()
        setAccess('signedOut')
      } else if (code === 'FORBIDDEN') {
        clearResult()
        setAccess('forbidden')
      } else {
        if (kind === 'confirm' && ['PREVIEW_CHANGED', 'IMPORT_NOT_READY', 'BATCH_ID_CONFLICT'].includes(code ?? '')) {
          clearResult()
        }
        const fallback = kind === 'confirm'
          ? 'ยังยืนยันผลการบันทึกไม่ได้ กรุณาตรวจแพ็กอีกครั้งเพื่อดูใบรับผล หรือลองยืนยันแพ็กเดิม'
          : 'ตรวจแพ็กไม่สำเร็จ กรุณาตรวจการเชื่อมต่อแล้วลองอีกครั้ง'
        setErrorMessage((code && ERROR_LABELS.get(code)) || fallback)
      }
    } finally {
      request.current = null
      if (!controller.signal.aborted) setAction(null)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (access !== 'ready' || request.current !== null) return
    const file = new FormData(event.currentTarget).get('batch')
    if (!(file instanceof File)) return
    clearResult()
    void runRequest('preview', async (signal) => {
      const result = await requestImportPreview(file, signal)
      if (signal.aborted) return
      previewFile.current = file
      setPreview(result)
      if (result.receiptId !== null) setReceipt({ receiptId: result.receiptId, replayed: true })
    })
  }

  function confirm() {
    const file = previewFile.current
    const fingerprint = preview?.previewFingerprint
    if (!file || !fingerprint || receipt !== null) return
    void runRequest('confirm', async (signal) => {
      const result = await requestImportConfirmation(file, fingerprint, signal)
      if (!signal.aborted) setReceipt(result)
    })
  }

  return (
    <section aria-labelledby="preview-heading">
      <PageHead id="preview-heading" title="ตรวจแพ็กจำลอง IF01 / IF02"><p>นำเข้าข้อมูลสำหรับพัฒนา</p></PageHead>
      <div className="role-catalog">
      <p className="role-catalog__description">เลือกไฟล์ตัวอย่างเพื่อดูผลตรวจรายรายการ ผลบนหน้านี้ใช้ตรวจข้อมูลก่อนขั้นบันทึก</p>

      {access === 'checking' && <p role="status">กำลังตรวจสิทธิ์…</p>}
      {access === 'signedOut' && (
        <div className="role-catalog__message" role="status">
          <p>กรุณาเข้าสู่ระบบ</p>
          <a className="role-catalog__link" href="/">ไปหน้าเข้าสู่ระบบ</a>
        </div>
      )}
      {access === 'forbidden' && <p className="role-catalog__message" role="status">ไม่มีสิทธิ์เข้าถึงหน้านี้</p>}
      {access === 'error' && <p className="role-catalog__message" role="alert">ตรวจสิทธิ์ไม่สำเร็จ กรุณาโหลดหน้าใหม่</p>}

      {access === 'ready' && (
        <>
          <form className={styles.form} onSubmit={submit}>
            <label htmlFor="preview-file">ไฟล์แพ็กจำลอง</label>
            <FileDrop hint="เลือกไฟล์ JSON (ไม่เกิน 16 KiB)" id="preview-file" name="batch" accept=".json,application/json"
              aria-describedby="preview-file-help" required disabled={busy} onChange={clearResult} />
            <p id="preview-file-help">เลือกไฟล์ JSON รุ่น mock-v1 ขนาดไม่เกิน 16 KiB</p>
            <button className="role-catalog__reload" type="submit" disabled={busy}>ตรวจแพ็ก</button>
          </form>
          {busy && <p role="status">{action === 'confirm' ? 'กำลังยืนยันแพ็ก…' : 'กำลังตรวจแพ็ก…'}</p>}
          {errorMessage && <p className="role-catalog__message" role="alert">{errorMessage}</p>}
          {preview && (
            <section className={styles.results} aria-labelledby="preview-results">
              <h2 id="preview-results">ผลตรวจแพ็ก {preview.batch.id}</h2>
              <p>{preview.batch.interfaceId} · ปี {preview.batch.year} · เทอม {preview.batch.term} · รุ่นอ้างอิง {preview.batch.referenceVersion}</p>
              <p role="status">
                {preview.canConfirm
                  ? 'ผลตรวจข้อมูลผ่านเกณฑ์สำหรับขั้นยืนยัน'
                  : preview.rows.every((row) => row.status === 'already_imported')
                    ? 'รายการทั้งหมดเคยนำเข้าแล้ว'
                    : 'ระงับการยืนยันแพ็ก กรุณาตรวจรายการที่รอจับคู่หรือต้องแก้ไข'}
              </p>
              <ol className={styles.rows}>
                {preview.rows.map((row) => (
                  <li key={row.index}>
                    <strong>{row.sourceRecordId ?? 'ไม่มีรหัสต้นทาง'}</strong>
                    <p>{STATUS_LABELS[row.status]}{row.sourceRecordVersion !== null && ` · รุ่น ${row.sourceRecordVersion}`}</p>
                    {row.targetId && <p>รหัสรายการ {row.targetId}</p>}
                    {row.matchedOfferingId && <p>รายวิชาที่อ้างอิง {row.matchedOfferingId}</p>}
                    {row.issues.length > 0 && (
                      <ul>{row.issues.map((issue) => <li key={issue}>{ISSUE_LABELS.get(issue) ?? 'พบข้อผิดพลาดในการตรวจรายการ'}</li>)}</ul>
                    )}
                  </li>
                ))}
              </ol>
              {receipt && (
                <div className="role-catalog__message" role="status">
                  <p>{receipt.replayed ? 'แพ็กนี้เคยยืนยันแล้ว' : 'บันทึกแพ็กจำลองแล้ว'}</p>
                  <p>รหัสใบรับผล <code>{receipt.receiptId}</code></p>
                </div>
              )}
              {preview.previewFingerprint !== null && receipt === null && (
                <button type="button" className="role-catalog__reload" disabled={busy} onClick={confirm}>
                  ยืนยันบันทึกแพ็กจำลอง
                </button>
              )}
            </section>
          )}
        </>
      )}
      </div>
    </section>
  )
}
