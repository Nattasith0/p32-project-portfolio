export const REPORT_ROUNDS = [1, 2, 3] as const

export type ReportRound = (typeof REPORT_ROUNDS)[number]

export function isReportRound(value: unknown): value is ReportRound {
  return REPORT_ROUNDS.some((round) => round === value)
}

// รอบจากลิงก์คิวงาน ?round=2 ค่าอื่นกลับไปรอบ 1
export function reportRoundFromQuery(value: string | string[] | undefined): ReportRound {
  return value === '2' ? 2 : value === '3' ? 3 : 1
}
