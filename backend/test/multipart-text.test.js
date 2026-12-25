import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import express from 'express'
import { readText } from '../src/modules/courses/course-http.js'
import { createPdfUpload } from '../src/modules/project-requests/pdf-upload.js'
import { parseStudentReport } from '../src/modules/reports/report-progress.js'

// หน้าเว็บนับบรรทัดใหม่เป็นหนึ่งตัว แต่ FormData ส่งเป็น CRLF ฝั่งรับต้องนับได้เท่ากัน
const longText = 'ก'.repeat(990) + '\n'.repeat(10) + 'ข'.repeat(1000)
const pdf = new Blob(['%PDF-1.7\n%%EOF\n'], { type: 'application/pdf' })

function form(fields) {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.set(name, value)
  data.set('pdf', pdf, 'test.pdf')
  return data
}

test('text of exactly the limit keeps its line breaks through a real multipart request', async (t) => {
  const app = express()
  const invalid = (_request, response) => response.status(400).json({})
  app.post('/upload', createPdfUpload({
    readFields: (data) => {
      const note = readText(data.get('note'), 2000)
      return note === null ? null : { note }
    },
    required: ['note'], files: ['pdf'], invalid,
  }), (request, response) => response.json({ note: request.body.note }))
  app.post('/report', parseStudentReport, (request, response) => response.json(request.reportProgress))
  const server = app.listen(0, '127.0.0.1')
  t.after(() => server.close())
  await once(server, 'listening')
  const send = (path, fields) => fetch(`http://127.0.0.1:${server.address().port}${path}`, { method: 'POST', body: form(fields) })

  assert.equal([...longText].length, 2000)
  const upload = await send('/upload', { note: longText })
  assert.equal(upload.status, 200)
  assert.equal((await upload.json()).note, longText)
  assert.equal((await send('/upload', { note: longText + 'ค' })).status, 400)

  const report = await send('/report', { progressSummary: longText, nextSteps: 'หนึ่ง\nสอง' })
  assert.equal(report.status, 200)
  assert.deepEqual(await report.json(), { progressSummary: longText, nextSteps: 'หนึ่ง\nสอง' })
  assert.equal((await send('/report', { progressSummary: longText + 'ค', nextSteps: 'x' })).status, 400)
})
