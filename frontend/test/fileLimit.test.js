import test from 'node:test'
import assert from 'node:assert/strict'
import { MAX_PDF_BYTES, tooLargePdf } from '../src/components/ui/fileLimit.ts'

const pdfAccept = '.pdf,application/pdf'

test('PLAN-07 rejects a PDF above 5 MiB before upload, and keeps files at the limit', () => {
  assert.equal(MAX_PDF_BYTES, 5 * 1024 * 1024)
  assert.equal(tooLargePdf({ size: MAX_PDF_BYTES + 1 }, pdfAccept), true)
  assert.equal(tooLargePdf({ size: MAX_PDF_BYTES }, pdfAccept), false)
  assert.equal(tooLargePdf(undefined, pdfAccept), false)
})

test('PLAN-07 leaves image and JSON choosers to their own server limits', () => {
  assert.equal(tooLargePdf({ size: MAX_PDF_BYTES + 1 }, 'image/jpeg,image/png'), false)
  assert.equal(tooLargePdf({ size: MAX_PDF_BYTES + 1 }, '.json,application/json'), false)
})
