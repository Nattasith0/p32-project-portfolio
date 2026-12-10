// หน้าของต้นแบบ แยกตามพื้นที่ทำงาน ข้อความกฎอ้าง docs/api/exam-requests.md และ docs/report-workflow.md
// กฎจริงตัดสินที่ Backend/SQL ต้นแบบจำลองคำตอบของระบบเพื่อดูการจัดหน้าเท่านั้น

/* ---------- คำขอสอบ: สายงานที่กดตามได้ ---------- */
function examStatus(item) {
  if (item.eligibility) return item.eligibility.outcome === 'eligible' ? ['ok', 'มีสิทธิ์สอบ'] : ['danger', 'ไม่มีสิทธิ์สอบ']
  if (item.advisor?.outcome === 'returned' || item.documents?.outcome === 'returned') return ['warn', 'ส่งกลับให้แก้ไข']
  if (item.documents?.outcome === 'complete') return ['info', 'เอกสารครบ · รอผลพิจารณาสิทธิ์สอบ']
  if (item.advisor?.outcome === 'certified') return ['info', 'ที่ปรึกษารับรองแล้ว · รอตรวจเอกสาร']
  return ['neutral', 'ยื่นคำขอแล้ว · รอที่ปรึกษารับรอง']
}
const latestExam = () => data.exam[data.exam.length - 1]
const statusBadge = (item) => badge(...examStatus(item))
const returned = (item) => item.advisor?.outcome === 'returned' || item.documents?.outcome === 'returned'

function examSteps(item, role) {
  const a = item.advisor, d = item.documents, e = item.eligibility
  return steps([
    ['ยื่นคำขอ', 'done', `นักศึกษา · ${item.submittedAt}`],
    ['ที่ปรึกษารับรอง', a ? (a.outcome === 'certified' ? 'done' : 'stopped') : 'current', a ? (a.outcome === 'certified' ? 'รับรองแล้ว' : 'ส่งกลับให้แก้ไข') : 'รอที่ปรึกษา'],
    ['ตรวจเอกสาร', d ? (d.outcome === 'complete' ? 'done' : 'stopped') : a?.outcome === 'certified' ? 'current' : '', d ? (d.outcome === 'complete' ? 'เอกสารครบ' : 'ส่งกลับให้แก้ไข') : a?.outcome === 'certified' ? 'รอผู้ดูแลรายวิชา' : 'ยังไม่ถึงขั้นนี้'],
    ['พิจารณาสิทธิ์สอบ', e ? (e.outcome === 'eligible' ? 'done' : 'stopped') : d?.outcome === 'complete' ? 'current' : '', e ? (e.outcome === 'eligible' ? 'มีสิทธิ์สอบ' : 'ไม่มีสิทธิ์สอบ') : d?.outcome === 'complete' ? 'รอผลของผู้มีอำนาจ' : 'ยังไม่ถึงขั้นนี้'],
    ['กำหนดสอบ', e?.outcome === 'eligible' ? 'current' : '', e?.outcome === 'eligible' ? (role === 'advisor' ? 'ดูที่หน้ากำหนดสอบที่ได้รับมอบหมาย' : 'รอผู้ดูแลจัดกำหนด') : 'ยังไม่ถึงขั้นนี้'],
  ])
}

// เหตุผลที่ยังไปต่อไม่ได้ แสดงเฉพาะข้อมูลที่บทบาทนั้นได้รับจาก API จริง
function examBlocker(item, role) {
  if (item.eligibility) return ''
  if (returned(item)) {
    const from = item.advisor?.outcome === 'returned' ? item.advisor : item.documents
    return callout('warn', `<strong>${role === 'student' ? 'ต้องส่งฉบับแก้ไข' : 'รอนักศึกษาส่งฉบับแก้ไข'}</strong><p>เหตุผลที่ส่งกลับ: ${esc(from.note)}</p><p class="small">ฉบับใหม่ต้องให้ที่ปรึกษารับรองอีกครั้ง</p>`)
  }
  if (!item.advisor) return callout('neutral', `<strong>${role === 'advisor' ? 'รอคุณพิจารณา' : 'รอที่ปรึกษารับรองคำขอฉบับนี้'}</strong><p class="small">ผู้ดูแลรายวิชาจะเห็นคำขอหลังที่ปรึกษารับรองพร้อมเอกสารลงนาม</p>`)
  if (!item.documents) return callout('neutral', '<strong>รอผู้ดูแลรายวิชาตรวจเอกสาร</strong>')
  if (role === 'manager' && !item.similarity.length) return callout('warn', `<strong>ยังบันทึก “มีสิทธิ์สอบ” ไม่ได้</strong><p>ยังไม่มีผลและ PDF ตรวจความซ้ำจากภายนอกของร่างเล่มฉบับที่ ${item.version} ผลของฉบับอื่นใช้แทนไม่ได้</p>`)
  return callout('neutral', '<strong>รอผลพิจารณาสิทธิ์สอบของผู้มีอำนาจ</strong>')
}

function examDecisions(item, role) {
  const parts = []
  if (item.advisor) parts.push(`<div class="stack"><h3>ผลของที่ปรึกษา</h3><p>${badge(item.advisor.outcome === 'certified' ? 'ok' : 'warn', item.advisor.outcome === 'certified' ? 'รับรองคำขอฉบับนี้' : 'ส่งกลับให้แก้ไข')} <span class="small muted">${esc(item.advisor.at)}</span></p>${item.advisor.note ? `<p>${esc(item.advisor.note)}</p>` : ''}${item.advisor.outcome === 'certified' ? fileList(item.version, [['เอกสารที่ที่ปรึกษาลงนาม', '240 KB']]) : ''}</div>`)
  if (item.documents) parts.push(`<div class="stack"><h3>ผลตรวจเอกสาร</h3><p>${badge(item.documents.outcome === 'complete' ? 'ok' : 'warn', item.documents.outcome === 'complete' ? 'เอกสารครบ' : 'ส่งกลับให้แก้ไขเอกสาร')} <span class="small muted">${esc(item.documents.at)}</span></p><p>${esc(item.documents.note)}</p></div>`)
  if (item.eligibility && role !== 'advisor') parts.push(`<div class="stack"><h3>ผลพิจารณาสิทธิ์สอบ</h3><p>${statusBadge(item)} <span class="small">ผู้พิจารณาตามหลักฐาน: ${esc(item.eligibility.authority)}</span></p><p>${esc(item.eligibility.note)}</p>${fileList(item.version, [['หลักฐานผลพิจารณาสิทธิ์สอบ', '180 KB']])}</div>`)
  return parts.join('')
}

const examFileRows = (item) => fileList(item.version, EXAM_FILES.map(([, label], i) => [label, ['310 KB', '2.4 MB', '620 KB'][i]]))

function examVersionCard(item, role, showBlocker = true) {
  const old = item !== latestExam()
  return `<section class="card ${old ? '' : 'primary-task'}">
    <div class="row"><h2>ฉบับที่ ${item.version} ${old ? '' : '· ฉบับปัจจุบัน'}</h2>${statusBadge(item)}</div>
    ${facts([['โครงงาน', esc(`${PROJECT.code} · ${PROJECT.name}`)], ['ยื่นเมื่อ', esc(item.submittedAt)]])}
    ${examSteps(item, role)}
    ${old || !showBlocker ? '' : examBlocker(item, role)}
    <h3>ไฟล์ของฉบับนี้</h3>${examFileRows(item)}
    ${examDecisions(item, role)}
  </section>`
}

const examHistory = (role) => data.exam.length > 1 ? `<details><summary>ประวัติฉบับก่อนหน้า (${data.exam.length - 1})</summary><div class="stack">${data.exam.slice(0, -1).reverse().map((item) => examVersionCard(item, role)).join('')}</div></details>` : ''

