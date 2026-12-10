const UUID_SEGMENT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SAFE_CODE = /^[A-Za-z0-9_]{1,40}$/
const SOURCE_FRAME = /[\\/]backend[\\/]src[\\/]([A-Za-z0-9_.\\/-]{1,180}\.js):(\d+)/

// เก็บเฉพาะรูปแบบเส้นทาง ไม่เก็บ query รหัสรายการ หรือข้อความที่ผู้ใช้ใส่มา
export function normalizePath(url) {
  return url.split('?')[0].split('/').map((segment) => {
    if (segment === '') return segment
    if (UUID_SEGMENT.test(segment)) return ':id'
    if (/^\d+$/.test(segment)) return ':n'
    return /^[a-z0-9-]{1,40}$/.test(segment) ? segment : ':value'
  }).join('/').slice(0, 300)
}

// ไม่เก็บข้อความผิดพลาด เพราะอาจมีข้อมูลจากคำขอหรือฐานข้อมูลปนอยู่
export function describeError(error) {
  if (!(error instanceof Error)) return { errorCode: null, source: null }
  const errorCode = [error.code, error.name].find((value) => typeof value === 'string' && SAFE_CODE.test(value)) ?? null
  const frame = SOURCE_FRAME.exec(error.stack ?? '')
  return { errorCode, source: frame ? `${frame[1].replaceAll('\\', '/')}:${frame[2]}` : null }
}

function reportWriteFailure(logger, requestId) {
  try {
    logger.error('P32 system log write failed', { request_id: requestId })
  } catch {
    // การบันทึก log ต้องไม่ทำให้คำขอเดิมล้ม
  }
}

// วางหลัง requestContext และก่อน routes บันทึกทุกคำตอบ 5xx หลังส่งเสร็จ
export function createErrorRecorder({ repository, logger = console }) {
  return function recordServerErrors(request, response, next) {
    response.on('finish', async () => {
      if (response.statusCode < 500) return
      try {
        await repository.recordError({
          requestId: request.requestId,
          method: request.method.slice(0, 10),
          path: normalizePath(request.originalUrl),
          status: response.statusCode,
          ...describeError(request.failure),
          userId: request.auth?.userId ?? null,
        })
      } catch {
        reportWriteFailure(logger, request.requestId)
      }
    })
    next()
  }
}

export function createLoginRecorder({ repository, logger = console }) {
  return async function recordLogin(entry) {
    try {
      await repository.recordLogin(entry)
    } catch {
      reportWriteFailure(logger, entry.requestId)
    }
  }
}
