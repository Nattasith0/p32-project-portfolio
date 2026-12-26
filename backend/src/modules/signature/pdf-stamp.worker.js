import { parentPort, workerData } from 'node:worker_threads'
import { readPages, stampPdf } from './pdf-stamp.js'

const bytes = (value) => value && Buffer.from(value)
const FAILURES = { PAGE_OUT_OF_RANGE: 'page_out_of_range', COMMENT_TOO_LONG: 'comment_too_long' }
const { task, input } = workerData
try {
  const result = task === 'pages'
    ? await readPages(bytes(input.pdf))
    : await stampPdf({ ...input, pdf: bytes(input.pdf), image: bytes(input.image) })
  parentPort.postMessage({ result })
} catch (error) {
  parentPort.postMessage({ failure: FAILURES[error.message] ?? 'unsupported' })
}