function studentExam() {
  const item = latestExam()
  const resubmit = returned(item) ? card(`ส่งคำขอฉบับแก้ไข (ฉบับที่ ${item.version + 1})`, form('exam-submit',
    field({ name: 'title', label: 'ชื่อโครงงาน', maxlength: 200, value: PROJECT.name }) +
    EXAM_FILES.map(([kind, label]) => pdfField(kind, label)).join(''), 'ส่งฉบับแก้ไข'), 'primary-task') : ''
  return pageHead('คำขอสอบโครงงาน', 'เห็นสถานะ สิ่งที่ต้องทำ และไฟล์ของฉบับปัจจุบันก่อน ฉบับเก่าอยู่ในประวัติ', '/student/exam-requests', 'built') +
    resubmit + examVersionCard(item, 'student') + examHistory('student') +
    card('ขั้นหลังสอบ', '<p>กำหนดสอบ ผลสอบ การแก้หลังสอบ และการส่งเล่ม แสดงต่อจากฉบับที่มีสิทธิ์สอบในหน้าเดียวกัน</p>') +
    notBuilt('ส่งหลักฐานการเข้าเล่มและส่งให้อาจารย์', 'ยังไม่มีหน้าจอ API หรือการตรวจรับ', 'PLAN-10 (FR-13.02–13.04)')
}

function advisorExam() {
  const item = latestExam()
  const waiting = !item.advisor
  const rows = [{ id: 'CP-07', name: `คำขอของ ${PROJECT.code}`, cells: [PROJECT.code, `ฉบับ ${item.version}`, esc(item.submittedAt), statusBadge(item)] }]
  const decision = waiting ? card(`การพิจารณาของที่ปรึกษา · ฉบับ ${item.version}`,
    `<div class="tabs" role="group" aria-label="เลือกการดำเนินการ"><button type="button" class="btn" data-action="mode" data-id="certify" aria-pressed="${ui.mode !== 'return'}">รับรองพร้อมเอกสารลงนาม</button><button type="button" class="btn" data-action="mode" data-id="return" aria-pressed="${ui.mode === 'return'}">ส่งกลับให้แก้ไข</button></div>` +
    (ui.mode === 'return'
      ? form('advisor-return', field({ name: 'note', label: 'ข้อเสนอแนะสำหรับนักศึกษา', type: 'textarea', hint: '1–2,000 ตัวอักษร' }), 'ส่งคำขอกลับ')
      : form('advisor-certify', pdfField('signed', 'เอกสารที่ลงลายเซ็นแล้ว', 'ลงนามด้วยวิธีที่สะดวก ขนาดไม่เกิน 5 MiB') + field({ name: 'note', label: 'หมายเหตุ', type: 'textarea', required: false }) + checkField('confirmed', `ฉันตรวจแล้วว่า PDF มีลายเซ็นรับรองและตรงกับคำขอและร่างเล่มฉบับที่ ${item.version}`), 'ยืนยันรับรองคำขอ')), 'primary-task') : ''
  return pageHead('รับรองคำขอสอบ', 'คิวอยู่ด้านซ้าย เลือกแล้วเห็นไฟล์และปุ่มตัดสินใจในที่เดียว', '/advisor/exam-requests', 'built') +
    `<div class="tabs" role="group" aria-label="รายการที่แสดง"><button type="button" class="btn" data-action="queue-view" data-id="pending" aria-pressed="${ui.queue !== 'all'}">รอฉันพิจารณา</button><button type="button" class="btn" data-action="queue-view" data-id="all" aria-pressed="${ui.queue === 'all'}">ทุกฉบับของโครงงานที่ดูแล</button></div>` +
    (!waiting && ui.queue !== 'all' ? emptyState('ไม่มีคำขอสอบที่รอคุณพิจารณา', 'ดูฉบับที่พิจารณาแล้วได้ที่ “ทุกฉบับของโครงงานที่ดูแล”')
      : `<div class="split">${card('', queueTable({ caption: 'คิวคำขอสอบ', columns: ['กลุ่ม', 'ฉบับ', 'ยื่นเมื่อ', 'สถานะ'], rows, selected: 'CP-07', action: 'noop' }) + '<p class="small muted">รายการโหลดเพิ่มทีละหน้า ไม่แสดงยอดรวมเพราะ API ปัจจุบันไม่ได้นับให้</p>')}
         <div class="stack">${decision}${examVersionCard(item, 'advisor')}${examHistory('advisor')}</div></div>`)
}

function similarityPanel(item) {
  const list = item.similarity.length ? `<ul class="stack">${item.similarity.map((s, i) => `<li><strong>ครั้งที่ ${i + 1}</strong> · ร้อยละ ${esc(s.percent)} · ${esc(s.outcome === 'acceptable' ? 'พิจารณาแล้วยอมรับได้' : 'พิจารณาให้กลับแก้ไข')} · ${esc(s.considerer)}${fileList(item.version, [[`รายงานผลตรวจ ครั้งที่ ${i + 1}`, '96 KB']])}${s.outcome === 'revision_required' ? callout('warn', '<p class="small">ผลล่าสุดระบุให้แก้ไข ระบบปัจจุบันยังนับเป็นหลักฐาน ผู้รับผิดชอบต้องพิจารณาเอง (กติกาเตือน/ห้ามรอเจ้าของยืนยัน)</p>') : ''}</li>`).join('')}</ul>` : `<p class="muted">ยังไม่มีผลตรวจของร่างเล่มฉบับที่ ${item.version}</p>`
  const record = item.advisor?.outcome === 'certified' && !item.eligibility ? `<details ${item.documents?.outcome === 'complete' && !item.similarity.length ? 'open' : ''}><summary>บันทึกผลตรวจความซ้ำของฉบับที่ ${item.version}</summary><div class="stack">${form('similarity',
    field({ name: 'percent', label: 'ร้อยละความซ้ำตามรายงาน (0–100)', type: 'number', hint: 'ระบบไม่ใช้ค่านี้ตัดสินสิทธิ์สอบ' }) +
    field({ name: 'outcome', label: 'ผลพิจารณาของผู้รับผิดชอบ', type: 'select', options: [['acceptable', 'พิจารณาแล้วยอมรับได้'], ['revision_required', 'พิจารณาให้กลับแก้ไข']] }) +
    field({ name: 'considerer', label: 'ชื่อหรือตำแหน่งผู้พิจารณา', maxlength: 200 }) +
    field({ name: 'note', label: 'รายละเอียดการพิจารณา', type: 'textarea' }) +
    pdfField('report', 'รายงานผลตรวจจากภายนอก', 'บันทึกแล้วแก้หรือลบไม่ได้ หากผิดให้บันทึกครั้งใหม่'), 'บันทึกผลตรวจความซ้ำ')}</div></details>` : ''
  return card('ผลตรวจความซ้ำจากภายนอก', `<p class="small">${badge('neutral', 'เฉพาะผู้ดูแลรายวิชา')}</p>${list}${record}`)
}

