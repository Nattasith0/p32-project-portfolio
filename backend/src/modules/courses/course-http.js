const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value) {
  return typeof value === 'string' && value.length === 36 && UUID_PATTERN.test(value)
}

export function validRevision(value) {
  return Number.isInteger(value) && value > 0 && value < 2147483647
}

// FormData ส่งบรรทัดใหม่เป็น CRLF จึงแปลงกลับเป็น LF ให้นับและเก็บได้เท่ากับที่ผู้ใช้พิมพ์
export function readText(value, limit) {
  if (typeof value !== 'string' || !value.isWellFormed() || value.includes('\0')) return null
  const text = value.replaceAll('\r\n', '\n').trim()
  return text && [...text].length <= limit ? text : null
}

export function sendError(request, response, status, code, message) {
  return response.status(status).json({ code, message, request_id: request.requestId })
}
