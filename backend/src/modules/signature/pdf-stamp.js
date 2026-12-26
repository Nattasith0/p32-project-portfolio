import { readFile } from 'node:fs/promises'
import fontkit from '@pdf-lib/fontkit'
import {
  PDFDocument, StandardFonts, concatTransformationMatrix, popGraphicsState, pushGraphicsState, rgb,
} from 'pdf-lib'
import { COMMENT_LINES, DATE_PARTS, EVALUATION_BOX, FIELD_SIZES } from './form-fields.js'

const INK = rgb(0.13, 0.21, 0.3)
const dateParts = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Bangkok' })
const signedTime = new Intl.DateTimeFormat('th-TH', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Bangkok' })
// กรอบลายเซ็นสูงเป็นสัดส่วนนี้ของความกว้าง หน้าเว็บวาดกรอบด้วยค่าเดียวกัน (reportSigningApi.ts)
const BOX_RATIO = 0.4
// ขนาดอักษรในแบบฟอร์ม ลดลงทีละขั้นเมื่อความเห็นยาว และเขียนเหนือเส้นประเล็กน้อย
const FORM_TEXT = { size: 12, smallest: 9, step: 0.5, lift: 2 }
const FOOTER = { size: 7.5, margin: 24, bottom: 14 }

// ฟอนต์เดียวกับรายงานสรุปของระบบ แยกไฟล์ตามชุดอักษร อักษรที่ไม่มีในทั้งสามชุดแสดงเป็นกรอบ
let fonts
const loadFonts = () => fonts ??= Promise.all(['thai', 'latin', 'latin-ext'].map(async (subset) =>
  fontkit.create(await readFile(new URL(import.meta.resolve(`@fontsource/noto-sans-thai/files/noto-sans-thai-${subset}-400-normal.woff`))))))

// pdf-lib ไม่ใช้ตำแหน่งวรรณยุกต์ (GPOS) ของฟอนต์ สระบนกับวรรณยุกต์จึงซ้อนกัน เลยจัดวางเองแล้ววาดเป็นเส้น
function layoutText(text, available) {
  const runs = []
  // แยกสระอำและวางนิคหิตก่อนวรรณยุกต์ ฟอนต์จึงซ้อนได้ถูกลำดับ เช่น น้ำ
  for (const character of text.normalize('NFC').replace(/([\u0E48-\u0E4B]?)\u0E33/g, '\u0E4D$1\u0E32')) {
    const code = character.codePointAt(0)
    const font = available.find((candidate) => candidate.hasGlyphForCodePoint(code)) ?? available[0]
    if (runs.at(-1)?.font === font) runs.at(-1).text += character
    else runs.push({ font, text: character })
  }
  const glyphs = []
  let width = 0
  for (const { font, text: part } of runs) {
    const { glyphs: shapes, positions } = font.layout(part)
    shapes.forEach((shape, index) => {
      const { xOffset, yOffset, xAdvance } = positions[index]
      glyphs.push({ path: shape.path, scale: 1 / font.unitsPerEm, x: width + xOffset / font.unitsPerEm, y: yOffset / font.unitsPerEm })
      width += xAdvance / font.unitsPerEm
    })
  }
  return { glyphs, width }
}

function drawText(page, { glyphs }, { x, y, size }) {
  for (const glyph of glyphs) {
    if (glyph.path.commands.length === 0) continue
    // drawSvgPath กลับแกน y ให้ จึงกลับพิกัดของฟอนต์ก่อน
    page.drawSvgPath(glyph.path.scale(1, -1).toSVG(), {
      x: x + glyph.x * size, y: y + glyph.y * size, scale: glyph.scale * size, color: INK,
    })
  }
}

// ภาษาไทยไม่เว้นวรรคระหว่างคำ จึงตัดบรรทัดตามคำ คำที่ยาวกว่าบรรทัดตัดตามตัวอักษรที่เห็น
const words = new Intl.Segmenter('th', { granularity: 'word' })
const letters = new Intl.Segmenter('th', { granularity: 'grapheme' })

/** แบ่งข้อความลงบรรทัดที่กว้างตาม widths คืน null เมื่อไม่พอ */
function wrapText(text, widths, size, available) {
  const lines = ['']
  const fits = (value) => layoutText(value.trimEnd(), available).width * size <= widths[lines.length - 1]
  const add = (part) => {
    if (fits(lines.at(-1) + part)) lines[lines.length - 1] += part
    else { lines.push(part.trimStart()); return lines.length <= widths.length && fits(lines.at(-1)) }
    return true
  }
  for (const { segment } of words.segment(text)) {
    const whole = layoutText(segment, available).width * size <= Math.min(...widths)
    const parts = whole ? [segment] : Array.from(letters.segment(segment), (letter) => letter.segment)
    if (!parts.every(add)) return null
  }
  return lines
}

function drawComment(page, text, field, visible, available) {
  if (text === '') return
  const widths = COMMENT_LINES.map((width) => width * visible.width)
  let size = FORM_TEXT.size
  let lines = null
  while (size >= FORM_TEXT.smallest && (lines = wrapText(text, widths, size, available)) === null) size -= FORM_TEXT.step
  if (lines === null) throw new RangeError('COMMENT_TOO_LONG')
  lines.forEach((line, index) => {
    const baseline = field.y + FIELD_SIZES.comment.height * (index + 1) / COMMENT_LINES.length
    drawText(page, layoutText(line, available), { x: field.x * visible.width, y: visible.height * (1 - baseline) + FORM_TEXT.lift, size })
  })
}

function drawEvaluation(page, choice, field, visible) {
  if (choice === null) return
  const left = (field.x + EVALUATION_BOX.offsets[choice]) * visible.width
  const top = visible.height * (1 - field.y)
  const [width, height] = [EVALUATION_BOX.width * visible.width, FIELD_SIZES.evaluation.height * visible.height]
  const point = (x, y) => ({ x: left + x * width, y: top - y * height })
  const corner = point(0.4, 0.85)
  for (const start of [point(0.1, 0.5), point(1, 0.05)]) page.drawLine({ start, end: corner, thickness: 1.4, color: INK })
}

function drawDate(page, signedAt, field, visible, available) {
  const values = Object.fromEntries(dateParts.formatToParts(signedAt).map(({ type, value }) => [type, value]))
  for (const [name, [from, to]] of Object.entries(DATE_PARTS)) {
    const text = layoutText(values[name], available)
    const middle = (field.x + (from + to) / 2) * visible.width
    drawText(page, text, {
      x: middle - text.width * FORM_TEXT.size / 2, size: FORM_TEXT.size,
      y: visible.height * (1 - field.y - FIELD_SIZES.date.height) + FORM_TEXT.lift,
    })
  }
}

// ขนาดหน้าตามที่ผู้อ่านเห็น และเมทริกซ์ที่ทำให้ (0,0) คือมุมซ้ายล่างของหน้าที่เห็น แม้หน้าถูกหมุนหรือครอบตัด
function visiblePage(page) {
  const box = page.getCropBox()
  const angle = ((page.getRotation().angle % 360) + 360) % 360
  const { x, y, width, height } = box
  if (angle === 90) return { width: height, height: width, matrix: [0, 1, -1, 0, x + width, y] }
  if (angle === 180) return { width, height, matrix: [-1, 0, 0, -1, x + width, y + height] }
  if (angle === 270) return { width: height, height: width, matrix: [0, -1, 1, 0, x, y + height] }
  return { width, height, matrix: [1, 0, 0, 1, x, y] }
}

export async function readPages(pdf) {
  const document = await PDFDocument.load(pdf, { updateMetadata: false })
  return document.getPages().map((page) => {
    const { width, height } = visiblePage(page)
    return { width: Math.round(width * 100) / 100, height: Math.round(height * 100) / 100 }
  })
}

// รูปอยู่ชิดขอบล่างของกรอบ เพื่อวางบนเส้นลงชื่อได้พอดีไม่ว่ารูปสูงเท่าใด และไม่ให้กรอบล้นหน้า
function drawSignature(page, picture, field, visible) {
  const boxWidth = field.width * visible.width
  const boxHeight = boxWidth * BOX_RATIO
  const scale = Math.min(boxWidth / picture.width, boxHeight / picture.height)
  const left = Math.max(0, Math.min(field.x * visible.width, visible.width - boxWidth))
  const top = Math.max(0, Math.min(field.y * visible.height, visible.height - boxHeight))
  page.drawImage(picture, {
    x: left + (boxWidth - picture.width * scale) / 2, y: visible.height - top - boxHeight,
    width: picture.width * scale, height: picture.height * scale,
  })
}

// ชื่อ เวลา และรหัสอยู่ท้ายหน้า ไม่ทับชื่อที่พิมพ์ไว้ใต้เส้นลงชื่อในแบบฟอร์ม
function drawFooter(page, { name, signedAt, reference }, visible, available, plain) {
  const footer = layoutText(`ลงลายเซ็นในระบบโดย ${name} เมื่อ ${signedTime.format(signedAt)} · ` +
    (reference === null ? 'ตัวอย่าง ยังไม่ได้อนุมัติ' : 'รหัสอ้างอิง '), available)
  const width = footer.width + (reference === null ? 0 : plain.widthOfTextAtSize(reference, 1))
  const size = Math.min(FOOTER.size, Math.max(visible.width - FOOTER.margin * 2, 1) / width)
  drawText(page, footer, { x: FOOTER.margin, y: FOOTER.bottom, size })
  // อักษรมาตรฐานเพื่อให้คัดลอกและค้นหารหัสใน PDF ได้
  if (reference !== null) page.drawText(reference, { x: FOOTER.margin + footer.width * size, y: FOOTER.bottom, size, font: plain, color: INK })
}

/**
 * fields: ตำแหน่งของ signature, comment, date และ evaluation (มีเฉพาะ ENG.P.01) ตาม form-fields.js โดย page เริ่มที่ 1
 * previewPage: เลขหน้าที่ต้องการดูตัวอย่าง ได้เฉพาะหน้านั้นและมีคำว่าตัวอย่างแทนรหัสอ้างอิง หรือ null เมื่อสร้างสำเนาจริง
 */
export async function stampPdf({ pdf, image, name, signedAt, reference, fields, comment, evaluation, previewPage = null }) {
  const source = await PDFDocument.load(pdf, { updateMetadata: false })
  const numbers = [...new Set(Object.values(fields).map((field) => field.page)), ...(previewPage === null ? [] : [previewPage])]
  if (Math.max(...numbers) > source.getPageCount()) throw new RangeError('PAGE_OUT_OF_RANGE')
  let document = source
  if (previewPage !== null) {
    document = await PDFDocument.create({ updateMetadata: false })
    const [copy] = await document.copyPages(source, [previewPage - 1])
    document.addPage(copy)
  }
  const available = await loadFonts()
  const picture = await document.embedPng(image)
  const plain = await document.embedFont(StandardFonts.Helvetica)

  for (const number of previewPage === null ? new Set(numbers) : [previewPage]) {
    const page = document.getPage(previewPage === null ? number - 1 : 0)
    const visible = visiblePage(page)
    const here = (field) => field?.page === number
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...visible.matrix))
    if (here(fields.comment)) drawComment(page, comment, fields.comment, visible, available)
    if (here(fields.evaluation)) drawEvaluation(page, evaluation, fields.evaluation, visible)
    if (here(fields.date)) drawDate(page, signedAt, fields.date, visible, available)
    if (here(fields.signature)) drawSignature(page, picture, fields.signature, visible)
    if (here(fields.signature) || previewPage !== null) drawFooter(page, { name, signedAt, reference }, visible, available, plain)
    page.pushOperators(popGraphicsState())
  }
  return Buffer.from(await document.save())
}