function managerExam() {
  const item = [...data.exam].reverse().find((v) => v.advisor?.outcome === 'certified' || v.documents)
  const head = pageHead('คำขอสอบและกำหนดสอบ', 'คิวแยกจากรายละเอียด เห็นสิ่งที่ขาดก่อนฟอร์มตัดสินใจ', '/course-manager/exam-requests', 'built')
  const filter = `<div class="row"><p class="small muted">คิวแสดงคำขอที่ที่ปรึกษารับรองแล้ว</p>${needsApi('กรองตามขั้น/ค้นกลุ่มทั้งคิว')}</div>`
  if (!item) return head + filter + emptyState('ยังไม่มีคำขอสอบที่ที่ปรึกษารับรองแล้ว', 'สลับไปบัญชีหลายบทบาท > อาจารย์ที่ปรึกษา แล้วรับรองฉบับที่ 2 เพื่อให้คำขอเข้าคิวนี้')
  const rows = [{ id: 'CP-07', name: `คำขอของ ${PROJECT.code}`, cells: [PROJECT.code, `ฉบับ ${item.version}`, statusBadge(item), esc(!item.documents ? 'ตรวจเอกสาร' : item.documents.outcome === 'returned' || item.eligibility ? '—' : item.similarity.length ? 'บันทึกผลสิทธิ์สอบ' : 'บันทึกผลตรวจความซ้ำ')] }]
  const latest = item === latestExam()
  let decision = ''
  if (latest && item.advisor?.outcome === 'certified' && !item.documents) {
    decision = card('บันทึกผลตรวจเอกสาร', form('documents',
      field({ name: 'outcome', label: 'ผลตรวจเอกสาร', type: 'select', options: [['complete', 'เอกสารครบ'], ['returned', 'ส่งกลับให้แก้ไข']] }) +
      field({ name: 'note', label: 'หมายเหตุหรือสิ่งที่ต้องแก้ไข', type: 'textarea', hint: '1–2,000 ตัวอักษร' }), 'บันทึกผลตรวจเอกสาร'), 'primary-task')
  } else if (latest && item.documents?.outcome === 'complete' && !item.eligibility) {
    const ready = item.similarity.length > 0
    decision = card('บันทึกผลพิจารณาสิทธิ์สอบ', form('eligibility',
      field({ name: 'outcome', label: 'ผลตามหลักฐาน', type: 'select', hint: ready ? '' : 'ตัวเลือก “มีสิทธิ์สอบ” ปิดจนกว่าจะมีผลตรวจความซ้ำของฉบับนี้', options: [['eligible', 'มีสิทธิ์สอบ', !ready], ['ineligible', 'ไม่มีสิทธิ์สอบ']] }) +
      field({ name: 'authority', label: 'ชื่อหรือตำแหน่งผู้พิจารณาตามหลักฐาน', maxlength: 200 }) +
      field({ name: 'note', label: 'รายละเอียดผลพิจารณา', type: 'textarea' }) +
      pdfField('evidence', 'หลักฐานผลพิจารณา', 'ใช้เอกสารจากผู้มีอำนาจพิจารณา ขนาดไม่เกิน 5 MiB'), 'บันทึกผลพิจารณา'), 'primary-task')
  }
  const after = item.eligibility?.outcome === 'eligible' ? card('กรรมการและกำหนดสอบ', '<p>กรอกประธาน กรรมการในหลักสูตรอย่างน้อย 2 คน และที่ปรึกษาอย่างน้อย 1 คน รวมไม่เกิน 10 คน วัน เวลา สถานที่ และหลักฐานแต่งตั้ง</p><p class="small muted">ต้นแบบนี้ยังไม่จำลองฟอร์มกำหนดสอบ หน้าจริงมีแล้ว</p>') : ''
  return head + filter + `<div class="split">${card('', queueTable({ caption: 'คิวคำขอสอบในรายวิชา', columns: ['กลุ่ม', 'ฉบับ', 'สถานะ', 'ขั้นถัดไปของฉัน'], rows, selected: 'CP-07', action: 'noop' }))}
    <div class="stack">${latest ? '' : callout('warn', '<p>นักศึกษาส่งฉบับใหม่แล้ว ฉบับนี้บันทึกเพิ่มไม่ได้ ฉบับใหม่จะเข้าคิวเมื่อที่ปรึกษารับรอง</p>')}${examBlocker(item, 'manager')}${item.documents?.outcome === 'complete' && !item.similarity.length ? similarityPanel(item) + decision : decision + similarityPanel(item)}${after}${examVersionCard(item, 'manager', false)}</div></div>`
}

/* ---------- รายงานและ PLAN-12 ---------- */
const reportRounds = () => ({
  1: { status: ['ok', 'ที่ปรึกษารับรองแล้ว'], note: 'ผู้ดูแลรายวิชาบันทึกว่าตรวจแล้ว', next: '', versions: [[2, '20 ต.ค. 2569 09:30 น.', 'ที่ปรึกษารับรองแล้ว', 'รอบต้นทาง 1 · ใช้ช่วงรับรอบ 1', 'ส่งภายในช่วงรับของรอบ 1', true], [1, '12 ต.ค. 2569 18:05 น.', 'ที่ปรึกษาส่งกลับให้แก้ไข', 'รอบต้นทาง 1 · ใช้ช่วงรับรอบ 1', 'ส่งภายในช่วงรับของรอบ 1', false]] },
  2: { status: ['warn', 'ที่ปรึกษาส่งกลับให้แก้ไข'], note: 'ข้อเสนอแนะ: เพิ่มผลทดสอบการจองซ้อนและปรับแผนงานรอบถัดไป', next: 'ส่งได้ผ่านช่วงรับรอบ 3 ปิดเมื่อ 15 ธ.ค. 2569 16:00 น. โดยยังนับเป็นรายงานรอบ 2', versions: [[1, '14 พ.ย. 2569 12:00 น.', 'ที่ปรึกษาส่งกลับให้แก้ไข', 'รอบต้นทาง 2 · ใช้ช่วงรับรอบ 2', 'ส่งภายในช่วงรับของรอบ 2', false]] },
  3: { status: ['neutral', 'ยังไม่ได้ส่งรายงาน'], note: '', next: 'เปิดรับรายงานรอบ 3 ปิดเมื่อ 15 ธ.ค. 2569 16:00 น.', versions: [] },
})

function studentReports() {
  const rounds = reportRounds()
  const n = ui.round ?? 2
  const r = rounds[n]
  const closed = ui.afterRound3
  const sent = ui.reportSent && n === 2
  const status = sent ? ['neutral', 'รอที่ปรึกษาตรวจ'] : r.status
  const blocked = closed && n !== 1
  const next = sent || n === 1 ? '' : blocked
    ? callout('danger', `<strong>ยังส่งไม่ได้: ช่วงรอบ 3 ปิดแล้ว</strong><p>รับเฉพาะข้อยกเว้นรายฉบับที่ที่ปรึกษาพิจารณา และยังไม่หมดอายุ ไม่ถูกยกเลิก ตรงรายการ</p>`)
    : callout('ok', `<strong>${esc(r.next)}</strong>`)
  const submit = !sent && !blocked && n !== 1 ? card(n === 2 ? 'ส่งฉบับแก้ไข' : 'ส่งรายงานให้ที่ปรึกษา', form('report-submit',
    field({ name: 'progress', label: 'สรุปผลการดำเนินงาน', type: 'textarea', hint: '1–2,000 ตัวอักษร' }) +
    field({ name: 'next', label: 'งานที่จะทำต่อ', type: 'textarea', hint: '1–2,000 ตัวอักษร' }) +
    pdfField('pdf', 'ไฟล์รายงาน ENG.P.01 และ ENG.P.02', 'รวมทั้งสองแบบเป็น PDF เดียว ขนาดไม่เกิน 5 MiB'), n === 2 ? 'ส่งฉบับแก้ไข' : 'ส่งรายงานให้ที่ปรึกษา'), 'primary-task') : ''
  const versions = sent ? [[2, 'เมื่อสักครู่ (จำลอง)', 'รอที่ปรึกษาตรวจ', 'รอบต้นทาง 2 · ใช้ช่วงรับรอบ 3', 'ส่งหลังช่วงรับรอบ 2 ปิด', false], ...r.versions] : r.versions
  return pageHead('รายงานโครงงาน 3 รอบ', 'เห็นสามรอบพร้อมกัน แล้วเปิดรอบที่ต้องทำ', '/student/reports', 'built') +
    `<div class="grid">${[1, 2, 3].map((k) => { const s = k === 2 && ui.reportSent ? ['neutral', 'รอที่ปรึกษาตรวจ'] : rounds[k].status; return `<button type="button" class="btn" data-action="round" data-id="${k}" aria-pressed="${k === n}">รอบ ${k} ${badge(...s)}</button>` }).join('')}</div>` +
    `<label class="choice"><input type="checkbox" data-action="after-round3" ${closed ? 'checked' : ''}><span class="small">ตัวอย่างของต้นแบบ: จำลองว่าช่วงรอบ 3 ปิดแล้ว</span></label>` +
    card(`รายงานรอบ ${n}`, `<div class="row">${badge(...status)}<span class="small muted">กำหนดส่งตามปฏิทินแสดงแยกจากช่วงรับจริง</span></div>${r.note && !sent ? callout(n === 2 ? 'warn' : 'neutral', `<p>${esc(r.note)}</p>`) : ''}${next}
      <details><summary>ช่วงรับรายงานของรายวิชา (เวลาไทย)</summary><div class="stack"><p>รอบ 1 · ปิดรับแล้ว · 1–25 ต.ค. 2569</p><p>รอบ 2 · ปิดรับแล้ว · 1–17 พ.ย. 2569</p><p>รอบ 3 · ${closed ? 'ปิดรับแล้ว' : 'เปิดรับอยู่'} · 1–15 ธ.ค. 2569 16:00 น.</p><p class="small muted">รับตั้งแต่เวลาเปิดจนถึงก่อนเวลาปิด ส่ง ณ เวลาปิดพอดีจะไม่รับ</p></div></details>`) +
    submit +
    card('ประวัติทุกฉบับของกลุ่ม', versions.length ? versions.map(([v, at, st, receipt, late, signed]) => `<details ${v === versions[0][0] ? 'open' : ''}><summary>ฉบับ ${v} · ${esc(st)}</summary><div class="stack">${facts([['ส่งเมื่อ', esc(at)], ['ช่วงรับ', esc(receipt)], ['ความล่าช้า', esc(late)]])}${fileList(v, [['ต้นฉบับ', '1.2 MB'], ['ฉบับรับรอง', signed ? '1.3 MB' : null]])}</div></details>`).join('') : '<p class="muted">ยังไม่มีรายงานสำหรับรอบนี้</p>')
}

