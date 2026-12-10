import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'

const bangkokTime = new Intl.DateTimeFormat('th-TH', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok',
})

const printScript = 'document.getElementById("print-report").addEventListener("click", () => window.print())'
const scriptHash = createHash('sha256').update(printScript).digest('base64')
export const printReportPolicy =
  "default-src 'none'; script-src 'sha256-" + scriptHash + "'; style-src 'unsafe-inline'; font-src data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"

const fonts = [
  ['thai', 'U+0E01-0E5B,U+200C-200D,U+25CC'],
  ['latin', 'U+0000-00FF,U+0300-036F,U+2000-206F,U+FEFF,U+FFFD'],
]
let fontStyles

function getFontStyles() {
  fontStyles ??= Promise.all(fonts.map(async ([subset, range]) => {
    const path = import.meta.resolve('@fontsource/noto-sans-thai/files/noto-sans-thai-' + subset + '-400-normal.woff2')
    const base64 = (await readFile(new URL(path))).toString('base64')
    return '@font-face{font-family:"Noto Sans Thai";src:url(data:font/woff2;base64,' + base64 +
      ') format("woff2");unicode-range:' + range + '}'
  })).then((styles) => styles.join('\n'))
  return fontStyles
}

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (character) => entities[character])
}

export async function renderReportProgressSummary({ courseCode, academicYear, termCode, projects }, roundNumber, printable) {
  const context = escapeHtml(courseCode + ' · เทอม ' + termCode + '/' + academicYear + ' · รอบที่ ' + roundNumber)
  const groups = projects.map(({ groupLabel, versionNumber, approvedAt, reviewedAt, progressSummary, nextSteps }) => `
    <article class="group">
      <h2>${escapeHtml(groupLabel)}</h2>
      <p class="meta">รุ่น ${versionNumber} · ที่ปรึกษารับรอง ${bangkokTime.format(new Date(approvedAt))}</p>
      <p class="meta">${reviewedAt ? 'ผู้ดูแลตรวจแล้ว · ' + bangkokTime.format(new Date(reviewedAt)) : 'รอผู้ดูแลรายวิชาตรวจ'}</p>
      <h3>สรุปผลการดำเนินงาน</h3>
      <p class="progress">${escapeHtml(progressSummary ?? 'ไม่มีข้อมูลในฉบับนี้')}</p>
      <h3>งานที่จะทำต่อ</h3>
      <p class="progress">${escapeHtml(nextSteps ?? 'ไม่มีข้อมูลในฉบับนี้')}</p>
    </article>`).join('')

  return `<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>สรุปความก้าวหน้าโครงงาน · P32</title>
<style>
${await getFontStyles()}
@page { size: A4; margin: 16mm; }
* { box-sizing: border-box; }
body { margin: 0; background: #f4f6f9; color: #22354c; font: 15px/1.65 "Noto Sans Thai", sans-serif; }
main { max-width: 55rem; margin: 24px auto; padding: clamp(16px, 4vw, 32px); background: #fff; }
nav { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-bottom: 20px; }
button { min-height: 44px; padding: 6px 14px; border: 0; border-radius: 8px; color: white; background: #172f49; font: inherit; cursor: pointer; }
a { color: #172f49; }
:focus-visible { outline: 3px solid #80570f; outline-offset: 3px; }
header { border-bottom: 2px solid #d9b368; padding-bottom: 12px; }
h1, h2, h3, p { margin: 0; overflow-wrap: anywhere; }
h1, h2, h3 { color: #172f49; break-after: avoid; }
h1 { font-size: 24px; }
h2 { font-size: 18px; }
h3 { margin: 10px 0 2px; font-size: 15px; }
.meta { color: #546477; font-size: 13px; }
.group { padding-top: 12px; margin-top: 12px; border-top: 1px solid #e3e9f0; }
.progress { white-space: pre-wrap; widows: 2; orphans: 2; }
.empty { padding-top: 12px; }
@media print {
  body { background: white; font-size: 11pt; }
  main { max-width: none; margin: 0; padding: 0; }
  nav { display: none; }
  header { break-after: avoid; }
}
</style>
</head>
<body>
<main>
${printable ? '<nav aria-label="ตัวเลือกการพิมพ์"><a href="/course-manager/reports">กลับหน้ารายงาน</a><button id="print-report" type="button">พิมพ์รายงาน</button></nav>' : ''}
<header>
  <h1>สรุปความก้าวหน้าโครงงาน</h1>
  <p>${context}</p>
  <p class="meta">รายงานที่รับรองแล้ว ${projects.length} กลุ่ม · เวลาไทย</p>
</header>
${groups || '<p class="empty">ยังไม่มีรายงานที่รับรองในรอบนี้</p>'}
</main>
${printable ? '<script>' + printScript + '</script>' : ''}
</body>
</html>`
}
