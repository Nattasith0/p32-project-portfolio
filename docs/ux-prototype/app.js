// เส้นทางแบบ hash การสลับบทบาท และการจำลองคำตอบหลังกดฟอร์ม
let data = initialData()
let ui = {}                    // สิ่งที่เลือกค้างในหน้า ล้างทุกครั้งที่เปลี่ยนบัญชีหรือพื้นที่ทำงาน
let session = { persona: 'student', workspace: 'student', preview: 'normal' }
let notice = ''

const $ = (selector) => document.querySelector(selector)
const route = () => location.hash.replace(/^#\/?/, '').split('/')
const homeHash = () => `#/w/${session.workspace}/home`

function go(hash) {
  if (location.hash === hash) render(true)
  else location.hash = hash
}

// เปลี่ยนบัญชีหรือพื้นที่ทำงาน: ล้างรายการที่เลือก ตัวกรอง ข้อความ และร่างฟอร์มของบทบาทเดิม
function enter(persona, workspace) {
  session = { persona, workspace: workspace ?? PERSONAS[persona].workspaces[0], preview: 'normal' }
  ui = {}
  notice = ''
  go(homeHash())
}

function renderChrome(page) {
  const persona = PERSONAS[session.persona]
  $('#persona').innerHTML = Object.entries(PERSONAS).map(([k, p]) => `<option value="${k}" ${k === session.persona ? 'selected' : ''}>${p.name}</option>`).join('')
  $('#preview').innerHTML = Object.entries(PREVIEWS).map(([k, label]) => `<option value="${k}" ${k === session.preview ? 'selected' : ''}>${label}</option>`).join('')
  const box = persona.workspaces.length > 1
    ? `<label>พื้นที่ทำงาน<select data-workspace aria-label="พื้นที่ทำงาน">${persona.workspaces.map((w) => `<option value="${w}" ${w === session.workspace ? 'selected' : ''}>${WORKSPACES[w].label}</option>`).join('')}</select></label>`
    : `<label>พื้นที่ทำงาน</label><strong>${WORKSPACES[session.workspace].label}</strong>`
  document.querySelectorAll('.workspace-box').forEach((el) => { el.innerHTML = box })
  const menu = MENUS[session.workspace].map(([group, links]) => `${group ? `<h2>${group}</h2>` : ''}<ul>${links.map(([key, label, ic]) => `<li><a href="#/w/${session.workspace}/${key}" ${key === page ? 'aria-current="page"' : ''}>${icon(ic)}<span>${label}</span></a></li>`).join('')}</ul>`).join('')
  document.querySelectorAll('.menu').forEach((el) => { el.innerHTML = menu })
  const scope = {
    student: [['โครงงาน', `${PROJECT.code} · ${PROJECT.name}`], ['รายวิชา', `${PROJECT.course} · ภาคเรียน ${PROJECT.term}`]],
    advisor: [['ขอบเขต', 'โครงงานที่ได้รับมอบหมาย'], ['ภาคเรียน', PROJECT.term]],
    manager: [['รายวิชา', PROJECT.course], ['ภาคเรียน', PROJECT.term]],
    examiner: [['ขอบเขต', 'กำหนดสอบฉบับปัจจุบันที่ผูกบัญชีคุณ']],
    admin: [['ขอบเขต', 'บัญชีและบทบาท']],
    viewer: [['ขอบเขต', 'ยังไม่พัฒนา']],
  }[session.workspace]
  $('.context').innerHTML = scope.map(([k, v]) => `<div><span>${k} </span><strong>${v}</strong></div>`).join('')
  $('.account').innerHTML = `<strong>${persona.name}</strong><br><span class="muted">${WORKSPACES[session.workspace].label}</span>`
}

function render(focusTitle = false, keep = null) {
  const [first, workspace, page = 'home'] = route()
  const persona = PERSONAS[session.persona]
  let body
  if (first === 'w' && PAGES[workspace]) {
    if (!persona.workspaces.includes(workspace)) {
      renderChrome('')
      body = `<h1 id="page-title" tabindex="-1">ไม่มีสิทธิ์</h1>${previewState('forbidden')}`
    } else {
      if (workspace !== session.workspace) { session.workspace = workspace; ui = {}; notice = '' }
      renderChrome(page)
      const builder = PAGES[workspace][page]
      if (!builder) body = `<h1 id="page-title" tabindex="-1">ไม่มีสิทธิ์</h1>${previewState('forbidden')}`
      else if (session.preview === 'normal') body = builder()
      else if (session.preview === 'success') body = callout('ok', '<p role="status"><strong>บันทึกแล้ว</strong> รายการเข้าคิวของผู้รับผิดชอบขั้นถัดไป</p>') + builder()
      else {
        // สถานะผิดปกติคงหัวหน้าไว้ ยกเว้นเซสชันหมดและไม่มีสิทธิ์ที่ต้องล้างข้อมูลทั้งหมด
        const title = MENUS[workspace].flatMap(([, links]) => links).find(([key]) => key === page)?.[1] ?? 'หน้างาน'
        body = `<header class="page-head"><h1 id="page-title" tabindex="-1">${title}</h1></header>${previewState(session.preview)}`
        if (session.preview === 'session' || session.preview === 'forbidden') $('.context').innerHTML = ''
      }
    }
  } else {
    renderChrome('')
    body = first === 'design' ? designPage() : aboutPage()
  }
  $('#main').innerHTML = (notice ? callout('ok', `<p role="status">${esc(notice)}</p>`) : '') + body
  document.title = `${$('#page-title')?.textContent ?? 'P32'} · ต้นแบบ P32`
  if (focusTitle) { window.scrollTo(0, 0); $('#page-title')?.focus({ preventScroll: true }) }
  if (keep) $(keep)?.focus({ preventScroll: true })
}

function say(message) {
  notice = message
  render()
  window.scrollTo(0, 0)
  $('#page-title')?.focus({ preventScroll: true })
}

// ตรวจเฉพาะรูปแบบเพื่อให้เห็นข้อความผิดพลาด ระบบจริงตรวจที่ Backend อีกครั้ง
function validate(formElement) {
  let first = null
  for (const control of formElement.querySelectorAll('input, select, textarea')) {
    let message = ''
    const label = control.dataset.label ?? 'ข้อมูล'
    if (control.type === 'checkbox') message = control.required && !control.checked ? 'กรุณาติ๊กยืนยัน' : ''
    else if (control.type === 'file') {
      const file = control.files[0]
      if (control.required && !file) message = 'กรุณาเลือกไฟล์ PDF'
      else if (file && !/\.pdf$/i.test(file.name)) message = 'กรุณาเลือกไฟล์ PDF ที่ถูกต้อง'
      else if (file && file.size > 5 * 1024 * 1024) message = 'ไฟล์ PDF ต้องมีขนาดไม่เกิน 5 MiB'
    } else if (control.required && !control.value.trim()) message = control.tagName === 'SELECT' ? `กรุณาเลือก${label}` : `กรุณากรอก${label}`
    else if (control.type === 'number' && control.value && (Number(control.value) < 0 || Number(control.value) > 100)) message = 'กรอกค่าระหว่าง 0–100'
    const slot = control.closest('.field')?.querySelector('.error-text')
    if (slot) slot.textContent = message
    control.setAttribute('aria-invalid', String(Boolean(message)))
    if (message && !first) first = control
  }
  first?.focus()
  return !first
}

function confirmThen(title, body, run) {
  const dialog = $('#confirm')
  $('#confirm-title').textContent = title
  $('#confirm-body').textContent = body
  dialog.returnValue = ''
  dialog.addEventListener('close', () => { if (dialog.returnValue === 'ok') run() }, { once: true })
  dialog.showModal()
}

const now = 'เมื่อสักครู่ (จำลอง)'
const SUBMIT = {
  'exam-submit': () => { data.exam.push({ version: latestExam().version + 1, submittedAt: now, advisor: null, documents: null, similarity: [], eligibility: null }); say('ส่งคำขอสอบแล้ว รอที่ปรึกษารับรอง') },
  'advisor-certify': (v) => { latestExam().advisor = { outcome: 'certified', note: v.note, at: now }; say('รับรองแล้ว คำขอเข้าคิวของผู้ดูแลรายวิชา') },
  'advisor-return': (v) => { latestExam().advisor = { outcome: 'returned', note: v.note, at: now }; ui.mode = ''; say('ส่งคำขอกลับให้นักศึกษาแก้ไขแล้ว') },
  documents: (v) => { latestExam().documents = { outcome: v.outcome, note: v.note, at: now }; say('บันทึกผลตรวจเอกสารแล้ว') },
  similarity: (v) => { latestExam().similarity.push(v); say('บันทึกผลตรวจความซ้ำแล้ว ผลนี้ไม่เปลี่ยนสถานะคำขอ') },
  eligibility: (v) => {
    if (v.outcome === 'eligible' && !latestExam().similarity.length) return say('ยังบันทึกมีสิทธิ์สอบไม่ได้ ไม่มีผลตรวจของฉบับนี้')
    confirmThen('ยืนยันบันทึกผลพิจารณาสิทธิ์สอบ', `ฉบับที่ ${latestExam().version}: ${v.outcome === 'eligible' ? 'มีสิทธิ์สอบ' : 'ไม่มีสิทธิ์สอบ'} บันทึกแล้วแก้ไม่ได้`, () => { latestExam().eligibility = v; say('บันทึกผลพิจารณาแล้ว') })
  },
  'report-submit': () => { ui.reportSent = true; say('ส่งรายงานแล้ว รอที่ปรึกษาตรวจ') },
  'report-return': (v, f) => { data.reportQueue.find((q) => q.group === f.dataset.group).done = 'returned'; ui.mode = ''; say(`ส่งรายงานของ ${f.dataset.group} กลับให้แก้ไขแล้ว`) },
  'report-approve': (v, f) => { data.reportQueue.find((q) => q.group === f.dataset.group).done = 'approved'; say(`บันทึก PDF รับรองของ ${f.dataset.group} แล้ว`) },
  'manager-report': (v, f) => { data.managerReports.find((r) => r.group === f.dataset.group).reviewed = true; say('บันทึกว่าตรวจแล้ว') },
  'exam-result': () => confirmThen('ยืนยันบันทึกผลสอบ', 'ตรวจผลและเอกสารประเมินให้ตรงก่อนบันทึก', () => say('บันทึกผลสอบแล้ว (จำลอง)')),
  'role-change': (v, f) => {
    const user = data.users.find((u) => u.id === f.dataset.user)
    confirmThen(v.action === 'grant' ? 'ยืนยันมอบหมายบทบาท' : 'ยืนยันถอนบทบาท', `${user.account} · ${WORKSPACES[v.role].label} · เหตุผล: ${v.reason}`, () => {
      user.roles = v.action === 'grant' ? [...new Set([...user.roles, v.role])] : user.roles.filter((r) => r !== v.role)
      say('บันทึกการเปลี่ยนบทบาทแล้ว (จำลอง)')
    })
  },
  portfolio: () => say('บันทึกฉบับร่างแล้ว (จำลอง)'),
  demo: () => say('บันทึกตัวอย่างแล้ว'),
}

document.addEventListener('submit', (event) => {
  const f = event.target.closest('form[data-form]')
  if (!f) return
  event.preventDefault()
  if (!validate(f)) return
  SUBMIT[f.dataset.form](Object.fromEntries(new FormData(f)), f)
})

const ACTIONS = {
  reset: () => { data = initialData(); enter(session.persona) },
  persona: (id) => enter(id),
  'start-flow': () => { data = initialData(); enter('multi', 'advisor'); go('#/w/advisor/exam') },
  'go-home': () => { session.preview = 'normal'; go(homeHash()) },
  'preview-normal': () => { session.preview = 'normal'; render(true) },
  'open-menu': () => $('#drawer').showModal(),
  'close-menu': () => $('#drawer').close(),
  select: (id) => { ui.selected = id; ui.mode = ''; notice = ''; render(false, `[data-action="select"][data-id="${id}"]`) },
  mode: (id) => { ui.mode = id; render(false, `[data-action="mode"][data-id="${id}"]`) },
  'queue-view': (id) => { ui.queue = id; render(false, `[data-action="queue-view"][data-id="${id}"]`) },
  round: (id) => { ui.round = Number(id); notice = ''; render(false, `[data-action="round"][data-id="${id}"]`) },
  download: (id, el) => { $('#live').textContent = `จำลองการดาวน์โหลด ${el.dataset.name}`; el.textContent = 'จำลองแล้ว' },
  noop: () => { $('#live').textContent = 'ต้นแบบมีรายการตัวอย่างเดียว' },
}

document.addEventListener('click', (event) => {
  const el = event.target.closest('button[data-action]')
  if (el) ACTIONS[el.dataset.action]?.(el.dataset.id, el)
  if (event.target.closest('#drawer a')) $('#drawer').close()
  if (event.target.closest('.skip')) { event.preventDefault(); $('#main').focus() }
})

document.addEventListener('change', (event) => {
  const el = event.target
  if (el.id === 'persona') enter(el.value)
  else if (el.id === 'preview') { session.preview = el.value; notice = ''; render(false, '#preview') }
  else if (el.matches('[data-workspace]')) { $('#drawer').close(); enter(session.persona, el.value) }
  else if (el.dataset.action === 'after-round3') { ui.afterRound3 = el.checked; render(false, '[data-action="after-round3"]') }
  else if (el.dataset.action === 'doc-type') { ui.docType = el.value; render(false, '#doc-type') }
  else if (el.dataset.action === 'pf') {
    const p = data.portfolio
    p[el.dataset.id] = el.checked
    if (!p.shareWork) p.shareFile = false
    render(false, `[data-action="pf"][data-id="${el.dataset.id}"]`)
  }
})

window.addEventListener('hashchange', () => {
  const [first] = route()
  if (first === 'main') return
  ui.selected = undefined
  ui.mode = ''
  notice = ''
  session.preview = 'normal'
  render(true)
})
matchMedia('(min-width: 960px)').addEventListener('change', (event) => { if (event.matches) $('#drawer').close() })

if (!location.hash) location.hash = '#/about'
render()