function advisorReports() {
  const queue = data.reportQueue.filter((q) => !q.done)
  const selected = queue.find((q) => q.group === ui.selected) ?? queue[0]
  const detail = selected ? `<div class="stack">${card(`${selected.group} · รอบ ${selected.round} · ฉบับ ${selected.version}`,
    facts([['ส่งเมื่อ', esc(selected.at)], ['ช่วงรับ', esc(selected.receipt)], ['ความล่าช้า', esc(selected.late)]]) +
    `<h3>สรุปผลการดำเนินงาน</h3><p>${esc(selected.progress)}</p><h3>งานที่จะทำต่อ</h3><p>${esc(selected.next)}</p>${fileList(selected.version, [['ต้นฉบับ', '1.1 MB']])}`)}
    ${card('ผลการตรวจ', `<div class="tabs" role="group" aria-label="เลือกผลการตรวจ"><button type="button" class="btn" data-action="mode" data-id="certify" aria-pressed="${ui.mode !== 'return'}">แนบ PDF ที่เซ็นแล้ว</button><button type="button" class="btn" data-action="mode" data-id="return" aria-pressed="${ui.mode === 'return'}">ส่งกลับแก้ไข</button></div>` +
      (ui.mode === 'return'
        ? form('report-return', field({ name: 'feedback', label: 'ข้อเสนอแนะสำหรับนักศึกษา', type: 'textarea', hint: '1–2,000 ตัวอักษร' }), 'ส่งกลับให้นักศึกษาแก้ไข', `data-group="${selected.group}"`)
        : form('report-approve', pdfField('signedPdf', 'ไฟล์ PDF ที่ลงลายเซ็นแล้ว', 'เมื่อบันทึกแล้ว ผู้ดูแลรายวิชาจะเห็นฉบับนี้') + checkField('confirmed', `ฉันตรวจแล้วว่า PDF มีลายเซ็นรับรองและตรงกับรายงานรอบ ${selected.round} ฉบับ ${selected.version}`), 'บันทึก PDF รับรอง', `data-group="${selected.group}"`)), 'primary-task')}</div>` : ''
  return pageHead('ตรวจรายงานและข้อยกเว้น', 'คิวแบบตารางแทนตัวเลือกแบบดรอปดาวน์ เทียบหลายกลุ่มได้', '/advisor/reports', 'built') +
    (queue.length ? `<div class="split">${card('', queueTable({ caption: 'รายงานรอบ 2 ที่รอตรวจ', columns: ['กลุ่ม', 'ฉบับ', 'ส่งเมื่อ', 'ช่วงรับ'], rows: queue.map((q) => ({ id: q.group, name: `รายงานของ ${q.group}`, cells: [q.group, `ฉบับ ${q.version}`, esc(q.at), esc(q.late)] })), selected: selected.group, action: 'select' }))}${detail}</div>` : emptyState('ไม่มีรายงานที่รอตรวจ', 'เลือกรอบอื่นหรือโหลดคิวล่าสุด')) +
    card('ข้อยกเว้นรับรายงานหลังปิดรอบ 3', '<p>แยกเป็นแท็บของหน้าเดียวกัน ไม่ต่อท้ายคิว</p>' + callout('neutral', '<p>ช่วงรับรอบ 3 ของรายวิชานี้ยังไม่ปิด จึงยังบันทึกข้อยกเว้นไม่ได้</p>') + '<details><summary>ฟิลด์เมื่อบันทึกได้</summary><div class="stack"><p>โครงงาน · รอบต้นทาง · ฉบับที่ส่งได้ · เหตุผล · ขอบเขตที่อนุญาต · วันหมดอายุ (เวลาไทย) · ใช้ได้ครั้งเดียว · ยกเลิกได้เมื่อยังไม่ใช้</p></div></details>')
}

function managerReports() {
  const selected = data.managerReports.find((r) => r.group === ui.selected) ?? data.managerReports[0]
  const status = (r) => r.reviewed ? badge('ok', 'ตรวจแล้ว') : badge('neutral', 'รอผู้ดูแลรายวิชาตรวจ')
  return pageHead('รายงานที่รับรองแล้ว', 'เห็นเฉพาะฉบับล่าสุดที่ที่ปรึกษาแนบ PDF รับรอง', '/course-manager/reports', 'built') +
    card('ส่งออกและพิมพ์', '<div class="actions"><button type="button" class="btn" data-action="download" data-name="XLSX สถานะการส่ง">ดาวน์โหลด XLSX</button><button type="button" class="btn" data-action="download" data-name="PDF สรุปความก้าวหน้า">ดาวน์โหลด PDF สรุป</button><button type="button" class="btn" data-action="download" data-name="หน้าพิมพ์">เปิดหน้าพิมพ์</button></div>') +
    `<div class="split">${card('', queueTable({ caption: 'รายงานในรายวิชาที่ดูแล', columns: ['กลุ่ม', 'รอบ / ฉบับ', 'รับรองเมื่อ', 'สถานะ'], rows: data.managerReports.map((r) => ({ id: r.group, name: `รายงานของ ${r.group}`, cells: [r.group, `${r.round} / ${r.version}`, esc(r.certified), status(r)] })), selected: selected.group, action: 'select' }))}
     ${card(`${selected.group} · รอบ ${selected.round} · ฉบับ ${selected.version}`, `<div>${status(selected)}</div>${fileList(selected.version, [['ฉบับรับรอง', '1.3 MB']])}` + (selected.reviewed ? '<p class="muted">มีการบันทึกการตรวจรายงานรุ่นนี้แล้ว</p>' : form('manager-report', field({ name: 'note', label: 'หมายเหตุการตรวจ', type: 'textarea', required: false }), 'บันทึกว่าตรวจแล้ว', `data-group="${selected.group}"`)), 'primary-task')}</div>`
}

/* ---------- หน้าแรกของแต่ละพื้นที่ ---------- */
const taskCard = (title, tone, text, detail, href, action) => card('', `<div class="row"><h2>${esc(title)}</h2>${badge(tone, text)}</div><p>${esc(detail)}</p><div class="actions"><a class="btn btn-primary" href="${href}">${esc(action)}</a></div>`)

function studentHome() {
  const exam = latestExam()
  return pageHead('งานของฉัน', 'สิ่งที่ต้องทำก่อน แล้วจึงสิ่งที่รอคนอื่น', '/', 'polish') +
    '<h2>ต้องทำตอนนี้</h2><div class="grid">' +
    (ui.reportSent ? '' : taskCard('รายงานรอบ 2', 'warn', 'ส่งกลับให้แก้ไข', 'ส่งได้ผ่านช่วงรับรอบ 3 ถึง 15 ธ.ค. 2569 16:00 น.', '#/w/student/reports', 'แก้และส่งฉบับใหม่')) +
    (returned(exam) ? taskCard('คำขอสอบ', 'warn', 'ส่งกลับให้แก้ไข', `ฉบับ ${exam.version} ต้องส่งฉบับแก้ไข`, '#/w/student/exam', 'ดูเหตุผลและส่งใหม่') : '') +
    taskCard('รายงานรอบ 3', 'neutral', 'ยังไม่ได้ส่ง', 'เปิดรับถึง 15 ธ.ค. 2569 16:00 น.', '#/w/student/reports', 'ดูรอบ 3') +
    '</div><h2>กำลังรอผู้อื่น</h2><div class="grid">' +
    (returned(exam) ? '' : card('', `<div class="row"><h2>คำขอสอบ ฉบับ ${exam.version}</h2>${statusBadge(exam)}</div><a href="#/w/student/exam">ติดตามขั้นตอน</a>`)) +
    (ui.reportSent ? card('', `<div class="row"><h2>รายงานรอบ 2</h2>${badge('neutral', 'รอที่ปรึกษาตรวจ')}</div><a href="#/w/student/reports">ดูประวัติ</a>`) : '') +
    '</div>' + card('ข่าวและกำหนดการรายวิชา', '<p>คงส่วนประกาศและปฏิทินเดิม วางต่อจากงานของฉัน</p>') +
    callout('neutral', `<p class="small">การรวมงานข้ามโมดูลเป็นรายการเดียวทำบางส่วนได้ด้วย API เดิมหลายคำขอ ${needsApi('สรุปงานค้างรวมและจำนวน')}</p>`)
}

