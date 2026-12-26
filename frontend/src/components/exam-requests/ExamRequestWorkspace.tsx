'use client'

import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  downloadExamPdf, examFiles, ExamRequestError, listAdvisorExamRequests, listExamRequests, submitExamRequest,
  type AdvisorView, type ExamArea, type ExamDownloadKind, type ExamRequest, type ExamStatus,
} from '../../api/examRequestApi'
import { reloadThroughNextPage } from '../../api/requestPages'
import { examDateTime as dateTime, examErrorMessage as errorMessage } from './examMessages'
import SessionExpiredLink from '../auth/SessionExpiredLink'
import ExamAdvisorForms from './ExamAdvisorForms'
import ExamFileButtons from './ExamFileButtons'
import ExamReviewForm from './ExamReviewForm'
import ExamSimilarityPanel from './ExamSimilarityPanel'
import ThesisReviewPanel from './ThesisReviewPanel'
import ExamCorrectionPanel from './ExamCorrectionPanel'
import ExamResultPanel from './ExamResultPanel'
import ExamScheduleDetails from './ExamScheduleDetails'
import ExamScheduleForm from './ExamScheduleForm'
import CourseFormDownloads from '../courses/CourseFormDownloads'
import StudentProjectWorkspace from '../project-requests/StudentProjectWorkspace'
import styles from '../reports/ReportWorkspace.module.css'
import fields from '../continuation/ContinuationWorkspace.module.css'
import focus from './ExamRequestWorkspace.module.css'
import ExamDocumentReader from './ExamDocumentReader'
import AppIcon from '../ui/AppIcon'
import Steps from '../ui/Steps'
import FileDrop from '../ui/FileDrop'
import { Card, Row, Rows } from '../ui/Kit'
import { useWorkspaceDraft } from '../layout/workspaceDraftContext'
import { awaitsAdvisor, examStatusText, examProgress, filterExamQueue } from './examPresentation'

const statusLabels: Record<ExamStatus, string> = {
  submitted: 'ยื่นคำขอแล้ว · รอที่ปรึกษารับรอง',
  advisor_certified: 'ที่ปรึกษารับรองแล้ว · รอตรวจเอกสาร',
  documents_complete: 'เอกสารครบ · รอผลพิจารณาสิทธิ์สอบ',
  changes_requested: 'ส่งกลับให้แก้ไข',
  eligible: 'มีสิทธิ์สอบ',
  ineligible: 'ไม่มีสิทธิ์สอบ',
}

const documentReviewLabels = { documents_complete: 'เอกสารครบ', changes_requested: 'ส่งกลับให้แก้ไขเอกสาร' }
const advisorReviewLabels = { certified: 'รับรองคำขอฉบับนี้', changes_requested: 'ส่งกลับให้แก้ไข' }

const statusText = examStatusText

function ExamForm({ projectId, previous, onSubmitted }: {
  projectId: string
  previous?: ExamRequest
  onSubmitted: () => void
}) {
  const id = useId()
  const pending = useRef<AbortController | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => () => pending.current?.abort(), [])

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current) return
    const form = new FormData(event.currentTarget)
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    setError('')
    try {
      await submitExamRequest(projectId, form, controller.signal, previous?.requestId)
      if (!controller.signal.aborted) onSubmitted()
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError(errorMessage(failure))
      }
    } finally {
      if (!controller.signal.aborted) {
        pending.current = null
        setBusy(false)
      }
    }
  }

  return (
    <section className={`${styles.panel} ${styles.taskForm}`}>
      <h2>{previous ? 'ส่งคำขอสอบฉบับแก้ไข' : 'ยื่นคำขอสอบ'}</h2>
      <form className={styles.form} onSubmit={send} aria-busy={busy}>
        <label htmlFor={id + '-title'}>ชื่อโครงงาน</label>
        <input id={id + '-title'} className={fields.control} name="title" defaultValue={previous?.title} required disabled={busy} maxLength={200} />
        {examFiles.map(({ kind, label }) => (
          <div key={kind} className={styles.uploadField}>
            <label htmlFor={id + '-' + kind}>{label}</label>
            <FileDrop id={id + '-' + kind} name={kind} aria-describedby={id + '-hint'} required disabled={busy} />
          </div>
        ))}
        <small id={id + '-hint'}>PDF แยกประเภท ไม่เกิน 5 MiB ต่อไฟล์ คำขอจะรอที่ปรึกษารับรองก่อนส่งผู้ดูแลรายวิชา</small>
        {error && <p role="alert" className={styles.error}>{error}</p>}
        <SessionExpiredLink message={error} />
        <button type="submit" className={styles.primaryButton} disabled={busy}>{busy ? 'กำลังส่ง…' : previous ? 'ส่งฉบับแก้ไข' : 'ยื่นคำขอสอบ'}</button>
      </form>
    </section>
  )
}

