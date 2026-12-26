import { Worker } from 'node:worker_threads'

const TIME_LIMIT_MS = 15_000

// ไฟล์มาจากนักศึกษา จึงอ่านและเขียน PDF แยกเธรดและจำกัดเวลา ไฟล์ที่ทำให้ช้าหรือค้างไม่หยุดทั้งระบบ
// คืน { result } หรือ { failure: 'unsupported' | 'page_out_of_range' | 'comment_too_long' }
function run(task, input, timeLimitMs = TIME_LIMIT_MS) {
  return new Promise((resolve) => {
    const worker = new Worker(new URL('./pdf-stamp.worker.js', import.meta.url), {
      workerData: { task, input }, resourceLimits: { maxOldGenerationSizeMb: 512 }, stdout: true, stderr: true,
    })
    const finish = (outcome) => {
      clearTimeout(timer)
      resolve(outcome)
      worker.terminate()
    }
    const timer = setTimeout(() => finish({ failure: 'unsupported' }), timeLimitMs)
    worker.once('message', finish)
    worker.once('error', () => finish({ failure: 'unsupported' }))
    worker.once('exit', () => finish({ failure: 'unsupported' }))
  })
}

export const readPdfPages = (pdf, timeLimitMs) => run('pages', { pdf }, timeLimitMs)
export const signPdf = (input, timeLimitMs) => run('stamp', input, timeLimitMs)