function advisorHome() {
  const queue = data.reportQueue.filter((q) => !q.done)
  const exam = latestExam()
  const block = (title, rows, href) => card(title, rows.length ? `<ul class="stack">${rows.join('')}</ul><a class="btn" href="${href}">เปิดคิว</a>` : '<p class="muted">ไม่มีรายการรอคุณ</p>')
  return pageHead('งานรอฉัน', 'รายการแรกของแต่ละคิว เรียงตามงานที่ต้องตัดสินใจ', '/', 'polish') + '<div class="grid">' +
    block('รายงานรอตรวจ', queue.slice(0, 3).map((q) => `<li><strong>${q.group}</strong> · รอบ ${q.round} ฉบับ ${q.version}<br><span class="small muted">${esc(q.late)}</span></li>`), '#/w/advisor/reports') +
    block('คำขอสอบรอรับรอง', exam.advisor ? [] : [`<li><strong>${PROJECT.code}</strong> · ฉบับ ${exam.version}<br><span class="small muted">ยื่น ${esc(exam.submittedAt)}</span></li>`], '#/w/advisor/exam') +
    block('ฉบับแก้หลังสอบ', ['<li><strong>CP-02</strong> · ฉบับ 1 รอตรวจรายข้อ</li>'], '#/w/advisor/corrections') +
    block('เล่มรอตรวจ', ['<li><strong>CP-02</strong> · เล่มฉบับ 1</li>'], '#/w/advisor/theses') + '</div>' +
    callout('neutral', `<p class="small">ไม่แสดงตัวเลขรวม เพราะคิวปัจจุบันแบ่งหน้าด้วย cursor และฉบับแก้/เล่มต้องเลือกโครงงานก่อน ${needsApi('คิวรวมข้ามโมดูลและจำนวน')}</p>`)
}

function managerHome() {
  const waiting = data.managerReports.filter((r) => !r.reviewed)
  const exam = [...data.exam].reverse().find((v) => v.advisor?.outcome === 'certified')
  return pageHead('ภาพรวมรายวิชา', `${PROJECT.course} · ภาคเรียน ${PROJECT.term}`, '/', 'polish') + '<div class="grid">' +
    card('ช่วงรับรายงาน', `<p>${badge('ok', 'รอบ 3 เปิดรับอยู่')}</p><p class="small">ปิด 15 ธ.ค. 2569 16:00 น.</p><a class="btn" href="#/w/manager/setup">ตั้งค่าช่วงรับ</a>`) +
    card('รายงานรอตรวจ', waiting.length ? `<ul class="stack">${waiting.map((r) => `<li><strong>${r.group}</strong> · รอบ ${r.round}</li>`).join('')}</ul><a class="btn" href="#/w/manager/reports">เปิดคิว</a>` : '<p class="muted">ไม่มีรายการรอตรวจในหน้าที่โหลด</p>') +
    card('คำขอสอบที่รับรองแล้ว', exam && !exam.eligibility ? `<p><strong>${PROJECT.code}</strong> ${statusBadge(exam)}</p><a class="btn" href="#/w/manager/exam">เปิดคิว</a>` : '<p class="muted">ไม่มีคำขอที่รอคุณ</p><a href="#/w/manager/exam">เปิดคำขอทั้งหมด</a>') +
    card('อนุมัติเข้าเล่ม', '<p><strong>CP-02</strong> · เล่มที่ที่ปรึกษารับรอง</p><a class="btn" href="#/w/manager/theses">เปิดคิว</a>') + '</div>' +
    callout('neutral', `<p class="small">ยังไม่มีแดชบอร์ดจำนวนงานทั้งรายวิชา ${needsApi('สรุปจำนวนตามสถานะ (F-17 / PLAN-19)')}</p>`)
}

function examinerHome() {
  const assigned = ui.selected !== 'CP-05'
  const rows = [['CP-02', '8 ธ.ค. 2569 09:00 น.', 'ห้อง SE-301', 'ได้รับมอบหมายให้บันทึกผล'], ['CP-05', '9 ธ.ค. 2569 13:00 น.', 'ห้อง SE-302', 'ดูกำหนดและเอกสาร']].map(([g, at, room, duty]) => ({ id: g, name: `กำหนดสอบของ ${g}`, cells: [g, at, room, duty] }))
  const group = assigned ? 'CP-02' : 'CP-05'
  return pageHead('งานสอบของฉัน', 'วัน เวลา สถานที่ และหน้าที่ของฉันเห็นในตารางเดียว', '/examiner/exam-schedules', 'built') +
    `<div class="split">${card('', queueTable({ caption: 'กำหนดสอบฉบับปัจจุบันที่ได้รับมอบหมาย', columns: ['กลุ่ม', 'วันเวลา', 'สถานที่', 'หน้าที่'], rows, selected: group, action: 'select' }))}
    <div class="stack">${card(`กำหนดสอบ ${group} · ฉบับ 1`, facts([['ประธาน', 'อาจารย์ สมมติ ก'], ['กรรมการ', 'อาจารย์ สมมติ ข, ค'], ['ที่ปรึกษา', 'อาจารย์ สมมติ ง']]) + fileList(1, [['หลักฐานแต่งตั้งฉบับปัจจุบัน', '150 KB']]))}
    ${assigned ? card('บันทึกผลสอบ', form('exam-result', field({ name: 'outcome', label: 'ผลสอบตามเอกสาร', type: 'select', options: [['passed', 'ผ่าน'], ['revise', 'ผ่านโดยต้องแก้ไข'], ['failed', 'ไม่ผ่าน']] }) + field({ name: 'note', label: 'ระบุสิ่งที่ต้องแก้ไขหรือเหตุผลเมื่อผลสอบไม่ผ่าน', type: 'textarea', required: false }) + pdfField('assessment', 'เอกสารประเมิน', 'รวมแบบผลสอบและเอกสารประเมินเป็น PDF เดียว ไม่เกิน 5 MiB'), 'บันทึกผลสอบ'), 'primary-task')
      : callout('neutral', '<strong>คุณไม่ได้รับมอบหมายให้บันทึกผลของกำหนดนี้</strong><p class="small">เปิดกำหนดและหลักฐานได้ตามสิทธิ์ สิทธิ์สิ้นสุดเมื่อเปลี่ยนกรรมการ</p>')}</div></div>`
}

function adminHome() {
  const user = data.users.find((u) => u.id === ui.selected) ?? data.users[0]
  const rows = data.users.map((u) => ({ id: u.id, name: u.account, cells: [esc(u.name), esc(u.account), u.roles.map((r) => badge('info', WORKSPACES[r].label)).join(' ')] }))
  return pageHead('บัญชีและบทบาท', 'ค้นบัญชีก่อน รายการบทบาทของระบบย้ายไปเป็นข้อมูลอ้างอิงพับได้', '/admin/roles', 'built') +
    callout('neutral', '<p class="small">ผู้ดูแลระบบเทคนิคจัดการบัญชีและบทบาท บทบาทนี้ไม่เปิดเอกสารส่วนตัวของโครงงาน</p>') +
    card('ค้นหาบัญชีผู้ใช้', '<div class="field"><label for="q">ชื่อบัญชีหรือชื่อที่แสดง</label><input id="q" type="search" value="demo" aria-describedby="q-hint"><span class="hint" id="q-hint">กรอกคำค้น 2–100 ตัวอักษร (ผลในต้นแบบคงที่)</span></div>') +
    `<div class="split">${card('', queueTable({ caption: 'ผลค้นหา', columns: ['ชื่อที่แสดง', 'บัญชี', 'บทบาทปัจจุบัน'], rows, selected: user.id, action: 'select' }))}
    ${card(`เปลี่ยนบทบาทของ ${user.account}`, form('role-change', field({ name: 'action', label: 'การดำเนินการ', type: 'select', options: [['grant', 'มอบหมายบทบาท'], ['revoke', 'ถอนบทบาท']] }) + field({ name: 'role', label: 'บทบาท', type: 'select', options: Object.entries(WORKSPACES).map(([k, w]) => [k, w.label]) }) + field({ name: 'reason', label: 'เหตุผล', type: 'textarea', maxlength: 500, hint: '1–500 ตัวอักษร' }), 'ตรวจรายการก่อนยืนยัน', `data-user="${user.id}"`), 'primary-task')}</div>` +
    `<details><summary>บทบาทที่ระบบรองรับ 6 บทบาท</summary><div class="stack"><ul>${Object.values(WORKSPACES).map((w) => `<li>${w.label} <code>${w.code}</code></li>`).join('')}</ul></div></details>`
}