const evidenceLabel = 'หลักฐานผลพิจารณาสิทธิ์สอบ'
const certificationLabel = 'เอกสารที่ที่ปรึกษาลงนาม'

function versionFiles(area: ExamArea, item: ExamRequest, kinds: readonly { kind: ExamDownloadKind; label: string }[]) {
  return kinds.map(({ kind, label }) => ({
    id: kind, label, size: item.fileBytes?.[kind] ?? null,
    load: (signal: AbortSignal) => downloadExamPdf(area, item, kind, signal),
  }))
}

function Time({ value }: { value: string }) {
  return <time dateTime={value}>{dateTime.format(new Date(value))}</time>
}

function AdvisorReviewSection({ area, item }: { area: ExamArea; item: ExamRequest }) {
  const review = item.advisorReview
  if (!review) {
    return (
      <p className={fields.fileNote}>
        {!awaitsAdvisor(item) ? 'ยังไม่มีข้อมูลการรับรองของที่ปรึกษาสำหรับฉบับนี้'
          : item.status === 'documents_complete' ? 'คำขอฉบับนี้ตรวจเอกสารครบก่อนมีขั้นรับรอง ต้องให้ที่ปรึกษารับรองก่อนบันทึกผลพิจารณาสิทธิ์สอบ'
            : 'รอที่ปรึกษารับรองคำขอฉบับนี้'}
      </p>
    )
  }
  return (
    <section className={fields.decision}>
      <h3>ผลของที่ปรึกษา</h3>
      <p>{advisorReviewLabels[review.outcome]} · {review.reviewerName} เมื่อ <Time value={review.recordedAt} /></p>
      {review.note && <p className={styles.feedback}>{review.note}</p>}
      {review.outcome === 'certified' && (
        <ExamFileButtons version={item.versionNumber}
          files={versionFiles(area, item, [{ kind: 'certification', label: certificationLabel }])} />
      )}
    </section>
  )
}

// ขั้นหลังรับรอง: ผลพิจารณาสิทธิ์ กำหนดสอบ ผลสอบ แก้หลังสอบ และเล่ม ของนักศึกษาและผู้ดูแลรายวิชา
function DecisionSections({ area, item, onSaved }: { area: 'student' | 'course-manager'; item: ExamRequest; onSaved: () => void }) {
  return (
    <>
      {area === 'student' ? null : item.eligibility ? (
        <section className={fields.decision}>
          <h3>ผลพิจารณาสิทธิ์สอบ</h3>
          <p>{statusLabels[item.eligibility.outcome]} · ผู้พิจารณาตามหลักฐาน {item.eligibility.authority}</p>
          <p className={styles.feedback}>{item.eligibility.note}</p>
          <p>บันทึกเมื่อ <Time value={item.eligibility.recordedAt} /></p>
          <ExamFileButtons version={item.versionNumber} files={versionFiles(area, item, [{ kind: 'evidence', label: evidenceLabel }])} />
        </section>
      ) : <p className={fields.fileNote}>ยังไม่มี{evidenceLabel}</p>}
      {area !== 'student' && item.schedule && <ExamScheduleDetails area={area} requestId={item.requestId} schedule={item.schedule} />}
      {item.schedule && (
        <ExamResultPanel key={`result-${item.requestId}-${item.schedule.revision}`}
          area={area} requestId={item.requestId} schedule={item.schedule}
          result={item.examResult} recorder={item.resultRecorder} onSaved={onSaved} />
      )}
      {item.examResult?.outcome === 'passed_with_revisions' && (
        <ExamCorrectionPanel area={area} requestId={item.requestId} />
      )}
      {area === 'student' && item.examResult && item.examResult.outcome !== 'failed' && (
        <ThesisReviewPanel area="student" requestId={item.requestId}
          awaitsCorrections={item.examResult.outcome === 'passed_with_revisions'} />
      )}
      {area === 'course-manager' && item.status === 'eligible' && !item.examResult && (
        <ExamScheduleForm key={`schedule-form-${item.requestId}-${item.schedule?.revision ?? 0}`}
          requestId={item.requestId} schedule={item.schedule} onSaved={onSaved} />
      )}
    </>
  )
}

