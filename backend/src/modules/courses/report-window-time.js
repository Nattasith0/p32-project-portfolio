// รับเวลาแบบ ISO 8601 ที่ระบุเขตเวลาเสมอ หน้าเว็บส่งเวลาไทยเป็น +07:00 ฐานเก็บเป็นจุดเวลาเดียวกัน
const TIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(?:Z|[+-](\d{2}):(\d{2}))$/

export function readWindowTime(value) {
  const match = typeof value === 'string' ? TIME_PATTERN.exec(value) : null
  if (!match) return null
  const [year, month, day, hour, minute, second, offsetHour, offsetMinute] = match.slice(1).map((part) => Number(part ?? 0))
  const date = new Date(Date.UTC(year, month - 1, day))
  if (year < 2000 || year > 2199 || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day ||
      hour > 23 || minute > 59 || second > 59 || offsetHour > 14 || offsetMinute > 59) return null
  return new Date(value).toISOString()
}