function viewerHome() {
  return pageHead('ชมผลงานของนักศึกษา', 'แนวหน้าจอสำหรับผู้ชมที่ยืนยันสถานะแล้ว', 'ยังไม่มี route', 'missing') +
    notBuilt('ผู้ชม Portfolio ภายใน', 'มีรหัสบทบาทในระบบ แต่ยังไม่มีหน้า API หรือการยืนยันสถานะ การตั้งค่าแชร์ของเจ้าของยังไม่เปิดให้ใครอ่าน', 'PLAN-11 (FR15) และรอวิธียืนยัน/เพิกถอนสถานะจากคู่ทีม') +
    `<section class="not-built" aria-label="ภาพร่างที่ยังใช้ไม่ได้"><h2>ภาพร่าง: รายการผลงานที่เจ้าของเปิด</h2><p>ชื่อผลงาน · บทบาทของเจ้าของ · ทักษะ · ไฟล์ PDF เฉพาะเมื่อเจ้าของเปิดแยก</p><p class="small">ไม่มีเอกสารวิชา คะแนน หรือข้อเสนอแนะ ไม่มีขั้นขออนุมัติผู้ชมรายคน</p><div class="actions"><button type="button" class="btn" disabled>เปิดชม (ยังใช้ไม่ได้)</button></div></section>`
}

/* ---------- เอกสารย้อนหลัง ---------- */
const DOC_TYPES = { student: ['รายงานโครงงาน', 'คำขอทำโครงงานต่อ', 'คำขอสอบ', 'หลักฐานแต่งตั้งกรรมการ', 'ฉบับแก้ไขหลังสอบ', 'เล่มโครงงาน'], manager: ['รายงานโครงงาน', 'คำขอทำโครงงานต่อ', 'คำขอสอบ', 'ผลตรวจความซ้ำจากภายนอก', 'หลักฐานแต่งตั้งกรรมการ', 'ฉบับแก้ไขหลังสอบ', 'เล่มโครงงาน'], advisor: ['รายงานโครงงาน', 'คำขอสอบ', 'หลักฐานแต่งตั้งกรรมการ', 'ฉบับแก้ไขหลังสอบ', 'เล่มโครงงาน'], examiner: ['หลักฐานแต่งตั้งกรรมการ', 'ฉบับแก้ไขหลังสอบ'] }

function documentsPage(role) {
  const types = DOC_TYPES[role]
  const chosen = types.includes(ui.docType) ? ui.docType : ''
  const docs = []
  if (role === 'student' || role === 'manager' || role === 'advisor') {
    for (const item of [...data.exam].reverse()) {
      if (role === 'manager' && !(item.advisor?.outcome === 'certified' || item.documents)) continue
      const files = EXAM_FILES.map(([, label]) => [label, '—'])
      files.push(['เอกสารที่ที่ปรึกษาลงนาม', item.advisor?.outcome === 'certified' ? '240 KB' : null])
      if (role !== 'advisor') files.push(['หลักฐานผลพิจารณาสิทธิ์สอบ', item.eligibility ? '180 KB' : null])
      docs.push({ type: 'คำขอสอบ', version: item.version, at: item.submittedAt, status: examStatus(item), href: `#/w/${role}/exam`, files: files.map(([l, s]) => [l, s === '—' ? '310 KB' : s]) })
      if (role === 'manager') item.similarity.forEach((s, i) => docs.push({ type: 'ผลตรวจความซ้ำจากภายนอก', version: item.version, at: 'เมื่อสักครู่ (จำลอง)', status: [s.outcome === 'acceptable' ? 'ok' : 'warn', s.outcome === 'acceptable' ? 'พิจารณาแล้วยอมรับได้' : 'พิจารณาให้กลับแก้ไข'], href: '#/w/manager/exam', files: [[`รายงานผลตรวจภายนอก ครั้งที่ ${i + 1}`, '96 KB']] }))
    }
  }
  if (role === 'student') docs.push({ type: 'รายงานโครงงาน', version: 2, at: '20 ต.ค. 2569 09:30 น.', status: ['ok', 'ที่ปรึกษารับรองแล้ว'], href: '#/w/student/reports', files: [['ต้นฉบับ', '1.2 MB'], ['ฉบับรับรอง', '1.3 MB']] })
  if (role === 'manager') docs.push({ type: 'รายงานโครงงาน', version: 2, at: '20 ต.ค. 2569 09:30 น.', status: ['ok', 'ที่ปรึกษารับรองแล้ว'], href: '#/w/manager/reports', files: [['ฉบับรับรอง', '1.3 MB']] })
  if (role === 'examiner') docs.push({ type: 'หลักฐานแต่งตั้งกรรมการ', version: 1, at: '25 พ.ย. 2569 10:00 น.', status: ['info', 'ฉบับปัจจุบัน'], href: '#/w/examiner/home', files: [['หลักฐานแต่งตั้ง', '150 KB']] })
  const shown = docs.filter((d) => !chosen || d.type === chosen)
  return pageHead('เอกสารย้อนหลัง', 'ชื่อชนิดเอกสารและสถานะใช้คำเดียวกับหน้าโมดูล และลิงก์กลับไปหน้างานได้', '/documents', 'built') +
    card('', `<div class="grid"><div class="field"><label for="doc-project">โครงงาน</label><select id="doc-project"><option>${PROJECT.code} · ${PROJECT.course} · เทอม ${PROJECT.term}</option></select></div><div class="field"><label for="doc-type">ประเภทเอกสาร (${types.length})</label><select id="doc-type" data-action="doc-type"><option value="">ทุกประเภท</option>${types.map((t) => `<option ${t === chosen ? 'selected' : ''}>${t}</option>`).join('')}</select></div></div><p class="small muted">เอกสารประเมินภายในและกรณีพิเศษเปิดจากหน้าของงานนั้น</p>`) +
    (shown.length ? shown.map((d) => `<details ${d === shown[0] ? 'open' : ''}><summary>${esc(d.type)} · ฉบับ ${d.version} · ${esc(d.status[1])}</summary><div class="stack"><div class="row">${badge(...d.status)}<span class="small muted">${esc(d.at)}</span></div>${fileList(d.version, d.files)}<p><a href="${d.href}">เปิดหน้างานของเอกสารนี้</a></p></div></details>`).join('') : emptyState('ยังไม่มีเอกสารประเภทนี้ที่คุณเปิดได้', 'ข้อมูลตัวอย่างของต้นแบบมีเพียงบางประเภท'))
}

/* ---------- หน้ารอง: โครงหน้าเดียวกัน ยังไม่จำลองการบันทึก ---------- */
const readonlyNote = '<p class="small muted">หน้ารองของต้นแบบแสดงโครงหน้าเท่านั้น ไม่จำลองการบันทึก ฟังก์ชันตามป้ายด้านบน</p>'
function simplePage(title, description, route, state, columns, rows, detail, extra = '') {
  return pageHead(title, description, route, state) + `<div class="split">${card('', queueTable({ caption: title, columns, rows: rows.map((cells, i) => ({ id: String(i), name: cells[0], cells })), selected: '0', action: 'noop' }) + readonlyNote)}${detail}</div>` + extra
}