// สามผลก่อนสอบของนักศึกษาเป็นการ์ดละหนึ่งแถว แสดงขั้นที่ยังไม่ถึงด้วย เพื่อเห็นว่าเหลืออะไร
function StudentResults({ item }: { item: ExamRequest }) {
  const { advisorReview: advisor, documentReview: documents, eligibility } = item
  const certified = advisor?.outcome === 'certified'
  return (
    <>
      <Card title="ผลของที่ปรึกษา">
        <Rows>
          <Row title={!advisor ? 'รอที่ปรึกษารับรอง' : certified ? 'รับรองแล้ว' : 'ส่งกลับให้แก้ไข'}
            note={advisor && <>{advisor.reviewerName} · <Time value={advisor.recordedAt} /></>}
            tag={!advisor ? 'รอ' : certified ? 'รับรอง' : 'ส่งกลับ'} tone={!advisor ? 'wait' : certified ? 'ok' : 'bad'}
            action={certified && <ExamFileButtons inline version={item.versionNumber}
              files={versionFiles('student', item, [{ kind: 'certification', label: certificationLabel }])} />} />
        </Rows>
        {advisor?.note && <p className={styles.feedback}>{advisor.note}</p>}
      </Card>
      <Card title="ผลตรวจเอกสาร">
        <Rows>
          <Row title={documents ? documentReviewLabels[documents.outcome] : 'ยังไม่ได้ตรวจเอกสาร'}
            note={documents && <>ผู้ดูแลรายวิชา · <Time value={documents.recordedAt} /></>}
            tag={!documents ? 'ยังไม่ถึง' : documents.outcome === 'documents_complete' ? 'ครบ' : 'ส่งกลับ'}
            tone={!documents ? 'idle' : documents.outcome === 'documents_complete' ? 'ok' : 'bad'} />
        </Rows>
        {documents?.note && <p className={styles.feedback}>{documents.note}</p>}
      </Card>
      <Card title="ผลพิจารณาสิทธิ์สอบ">
        <Rows>
          <Row title={eligibility ? statusLabels[eligibility.outcome] : `ยังไม่มี${evidenceLabel}`}
            note={eligibility && <>ผู้พิจารณาตามหลักฐาน {eligibility.authority} · <Time value={eligibility.recordedAt} /></>}
            tag={!eligibility ? 'ยังไม่ถึง' : eligibility.outcome === 'eligible' ? 'มีสิทธิ์' : 'ไม่มีสิทธิ์'}
            tone={!eligibility ? 'idle' : eligibility.outcome === 'eligible' ? 'ok' : 'bad'}
            action={eligibility && <ExamFileButtons inline version={item.versionNumber}
              files={versionFiles('student', item, [{ kind: 'evidence', label: evidenceLabel }])} />} />
        </Rows>
        {eligibility && <p className={styles.feedback}>{eligibility.note}</p>}
      </Card>
    </>
  )
}

// ขั้นของผู้ดูแลรายวิชาก่อนผลพิจารณา: ผลตรวจความซ้ำ ผลตรวจเอกสาร และผลสิทธิ์สอบ
function ManagerActions({ item, latest, onSaved }: { item: ExamRequest; latest: boolean; onSaved: () => void }) {
  const certified = item.advisorReview?.outcome === 'certified'
  const { similarity } = item
  const stage = item.status === 'advisor_certified' ? 'document-review'
    : item.status === 'documents_complete' && certified ? 'eligibility' : null
  const decision = stage && (
    <ExamReviewForm key={stage} stage={stage} requestId={item.requestId} onSaved={onSaved}
      hasSimilarityEvidence={(similarity?.checks.length ?? 0) > 0}
      notice={stage === 'eligibility' && !similarity?.checks.length
        ? `ต้องบันทึกผลและหลักฐานตรวจความซ้ำของร่างเล่มฉบับที่ ${item.versionNumber} ก่อนเลือกมีสิทธิ์สอบ ยังบันทึกไม่มีสิทธิ์สอบได้ตามผลพิจารณา` : undefined} />
  )
  return (
    <>
      {stage === 'document-review' && decision}
      {similarity && (certified || similarity.checks.length > 0) && (
        <details className={fields.decision} open={stage === 'eligibility' && similarity.checks.length === 0}>
          <summary>ผลตรวจความซ้ำจากภายนอกของฉบับนี้</summary>
          <ExamSimilarityPanel item={{ ...item, similarity }} canRecord={certified && latest && !item.eligibility} onSaved={onSaved} />
        </details>
      )}
      {stage === 'eligibility' && decision}
    </>
  )
}

