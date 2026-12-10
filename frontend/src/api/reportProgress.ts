export type ReportProgress = { progressSummary: string; nextSteps: string }

export function readReportProgress(value: unknown): ReportProgress {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError('Invalid report progress')
  }

  const { progressSummary, nextSteps } = value as Record<string, unknown>
  if (!isProgressText(progressSummary) || !isProgressText(nextSteps)) {
    throw new TypeError('Invalid report progress')
  }
  return { progressSummary: progressSummary.trim(), nextSteps: nextSteps.trim() }
}

function isProgressText(value: unknown): value is string {
  if (typeof value !== 'string' || value.includes('\0')) return false
  const text = value.trim()
  return text.length > 0 && [...text].length <= 2000
}

export function projectReportProgress(value: unknown): { progress?: ReportProgress } {
  return value === undefined ? {} : { progress: readReportProgress(value) }
}