function continuationPage(role) {
  const manager = role === 'manager'
  return simplePage(manager ? 'พิจารณาคำขอทำโครงงานต่อ' : 'คำขอทำโครงงานต่อ', 'โครงเดียวกับคำขอสอบ: สถานะ ไฟล์ และฟอร์มของขั้นปัจจุบัน', manager ? '/course-manager/continuation' : '/student/continuation', 'polish',
    ['กลุ่ม', 'ฉบับ', 'สถานะ'], [[PROJECT.code, 'ฉบับ 1', badge('neutral', 'รอผู้ดูแลรายวิชาบันทึกผล')]],
    card('คำขอฉบับ 1', fileList(1, [['แบบคำขอและเอกสารประกอบ', '900 KB'], ['หลักฐานผลพิจารณา', null]])),
    notBuilt('ผลประเมินทำต่อของที่ปรึกษาและข้อยกเว้น', 'ยังไม่มีการเก็บเกณฑ์ ผลประเมิน หรือเอกสารของที่ปรึกษา เกณฑ์ 80% ยังรอรับรองการตีความ', 'PLAN-14 (FR-06.03–06.05)'))
}

function thesisPage(role) {
  const advisor = role === 'advisor'
  return simplePage(advisor ? 'ตรวจและรับรองเล่ม' : 'อนุมัติเข้าเล่ม', advisor ? 'ตรวจตามเช็กลิสต์ที่ผูกกับเล่มฉบับที่ตรวจ' : 'พิจารณาเล่มฉบับที่ที่ปรึกษารับรองแล้ว', advisor ? '/advisor/theses' : '/course-manager/theses', 'polish',
    ['กลุ่ม', 'ฉบับ', 'สถานะ'], [['CP-02', 'ฉบับ 1', badge('neutral', advisor ? 'รอที่ปรึกษาตรวจ' : 'ที่ปรึกษารับรองแล้ว')]],
    card('เล่มฉบับ 1', fileList(1, [['PDF เล่ม', '4.1 MB']]) + `<h3>เช็กลิสต์ 5 หมวด</h3><ol>${THESIS_ITEMS.map((t) => `<li>${t}</li>`).join('')}</ol><p class="small muted">หน้าจริงให้เลือกผลรายข้อ ข้อที่ต้องแก้ไขหรือไม่เกี่ยวข้องต้องระบุเหตุผล</p>`),
    notBuilt('เกณฑ์ครบ 5 หมวดตามที่ยืนยันและแสดงรุ่นเช็กลิสต์ก่อนบันทึก', 'ต้องทวนและเติมก่อนปรับหน้านี้', 'PLAN-14 (FR-12.02–12.03)') + (advisor ? '' : notBuilt('ตรวจรับหลักฐานส่งเล่มสมบูรณ์', 'ยังไม่มีหน้าจอและ API', 'PLAN-10 (FR-13.02–13.04)')))
}

const correctionsPage = () => simplePage('ตรวจแก้ไขหลังสอบ', 'รายการแก้ไขรายข้อคู่กับ PDF ฉบับล่าสุด', '/advisor/exam-corrections', 'polish',
  ['กลุ่ม', 'ฉบับ', 'สถานะ'], [['CP-02', 'ฉบับ 1', badge('neutral', 'รอตรวจ')]],
  card('รายการแก้ไขหลังสอบ', '<ol><li>เพิ่มผลทดสอบผู้ใช้พร้อมกัน</li><li>แก้การอ้างอิงบทที่ 2</li></ol>' + fileList(1, [['PDF ฉบับแก้ไข', '3.2 MB']])),
  notBuilt('กำหนดครบกำหนดกรณี I ตามเอกสาร', 'กรณี I ใช้วันเริ่มและครบกำหนดตามเอกสารอนุมัติ แยกจาก 14 วันปกติ', 'PLAN-14/16 (FR-14.03–14.04)'))

const specialPage = (role) => simplePage('กรณีพิเศษของโครงงาน', role === 'manager' ? 'บันทึกกรณี มอบหมายผู้บันทึก และผลตามเอกสาร' : 'เฉพาะโครงงานที่ได้รับมอบหมาย', '/special-cases', 'built',
  ['กลุ่ม', 'ประเภทกรณี', 'สถานะ'], [['CP-09', 'ขอ I', badge('neutral', 'รอบันทึกผลพิจารณา')]],
  card('หลักฐานของกรณี', fileList(1, [['หลักฐานกรณี', '200 KB'], ['หลักฐานผลพิจารณา', null]])))

const coursesPage = () => pageHead('แบบฟอร์มและคู่มือ', 'เลือกรายวิชาและภาคเรียน แล้วดาวน์โหลดฉบับที่เผยแพร่', '/courses', 'built') +
  card(`${PROJECT.course} · ภาคเรียน ${PROJECT.term}`, fileList(1, [['แบบฟอร์ม ENG.P.01–P.02', '80 KB'], ['แบบฟอร์ม ENG.P.03', '64 KB'], ['คู่มือปริญญานิพนธ์', '3.8 MB']])) + readonlyNote