const examSteps = ['ยื่นคำขอ', 'ที่ปรึกษารับรอง', 'ตรวจเอกสาร', 'สิทธิ์สอบ', 'กำหนดสอบ']
const statusIcons = { ok: 'check', bad: 'alert', wait: 'clock' } as const
const statusTone = (item: ExamRequest) => item.status === 'eligible' ? 'ok'
  : item.status === 'changes_requested' || item.status === 'ineligible' ? 'bad' : 'wait'

type DetailTab = 'documents' | 'review' | 'history'

function ExamDetail({ area, item, latest, history, onSelect, onSaved }: {
  area: ExamArea; item: ExamRequest; latest: boolean; history: ExamRequest[]
  onSelect: (item: ExamRequest) => void; onSaved: (notice?: string) => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [])
  const [tab, setTab] = useState<DetailTab>('documents')
  const [mobile, setMobile] = useState(false)
  const id = useId()
  useEffect(() => {
    const media = window.matchMedia('(max-width: 899px)')
    const update = () => setMobile(media.matches)
    update(); media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  const progress = examProgress(item)
  const tabs = [['documents', 'เอกสาร'], ['review', 'ผลพิจารณา'], ['history', 'ประวัติ']] as const
  // นักศึกษาติดตามผลเป็นหลัก จึงเห็นผลคู่กับกำหนดสอบและเอกสารทุกขนาดจอ ส่วนผู้ตรวจบนจอแคบสลับสามแท็บ
  const student = area === 'student'
  const tabbed = mobile && !student
  const hidden = (pane: DetailTab) => tabbed ? tab !== pane : pane === 'history' ? tab !== 'history' : tab === 'history'
  const active = (pane: DetailTab) => student ? !hidden(pane) : tab === pane

  const documents = (
    <div id={`${id}-documents`} role={tabbed ? 'tabpanel' : 'region'} aria-label={tabbed ? undefined : student ? 'กำหนดสอบและเอกสาร' : 'เอกสาร'}
      aria-labelledby={tabbed ? `${id}-documents-tab` : undefined} hidden={hidden('documents')} data-active={active('documents')} className={focus.documents}>
      {student ? (
        <>
          {item.schedule && (
            <div className={focus.scheduleCard}><ExamScheduleDetails area={area} requestId={item.requestId} schedule={item.schedule} /></div>
          )}
          <Card title={`เอกสารฉบับที่ ${item.versionNumber}`}>
            <ExamFileButtons version={item.versionNumber} files={versionFiles(area, item, examFiles)} />
            <details className={focus.readerToggle}>
              <summary>อ่าน PDF ในหน้านี้</summary>
              <ExamDocumentReader key={`${area}-${item.requestId}`} area={area} item={item} compact={mobile} />
            </details>
          </Card>
        </>
      ) : (
        <>
          <ExamDocumentReader key={`${area}-${item.requestId}`} area={area} item={item} compact={mobile} />
          <ExamFileButtons version={item.versionNumber} files={versionFiles(area, item, examFiles)} />
          <AdvisorReviewSection area={area} item={item} />
        </>
      )}
    </div>
  )

  return (
    <article className={focus.detail} aria-label={`${item.groupLabel} ฉบับ ${item.versionNumber}`}>
      {student ? (
        <header className={focus.studentHeading}>
          <h2 ref={heading} tabIndex={-1}>{item.title}</h2>
          <p>ฉบับ {item.versionNumber}{latest ? ' · ล่าสุด' : ' · ฉบับก่อนหน้า'} · ยื่น <Time value={item.submittedAt} />{item.submittedByName && ` · ${item.submittedByName}`}</p>
        </header>
      ) : <>
      <header className={focus.selectionHeading}>
        <div><span className={focus.badge}>{item.groupLabel} · ฉบับ {item.versionNumber}{latest ? ' · ล่าสุด' : ' · ฉบับก่อนหน้า'}</span><h2 ref={heading} tabIndex={-1}>{item.title}</h2><p>{item.courseCode} · เทอม {item.termCode}/{item.academicYear} · ยื่น <Time value={item.submittedAt} /></p>{item.submittedByName && <p>ผู้ยื่น: {item.submittedByName}</p>}</div>
        <span className={focus.badge}>{statusText(item)}</span>
      </header>
      </>}
      {student && <p className={styles.sent} data-tone={statusTone(item)}><AppIcon name={statusIcons[statusTone(item)]} />{statusText(item)}</p>}
      <div className={focus.stepper}><Steps label="ขั้นตอนคำขอสอบ" steps={examSteps.map((label, i) => ({ label, state: progress > i + 1 ? 'done' : progress === i + 1 ? 'now' : 'todo' }))} /></div>
      {tabbed ? <div className={focus.tabs} role="tablist" aria-label="ส่วนของคำขอสอบ">
        {tabs.map(([key, label], index) => <button key={key} type="button" role="tab" id={`${id}-${key}-tab`} aria-controls={`${id}-${key}`} aria-selected={tab === key} tabIndex={tab === key ? 0 : -1}
          onClick={() => setTab(key)} onKeyDown={(event) => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
            event.preventDefault()
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? 2 : (index + (event.key === 'ArrowRight' ? 1 : 2)) % 3
            setTab(tabs[next][0]); document.getElementById(`${id}-${tabs[next][0]}-tab`)?.focus()
          }}>{label}</button>)}
      </div> : <div className={focus.tabs} role="group" aria-label="ส่วนของคำขอสอบ">
        <button type="button" aria-pressed={tab !== 'history'} onClick={() => setTab('documents')}>เอกสารและผลพิจารณา</button>
        <button type="button" aria-pressed={tab === 'history'} onClick={() => setTab('history')}>{student ? 'ประวัติทุกฉบับ' : 'ประวัติทุกฉบับที่โหลดแล้ว'}</button>
      </div>}
      <div className={`${focus.panes} ${student ? focus.tracking : ''}`} data-tab={tab}>
        {!student && documents}
        <section id={`${id}-review`} role={tabbed ? 'tabpanel' : 'region'} aria-label={tabbed ? undefined : 'ผลพิจารณา'} aria-labelledby={tabbed ? `${id}-review-tab` : undefined}
          hidden={hidden('review')} data-active={active('review')} className={focus.review}>
          {student ? <StudentResults item={item} /> : <>
            <h3>{area === 'advisor' ? 'รับรองหรือส่งกลับ' : 'ผลตรวจและการดำเนินการ'}</h3>
            <p><strong>{statusText(item)}</strong></p>
          </>}
          {!student && item.documentReview && <section className={fields.decision}><h3>ผลตรวจเอกสาร</h3><p>{documentReviewLabels[item.documentReview.outcome]} · ผู้ดูแลรายวิชาบันทึกเมื่อ <Time value={item.documentReview.recordedAt} /></p><p className={styles.feedback}>{item.documentReview.note}</p></section>}
          {area !== 'advisor' && <DecisionSections area={area} item={item} onSaved={onSaved} />}
          {area === 'course-manager' && <ManagerActions item={item} latest={latest} onSaved={onSaved} />}
          {area === 'advisor' && awaitsAdvisor(item) && <ExamAdvisorForms requestId={item.requestId} version={item.versionNumber} onSaved={onSaved} />}
          {area === 'advisor' && !awaitsAdvisor(item) && <p>ฉบับนี้มีผลแล้ว เปิดผลและไฟล์รับรองได้ในแท็บเอกสาร</p>}
        </section>
        {student && documents}
        <section id={`${id}-history`} role={tabbed ? 'tabpanel' : 'region'} aria-label={tabbed ? undefined : 'ประวัติคำขอ'} aria-labelledby={tabbed ? `${id}-history-tab` : undefined}
          hidden={hidden('history')} data-active={active('history')} className={focus.history}>
          <h3>ประวัติคำขอของ {item.groupLabel}</h3><p>แสดงฉบับที่โหลดแล้วของโครงงานนี้ หากยังไม่ครบให้โหลดคำขอเพิ่มเติมจากคิว</p>
          {history.map((version) => <article key={version.requestId} className={focus.historyItem}>
            <h4>ฉบับ {version.versionNumber} · {statusText(version)}</h4><p>ยื่น <Time value={version.submittedAt} />{version.submittedByName && ` · ${version.submittedByName}`}</p>
            {version.advisorReview?.note && <p className={styles.feedback}>{version.advisorReview.note}</p>}
            <button type="button" onClick={() => { if (version.requestId === item.requestId) setTab('documents'); else onSelect(version) }}>เปิดเอกสารฉบับที่ {version.versionNumber}</button>
          </article>)}
        </section>
      </div>
    </article>
  )
}

type Page = Awaited<ReturnType<typeof listExamRequests>>

function emptyMessage(area: ExamArea, view: AdvisorView) {
  if (area === 'student') return 'ยังไม่มีคำขอสอบของโครงงานนี้'
  if (area === 'course-manager') return 'ยังไม่มีคำขอสอบที่ที่ปรึกษารับรองแล้วในรายวิชาที่คุณดูแล'
  return view === 'pending' ? 'ไม่มีคำขอสอบที่รอคุณพิจารณา' : 'ยังไม่มีคำขอสอบในโครงงานที่คุณดูแล'
}

const nextSteps = [
  ['ที่ปรึกษารับรอง', 'พร้อมเอกสารลงนาม หรือส่งกลับให้แก้ไข'],
  ['ผู้ดูแลรายวิชาตรวจเอกสาร', 'ส่งกลับได้พร้อมหมายเหตุ'],
  ['พิจารณาสิทธิ์สอบ', 'ผู้มีอำนาจพิจารณาตามหลักฐาน'],
  ['กำหนดสอบ', 'วัน เวลา ห้องสอบ และกรรมการ'],
] as const

function NextSteps() {
  const id = useId()
  return (
    <section className={styles.panel} aria-labelledby={id}>
      <h2 id={id}>ขั้นตอนหลังยื่น</h2>
      <Rows>{nextSteps.map(([title, note], index) => <Row key={title} title={`${index + 1}. ${title}`} note={note} tag="ยังไม่ถึง" />)}</Rows>
    </section>
  )
}

function ExamRequests({ area, projectId, view = 'pending', forms }: { area: ExamArea; projectId: string | null; view?: AdvisorView; forms?: ReactNode }) {
  const { confirmDiscard, clear } = useWorkspaceDraft()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [showQueue, setShowQueue] = useState(area !== 'student')
  const [query, setQuery] = useState('')
  const [pendingOnly, setPendingOnly] = useState(false)
  const searchId = useId()
  const [page, setPage] = useState<Page | null>(null)
  const [error, setError] = useState('')
  const [sessionExpired, setSessionExpired] = useState(false)
  const [message, setMessage] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [busy, setBusy] = useState(true)
  const pending = useRef<AbortController | null>(null)

  const loadPage = useCallback((after: string | null, signal: AbortSignal) => area === 'advisor'
    ? listAdvisorExamRequests(view, after, signal)
    : listExamRequests(area, projectId, after, signal), [area, projectId, view])

  // แยกสถานะ session จากข้อความ เพื่อแสดงลิงก์เข้าสู่ระบบเมื่อ API ตอบ 401
  function showError(failure: unknown) {
    setError(failure === null ? '' : errorMessage(failure))
    setSessionExpired(failure instanceof ExamRequestError && failure.status === 401)
  }

  useEffect(() => {
    const controller = new AbortController()
    pending.current = controller
    loadPage(null, controller.signal).then(
      (result) => { if (!controller.signal.aborted) setPage(result) },
      (failure) => { if (!controller.signal.aborted) showError(failure) },
    ).finally(() => {
      if (!controller.signal.aborted) { pending.current = null; setBusy(false) }
    })
    return () => { controller.abort(); pending.current?.abort(); pending.current = null }
  }, [loadPage, refresh])

  function reload(saved = false, notice?: string) {
    if (!saved && !confirmDiscard()) return
    clear()
    if (saved && area === 'advisor') { setShowQueue(true); setSelectedId(null) }
    if (saved && area === 'student') setSelectedId(null)
    pending.current?.abort()
    setBusy(true)
    showError(null)
    setPage(null)
    setMessage(saved ? notice ?? (area === 'student' ? 'ส่งคำขอสอบแล้ว' : 'บันทึกผลแล้ว') : '')
    setRefresh((value) => value + 1)
  }

  async function more() {
    if (pending.current || !page?.nextCursor || !confirmDiscard()) return
    const controller = new AbortController()
    pending.current = controller
    setBusy(true)
    showError(null)
    try {
      const result = await reloadThroughNextPage(page.requests.length, (after) => loadPage(after, controller.signal))
      if (!controller.signal.aborted) {
        if (result === null) {
          reload()
          return
        }
        setPage(result)
      }
    } catch (failure) {
      if (!controller.signal.aborted) {
        // เสียสิทธิ์หรือ session สิ้นสุดแล้ว ล้างรายการและข้อความเดิม ส่วนข้อผิดพลาดชั่วคราวคงรายการไว้ให้ลองใหม่
        if (failure instanceof ExamRequestError && [401, 403, 404].includes(failure.status)) {
          clear()
          setPage(null)
          setMessage('')
        }
        showError(failure)
      }
    } finally {
      if (!controller.signal.aborted) { pending.current = null; setBusy(false) }
    }
  }

  // รายการเรียงจากใหม่ไปเก่า ฉบับที่ใหม่กว่าของโครงงานเดียวกันจึงอยู่ในส่วนที่โหลดแล้วเสมอ
  const isLatest = (item: ExamRequest) => !page?.requests.some(
    (other) => other.projectId === item.projectId && other.versionNumber > item.versionNumber,
  )

  const selected = selectedId ? page?.requests.find((item) => item.requestId === selectedId) : area === 'student' ? page?.requests[0] : undefined
  const queueVisible = showQueue || (!selected && (page?.requests.length ?? 0) > 0)
  const visible = filterExamQueue(page?.requests ?? [], query, pendingOnly, area)

  const canSubmit = page !== null && area === 'student' && projectId !== null &&
    (!page.requests.length || page.requests[0]?.status === 'changes_requested')

  function select(item: ExamRequest) {
    if (!confirmDiscard()) return
    setSelectedId(item.requestId)
    setShowQueue(false)
  }

  return (
    <section className={focus.workspace} aria-busy={busy}>
      <div className={`${focus.toolbar} ${area === 'student' ? focus.toolbarEnd : ''}`}>
        <h2 className={area === 'student' ? 'visually-hidden' : undefined}>{queueVisible ? 'คิวคำขอสอบ' : 'รายละเอียดคำขอสอบ'}</h2>
        {!queueVisible && selected && (area !== 'student' || page?.nextCursor) && <button type="button" onClick={() => { if (confirmDiscard()) setShowQueue(true) }}>กลับไปคิวคำขอสอบ</button>}
        <button type="button" onClick={() => reload()} disabled={busy}>{busy ? 'กำลังโหลด…' : 'โหลดข้อมูลล่าสุด'}</button>
      </div>
      {message && <p role="status">{message}</p>}
      {busy && !page && <p role="status">กำลังโหลดคำขอสอบ…</p>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {sessionExpired && <a href="/">เข้าสู่ระบบอีกครั้ง</a>}
      {page && page.requests.length === 0 && !canSubmit && <p className={styles.emptyState}>{emptyMessage(area, view)}</p>}
      {canSubmit && (
        <div className={focus.submitLayout}>
          <ExamForm projectId={projectId!} previous={page.requests[0]} onSubmitted={() => reload(true)} />
          <div className={focus.submitAside}>
            <NextSteps />
            {forms}
          </div>
        </div>
      )}
      {page && page.requests.length > 0 && queueVisible && <section className={focus.queue} aria-label="รายการคำขอสอบ">
        <div className={focus.filters}>
          <label htmlFor={searchId}>ค้นหาในรายการที่โหลดแล้ว<input id={searchId} type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ชื่อโครงงาน กลุ่ม รายวิชา หรือฉบับ" /></label>
          <label><input type="checkbox" checked={pendingOnly} onChange={(event) => setPendingOnly(event.target.checked)} />งานที่ต้องดำเนินการ</label>
        </div>
        <p className={focus.queueHint}>แสดง {visible.length} จาก {page.requests.length} ฉบับที่โหลดแล้ว · เรียงงานที่ต้องดำเนินการก่อน</p>
        <div className={focus.tableWrap}>
          <table><caption className="visually-hidden">เลือกคำขอเพื่ออ่านเอกสารและผลพิจารณา</caption><thead><tr><th scope="col">โครงงาน / ฉบับ</th><th scope="col">สถานะ</th><th scope="col">ยื่นเมื่อ</th></tr></thead><tbody>
            {visible.map((item) => <tr key={item.requestId} aria-selected={selected?.requestId === item.requestId}>
              <td><button type="button" onClick={() => select(item)} aria-label={`เปิด ${item.groupLabel} ฉบับ ${item.versionNumber}`}><strong>{item.groupLabel} · ฉบับ {item.versionNumber}</strong><span>{item.title}</span></button><small>{item.courseCode} · {item.termCode}/{item.academicYear}</small></td>
              <td>{statusText(item)}</td><td><Time value={item.submittedAt} /></td>
            </tr>)}
          </tbody></table>
        </div>
        {visible.length === 0 && <p className={focus.queueHint} role="status">ไม่พบคำขอในรายการที่โหลดแล้ว ลองเปลี่ยนคำค้นหรือตัวกรอง</p>}
        {page.nextCursor && <div className={focus.queueFooter}><button type="button" onClick={more} disabled={busy}>ดูคำขอเพิ่มเติม</button></div>}
      </section>}
      {selected && !queueVisible && <ExamDetail key={`${area}-${selected.requestId}`} area={area} item={selected} latest={isLatest(selected)}
        history={page?.requests.filter((item) => item.projectId === selected.projectId) ?? []} onSelect={select} onSaved={(notice) => reload(true, notice)} />}
      {!canSubmit && forms}
    </section>
  )

}

function AdvisorRequests() {
  const { confirmDiscard } = useWorkspaceDraft()
  const [view, setView] = useState<AdvisorView>('pending')
  const id = useId()
  return (
    <>
      <div className={`${styles.projectPicker} ${focus.viewPicker}`}>
        <label htmlFor={id}>รายการที่แสดง</label>{' '}
        <select id={id} className={fields.control} value={view} onChange={(event) => { if (confirmDiscard()) setView(event.target.value as AdvisorView) }}>
          <option value="pending">รอฉันพิจารณา</option>
          <option value="all">ทุกฉบับของโครงงานที่ดูแล</option>
        </select>
      </div>
      <ExamRequests key={view} area="advisor" projectId={null} view={view} />
    </>
  )
}

const headings: Record<ExamArea, { title: string; description: string }> = {
  student: { title: 'คำขอสอบโครงงาน', description: 'แนบเอกสารแยกประเภท แล้วติดตามการรับรองของที่ปรึกษา ผลตรวจเอกสาร และสิทธิ์สอบ' },
  advisor: { title: 'รับรองคำขอสอบ', description: 'ตรวจคำขอของโครงงานที่คุณได้รับมอบหมาย แล้วรับรองพร้อมเอกสารลงนามหรือส่งกลับให้แก้ไข' },
  'course-manager': { title: 'คำขอสอบในรายวิชาที่ดูแล', description: 'แสดงคำขอที่ที่ปรึกษารับรองพร้อมเอกสารลงนามแล้ว รวมคำขอที่พิจารณาไว้ก่อนมีขั้นรับรอง' },
}

export default function ExamRequestWorkspace({ area }: { area: ExamArea }) {
  return (
    <section>
      {area !== 'student' && (
        <header className="page-header">
          <h1>{headings[area].title}</h1>
          <p>{headings[area].description}</p>
        </header>
      )}
      {area === 'student' && (
        <StudentProjectWorkspace title={headings.student.title} renderProject={(projectId, project) => (
          <ExamRequests key={projectId} area="student" projectId={projectId}
            forms={<CourseFormDownloads course={project} purpose="exam" />} />
        )} />
      )}
      {area === 'advisor' && <AdvisorRequests />}
      {area === 'course-manager' && <ExamRequests area="course-manager" projectId={null} />}
    </section>
  )
}
