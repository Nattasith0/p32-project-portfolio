import assert from 'node:assert/strict'
import test from 'node:test'
import { draftCaseIdAfter, incompletePeriodError, listSpecialCases, recordSpecialCaseDecision, SpecialCaseError, specialCaseErrorMessage } from '../src/api/specialCaseApi.ts'

const caseId = '00000000-0000-4000-8000-000000000081'

test('PLAN-14 requires both approved I dates in order and never fills a default period', () => {
  assert.equal(incompletePeriodError('approved', '2027-03-15', '2027-05-14'), '')
  assert.equal(incompletePeriodError('approved', '2027-03-15', '2027-03-15'), '')
  assert.equal(incompletePeriodError('approved', '', ''), 'ผลอนุมัติคำร้อง I ต้องระบุวันเริ่มและวันครบกำหนดตามเอกสารอนุมัติ')
  assert.equal(incompletePeriodError('approved', '', '2027-05-14'), 'กรุณาระบุวันเริ่มตามเอกสารอนุมัติคำร้อง I')
  assert.equal(incompletePeriodError('approved', '2027-03-15', ''), 'กรุณาระบุวันครบกำหนดตามเอกสารอนุมัติคำร้อง I')
  assert.equal(incompletePeriodError('approved', '2027-03-15', '2027-03-14'), 'วันครบกำหนดต้องไม่อยู่ก่อนวันเริ่ม')
  assert.equal(incompletePeriodError('approved', '2570-03-15', '2570-05-14'), 'วันเริ่มและวันครบกำหนดต้องเป็นวันที่จริงรูปแบบปี ค.ศ.')
  assert.equal(incompletePeriodError('declined', '', ''), '')
  assert.equal(incompletePeriodError('declined', '2027-03-15', ''), 'วันเริ่มและวันครบกำหนดใช้กับผลอนุมัติคำร้อง I เท่านั้น')
})

test('PLAN-14 reads recorded I periods, keeps legacy approvals without dates and rejects partial dates', async (t) => {
  let decision
  t.mock.method(globalThis, 'fetch', async () => Response.json({ cases: [{ caseId, kind: 'incomplete', decision }], recorder: null, nextCursor: null }))
  const read = async () => (await listSpecialCases(caseId, null, new AbortController().signal)).cases[0].decision.incompletePeriod
  decision = { outcome: 'approved', incompletePeriod: { startDate: '2027-03-15', dueDate: '2027-05-14' } }
  assert.deepEqual(await read(), decision.incompletePeriod)
  decision = { outcome: 'approved', incompletePeriod: null }
  assert.equal(await read(), null)
  decision = { outcome: 'approved' }
  assert.equal(await read(), null)
  for (decision of [
    { outcome: 'approved', incompletePeriod: { startDate: '2027-03-15' } },
    { outcome: 'approved', incompletePeriod: { startDate: '2027-05-14', dueDate: '2027-03-15' } },
  ]) await assert.rejects(read(), TypeError)
})

test('PLAN-14 shows which I date the server rejected', async (t) => {
  t.mock.method(globalThis, 'fetch', async (path) => path === '/api/v1/auth/csrf'
    ? Response.json({ csrfToken: 'c'.repeat(43) })
    : Response.json({ code: 'SPECIAL_CASE_PERIOD_INVALID', message: 'กรุณาระบุวันครบกำหนดตามเอกสารอนุมัติคำร้อง I' }, { status: 400 }))
  const form = new FormData()
  form.set('pdf', new File(['%PDF-1.7\nfixture'], 'approval.pdf', { type: 'application/pdf' }))
  await assert.rejects(recordSpecialCaseDecision(caseId, form, new AbortController().signal),
    (error) => specialCaseErrorMessage(error) === 'กรุณาระบุวันครบกำหนดตามเอกสารอนุมัติคำร้อง I')
})

test('PLAN-17 keeps the draft case id for a safe retry but replaces it after the server says it is already used', () => {
  assert.equal(draftCaseIdAfter(caseId, new TypeError('network')), caseId)
  assert.equal(draftCaseIdAfter(caseId, new SpecialCaseError(500)), caseId)
  assert.equal(draftCaseIdAfter(caseId, new SpecialCaseError(409)), null)
})