const setupPage = () => pageHead('ช่วงรับ ประกาศ และปฏิทิน', 'แยกช่วงรับไฟล์จริงออกจากวันกำหนดส่งในปฏิทิน', '/courses/manage', 'built') +
  card('ช่วงรับรายงาน 3 รอบ', `<table class="responsive"><caption>เวลาไทย · รับตั้งแต่เวลาเปิดจนถึงก่อนเวลาปิด</caption><thead><tr><th scope="col">รอบ</th><th scope="col">สถานะ</th><th scope="col">เปิด</th><th scope="col">ปิด</th><th scope="col">การแก้</th></tr></thead><tbody>${[[1, badge('neutral', 'ปิดรับแล้ว'), '1 ต.ค. 2569 00:00', '26 ต.ค. 2569 00:00', 'แก้ไม่ได้'], [2, badge('neutral', 'ปิดรับแล้ว'), '1 พ.ย. 2569 00:00', '18 พ.ย. 2569 00:00', 'แก้ไม่ได้'], [3, badge('ok', 'เปิดรับอยู่'), '1 ธ.ค. 2569 00:00', '15 ธ.ค. 2569 16:00', 'แก้ได้จนกว่าจะปิด']].map((r) => `<tr>${r.map((c, i) => `<td data-label="${['รอบ', 'สถานะ', 'เปิด', 'ปิด', 'การแก้'][i]}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table>` + readonlyNote) +
  card('ประกาศและกำหนดการ', '<p>เสนอแยกเป็นแท็บ “ประกาศ” และ “ปฏิทิน” ในหน้าเดิม ไม่ต่อกันเป็นหน้ายาว</p>')

const importsPage = () => pageHead('ตรวจแพ็กจำลอง IF01/IF02', 'ใช้เฉพาะสภาพแวดล้อมพัฒนาที่เปิด mock', '/admin/imports', 'polish') +
  callout('warn', '<p>ยืนยันแล้วลงประวัติของชุดจำลองเท่านั้น ไม่ใช่การนำเข้าข้อมูลจริงจากคู่ทีม</p>') + card('เลือกไฟล์ JSON จำลอง', '<p>ตรวจแพ็ก → อ่านรายการที่พร้อมหรือต้องแก้ → ยืนยันและเก็บรหัสใบรับผล</p>' + readonlyNote) +
  notBuilt('การนำเข้าข้อมูลจริง IF01/IF02', 'รอสัญญา รหัสร่วม และสิทธิ์จากคู่ทีม', 'PLAN-38–41')

function portfolioPage() {
  const p = data.portfolio
  return pageHead('Portfolio ของฉัน', 'รายการผลงานแบบกระชับ แยก “จัดการ” จาก “สิ่งที่จะแสดง”', '/student/portfolio', 'polish') +
    `<div class="split">${card('ผลงานของฉัน', queueTable({ caption: 'โครงงานที่จัดทำผลงานได้', columns: ['โครงงาน', 'ฉบับร่าง', 'ตัวอย่าง'], rows: [{ id: 'CP-07', name: 'ผลงาน CP-07', cells: ['CP-07', badge('info', 'บันทึกแล้ว'), p.show ? 'เลือกแสดง' : 'ซ่อน'] }], selected: 'CP-07', action: 'noop' }))}
    <div class="stack">${card('จัดการฉบับร่าง', form('portfolio', field({ name: 'title', label: 'ชื่อผลงาน', maxlength: 200, value: PROJECT.name }) + field({ name: 'summary', label: 'สรุปผลงาน', type: 'textarea', value: 'ระบบจองห้องที่ตรวจเวลาซ้อน (ตัวอย่าง)' }) + field({ name: 'contribution', label: 'บทบาทและหน้าที่ของฉัน', type: 'textarea', value: 'ออกแบบ API' }) + field({ name: 'skills', label: 'ทักษะที่ใช้', type: 'textarea', hint: 'ละหนึ่งบรรทัด 1–10 ทักษะ', value: 'Node.js\nPostgreSQL' }), 'บันทึกฉบับร่าง'), 'primary-task')}
    ${card('สิ่งที่จะแสดง', `<label class="choice"><input type="checkbox" data-action="pf" data-id="show" ${p.show ? 'checked' : ''}><span>เลือกแสดงในตัวอย่างส่วนตัว (เห็นได้เฉพาะคุณ)</span></label><label class="choice"><input type="checkbox" data-action="pf" data-id="shareWork" ${p.shareWork ? 'checked' : ''}><span>เปิดชมผลงานภายใน</span></label><label class="choice ${p.shareWork ? '' : 'disabled'}"><input type="checkbox" data-action="pf" data-id="shareFile" ${p.shareFile ? 'checked' : ''} ${p.shareWork ? '' : 'disabled'}><span>เปิดชมไฟล์ PDF ที่แนบ (ต้องเปิดผลงานก่อน)</span></label>` + callout('warn', '<p class="small">บันทึกตัวเลือกไว้ล่วงหน้า ยังไม่มีผู้อื่นเข้าชมได้จนกว่าจะพัฒนาผู้ชมและยืนยันสถานะ (PLAN-11)</p>'))}</div></div>`
}

/* ---------- ข้อมูลของต้นแบบ ระบบออกแบบ ---------- */
function aboutPage() {
  return `<header class="page-head"><h1 id="page-title" tabindex="-1">เกี่ยวกับต้นแบบ</h1><p>ใช้ตรวจทิศทาง UX/UI ก่อนปรับหน้าจริง ไม่เชื่อม API ไม่เก็บไฟล์ และไม่ใช่การตรวจสิทธิ์</p></header>` +
    card('ป้ายบอกระดับของฟังก์ชันจริง', `<p>${buildBadge('built')}</p><p>${buildBadge('polish')}</p><p>${buildBadge('missing')}</p><p>${needsApi('ตัวอย่าง')}</p>`) +
    card('ลองสายคำขอสอบตั้งแต่ต้นจนจบ', '<ol><li>เลือก “อาจารย์ ตัวอย่างหลายบทบาท” พื้นที่ที่ปรึกษา → รับรองคำขอสอบ ฉบับ 2</li><li>สลับพื้นที่เป็นผู้ดูแลรายวิชา → บันทึก “เอกสารครบ”</li><li>สังเกตว่า “มีสิทธิ์สอบ” ยังเลือกไม่ได้ → บันทึกผลตรวจความซ้ำ → บันทึกผลสิทธิ์สอบ</li><li>เลือกบัญชีนักศึกษา → ดูขั้นตอน ไฟล์ และเอกสารย้อนหลัง (ไม่เห็นผลตรวจความซ้ำ)</li></ol><div class="actions"><button type="button" class="btn btn-primary" data-action="start-flow">เริ่มที่ขั้นรับรอง</button></div>') +
    card('เปิดตามบทบาท', `<div class="actions">${Object.keys(PERSONAS).map((k) => `<button type="button" class="btn" data-action="persona" data-id="${k}">${PERSONAS[k].name}</button>`).join('')}</div>`)
}

function designPage() {
  const colors = [['navy-700', '#172f49', 'ปุ่มหลัก แถบข้าง หัวข้อ'], ['gold', '#d9b368', 'ตกแต่งและบนกรมท่า'], ['gold-ink', '#80570f', 'focus และเน้นบนพื้นสว่าง'], ['text', '#1f3045', 'ข้อความหลัก'], ['muted', '#4b5b6e', 'ข้อความรอง'], ['control', '#71829a', 'ขอบช่องกรอกและปุ่ม'], ['bg', '#f4f6f9', 'พื้นหน้า']]
  return `<header class="page-head"><h1 id="page-title" tabindex="-1">ระบบออกแบบกลาง (ข้อเสนอ)</h1><p>ใช้ชุดเดียวกันทุกบทบาท ต่างกันที่การจัดข้อมูล</p></header>` +
    card('สี', `<div class="swatches">${colors.map(([n, v, use]) => `<div class="swatch"><b style="background:${v}"></b><span><strong>${n}</strong><br>${v}<br>${use}</span></div>`).join('')}</div>`) +
    card('ตัวอักษรและระยะ', '<p style="font-size:1.75rem;font-weight:700;margin:0">หัวข้อหน้า 28px</p><h2>หัวข้อส่วน 20px</h2><p>เนื้อความ 16px สูงบรรทัด 1.65 สำหรับภาษาไทย</p><p class="small muted">ข้อมูลประกอบ 14px · ป้าย 13px เป็นขนาดเล็กสุด</p><p class="small">ระยะ 4 · 8 · 12 · 16 · 24 · 32 px · มุม 8 (ควบคุม) และ 12 (การ์ด) · พื้นที่กดอย่างน้อย 44×44 px</p>') +
    card('ปุ่ม', '<div class="actions"><button type="button" class="btn btn-primary">ปุ่มหลัก (หนึ่งต่อขั้นงาน)</button><button type="button" class="btn">ปุ่มรอง</button><button type="button" class="btn btn-link">ปุ่มลิงก์</button><button type="button" class="btn btn-danger">ถอนสิทธิ์</button><button type="button" class="btn" disabled>ยังใช้ไม่ได้</button></div>') +
    card('ป้ายสถานะ', `<p>${badge('ok', 'ที่ปรึกษารับรองแล้ว')} ${badge('warn', 'ส่งกลับให้แก้ไข')} ${badge('danger', 'ไม่มีสิทธิ์สอบ')} ${badge('info', 'รอผลพิจารณา')} ${badge('neutral', 'ยังไม่ได้ส่ง')}</p>`) +
    card('ขั้นตอน', steps([['เสร็จ', 'done', 'บอกผู้ทำและเวลา'], ['ขั้นปัจจุบัน', 'current', 'บอกว่ารอใคร'], ['ถูกส่งกลับ', 'stopped', 'บอกเหตุผล'], ['ยังไม่ถึง', '', 'ยังไม่ถึงขั้นนี้']])) +
    card('ฟอร์มและไฟล์', form('demo', field({ name: 'demo', label: 'หมายเหตุ', type: 'textarea', hint: 'กดบันทึกโดยเว้นว่างเพื่อดูข้อความผิดพลาด' }), 'บันทึกตัวอย่าง') + fileList(1, [['ต้นฉบับ', '1.2 MB'], ['ฉบับรับรอง', null]])) +
    card('สถานะหน้าจอกลาง', ['loading', 'empty', 'error', 'conflict', 'session', 'forbidden'].map((k) => `<h3>${PREVIEWS[k]}</h3>${previewState(k)}`).join('') + '<h3>บันทึกสำเร็จ</h3>' + callout('ok', '<p><strong>บันทึกแล้ว</strong> บอกสิ่งที่เกิดและใครทำขั้นถัดไป</p>')) +
    card('ไอคอน', `<p>${Object.keys(ICONS).map((n) => `<span class="badge neutral" style="gap:8px"><span style="width:20px;height:20px;display:inline-flex">${icon(n)}</span>${n}</span>`).join(' ')}</p><p class="small muted">หนึ่งงานหนึ่งไอคอน และมีข้อความกำกับเสมอ</p>`)
}

const PAGES = {
  student: { home: studentHome, reports: studentReports, continuation: () => continuationPage('student'), exam: studentExam, documents: () => documentsPage('student'), courses: coursesPage, portfolio: portfolioPage },
  advisor: { home: advisorHome, reports: advisorReports, exam: advisorExam, corrections: correctionsPage, theses: () => thesisPage('advisor'), schedules: examinerHome, documents: () => documentsPage('advisor'), courses: coursesPage, special: () => specialPage('advisor') },
  manager: { home: managerHome, reports: managerReports, continuation: () => continuationPage('manager'), exam: managerExam, theses: () => thesisPage('manager'), setup: setupPage, courses: coursesPage, documents: () => documentsPage('manager'), special: () => specialPage('manager') },
  examiner: { home: examinerHome, documents: () => documentsPage('examiner'), special: () => specialPage('examiner') },
  admin: { home: adminHome, imports: importsPage },
  viewer: { home: viewerHome },
}
