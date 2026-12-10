// ชิ้นส่วน UI ที่ใช้ร่วมกันทุกบทบาท คืนค่าเป็น HTML string
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`

const BADGE_MARKS = { ok: '✓', warn: '●', danger: '✕', info: '→', neutral: '○' }
const badge = (tone, text) => `<span class="badge ${tone}"><i aria-hidden="true">${BADGE_MARKS[tone]}</i>${esc(text)}</span>`

// ป้ายบอกว่าฟังก์ชันจริงอยู่ระดับไหน กันไม่ให้ต้นแบบดูเหมือนพัฒนาเสร็จ
const BUILD = {
  built: ['ok', 'มีในระบบแล้ว · เสนอจัดหน้าใหม่'],
  polish: ['warn', 'มีในระบบบางส่วน · ต้องเก็บงาน'],
  missing: ['neutral', 'ยังไม่พัฒนา'],
}
const buildBadge = (state) => badge(...BUILD[state])
const needsApi = (text) => `<span class="badge neutral"><i aria-hidden="true">＋</i>ต้องมี API เพิ่ม: ${esc(text)}</span>`

const pageHead = (title, description, route, state) => `
  <header class="page-head">
    <h1 id="page-title" tabindex="-1">${esc(title)}</h1>
    <p>${esc(description)}</p>
    <div class="meta">${buildBadge(state)}<span>route จริง <code>${esc(route)}</code></span></div>
  </header>`

const card = (title, body, extra = '') => `<section class="card ${extra}">${title ? `<h2>${esc(title)}</h2>` : ''}${body}</section>`
const callout = (tone, body) => `<div class="callout ${tone}">${body}</div>`
const notBuilt = (title, body, plan) => `<section class="not-built">${buildBadge('missing')}<h2>${esc(title)}</h2><p>${esc(body)}</p><p class="small muted">ติดตามที่ ${esc(plan)} ในเช็กลิสต์หลัก</p></section>`
const facts = (pairs) => `<dl class="facts">${pairs.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>`

// แถวไฟล์แทนปุ่มดาวน์โหลดใหญ่เรียงกัน ชื่อชนิดไฟล์และฉบับอยู่ใน aria-label
const fileList = (version, files) => `<ul class="files">${files.map(([label, size]) => size === null
  ? `<li><span>${esc(label)}</span><span class="muted small">ยังไม่มีไฟล์</span></li>`
  : `<li><span>${esc(label)} <span class="muted small">PDF · ${esc(size)}</span></span><button type="button" class="btn btn-link" data-action="download" data-name="${esc(label)} ฉบับ ${esc(version)}" aria-label="ดาวน์โหลด${esc(label)} ฉบับ ${esc(version)}">ดาวน์โหลด</button></li>`).join('')}</ul>`

// แถวตารางเลือกรายการ ใช้ร่วมทุกคิว บนจอแคบกลายเป็นการ์ด
const queueTable = ({ caption, columns, rows, selected, action }) => `
  <table class="responsive">
    <caption>${esc(caption)}</caption>
    <thead><tr>${columns.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}<th scope="col">รายละเอียด</th></tr></thead>
    <tbody>${rows.map((row) => `<tr data-selected="${row.id === selected}">${row.cells.map((cell, i) => `<td data-label="${esc(columns[i])}">${cell}</td>`).join('')}
      <td data-label="รายละเอียด"><button type="button" class="btn" data-action="${action}" data-id="${esc(row.id)}" aria-pressed="${row.id === selected}" aria-label="เปิด ${esc(row.name)}">${row.id === selected ? 'กำลังดู' : 'เปิด'}</button></td></tr>`).join('')}</tbody>
  </table>`

const emptyState = (title, body, action = '') => `<div class="empty"><h2>${esc(title)}</h2><p class="muted">${esc(body)}</p>${action}</div>`

let fieldSeq = 0
function field({ name, label, type = 'text', hint = '', required = true, options, maxlength, accept, value = '' }) {
  const id = `f${++fieldSeq}`
  const common = `id="${id}" name="${name}" ${required ? 'required' : ''} aria-describedby="${id}-hint ${id}-error" data-label="${esc(label)}"`
  let control
  if (type === 'textarea') control = `<textarea ${common} rows="3" maxlength="${maxlength ?? 2000}">${esc(value)}</textarea>`
  else if (type === 'select') control = `<select ${common}><option value="">เลือก</option>${options.map(([v, t, off]) => `<option value="${v}" ${off ? 'disabled' : ''}>${esc(t)}</option>`).join('')}</select>`
  else control = `<input ${common} type="${type}" ${accept ? `accept="${accept}"` : ''} ${maxlength ? `maxlength="${maxlength}"` : ''} value="${esc(value)}" ${type === 'number' ? 'min="0" max="100" step="0.01"' : ''}>`
  return `<div class="field"><label for="${id}">${esc(label)}${required ? '' : ' (ไม่บังคับ)'}</label>${control}<span class="hint" id="${id}-hint">${esc(hint)}</span><span class="error-text" id="${id}-error"></span></div>`
}
const pdfField = (name, label, hint = 'PDF ขนาดไม่เกิน 5 MiB') => field({ name, label, type: 'file', accept: 'application/pdf,.pdf', hint })
const checkField = (name, label) => `<div class="field"><label class="choice"><input type="checkbox" name="${name}" required data-label="การยืนยัน" aria-describedby="${name}-error"><span>${esc(label)}</span></label><span class="error-text" id="${name}-error"></span></div>`
const form = (id, body, submit, extra = '') => `<form class="form" data-form="${id}" ${extra} novalidate>${body}<div class="actions"><button type="submit" class="btn btn-primary">${esc(submit)}</button></div></form>`

const steps = (items) => `<ol class="steps" aria-label="ขั้นตอน">${items.map(([title, state, text]) => `<li class="${state}" ${state === 'current' ? 'aria-current="step"' : ''}><strong>${esc(title)}</strong><span>${esc(text)}</span></li>`).join('')}</ol>`

// หน้าตัวอย่างสถานะกลาง เลือกจากแผงต้นแบบ ใช้ข้อความแนวเดียวกับหน้าจริง
const PREVIEWS = {
  normal: 'ปกติ', loading: 'กำลังโหลด', empty: 'ไม่มีข้อมูล', error: 'ผิดพลาด', success: 'บันทึกสำเร็จ', conflict: 'ข้อมูลเปลี่ยนระหว่างทำ', session: 'เซสชันหมดอายุ', forbidden: 'ไม่มีสิทธิ์',
}
function previewState(kind) {
  if (kind === 'loading') return `<section class="card" aria-busy="true"><p role="status">กำลังโหลดข้อมูล…</p><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></section>`
  if (kind === 'empty') return emptyState('ยังไม่มีรายการ', 'เมื่อมีงานที่คุณเข้าถึงได้จะแสดงที่นี่', '<button type="button" class="btn" data-action="preview-normal">โหลดข้อมูลล่าสุด</button>')
  if (kind === 'error') return callout('danger', '<h2>โหลดข้อมูลไม่สำเร็จ</h2><p role="alert">เชื่อมต่อระบบไม่ได้ ข้อมูลที่กรอกยังไม่ถูกส่ง</p><div class="actions"><button type="button" class="btn btn-primary" data-action="preview-normal">ลองอีกครั้ง</button></div>')
  if (kind === 'conflict') return callout('warn', '<h2>สถานะเปลี่ยนแล้ว</h2><p role="alert">มีการบันทึกรายการนี้จากที่อื่น ระบบไม่ได้บันทึกของคุณ โหลดข้อมูลล่าสุดแล้วตรวจก่อนทำอีกครั้ง</p><div class="actions"><button type="button" class="btn btn-primary" data-action="preview-normal">โหลดข้อมูลล่าสุด</button></div>')
  if (kind === 'session') return callout('warn', '<h2>เซสชันหมดอายุ</h2><p role="alert">กรุณาเข้าสู่ระบบอีกครั้ง ข้อมูลของหน้าก่อนถูกล้างออกจากจอแล้ว</p><div class="actions"><a class="btn btn-primary" href="#/about">เข้าสู่ระบบอีกครั้ง (จำลอง)</a></div>')
  if (kind === 'forbidden') return callout('danger', '<h2>ไม่มีสิทธิ์เปิดข้อมูลนี้</h2><p role="alert">บัญชีหรือการมอบหมายปัจจุบันเปิดรายการนี้ไม่ได้ ระบบไม่แสดงชื่อหรือรายละเอียดของรายการ</p><div class="actions"><button type="button" class="btn btn-primary" data-action="go-home">กลับหน้าหลักของพื้นที่ทำงาน</button></div>')
  return ''
}
