'use client'

import { useCallback, useEffect, useState } from 'react'
import { loadWorkOverview, WorkOverviewError } from '../../api/workOverviewApi'
import type { OverviewArea, OverviewProject } from '../../api/workOverviewApi'

export function useWorkOverview(area: OverviewArea) {
  const [projects, setProjects] = useState<OverviewProject[] | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    loadWorkOverview(area, controller.signal).then(
      (items) => { if (!controller.signal.aborted) setProjects(items) },
      (reason: unknown) => {
        if (controller.signal.aborted) return
        const status = reason instanceof WorkOverviewError ? reason.status : 0
        setProjects(null)
        setError(status === 401 ? 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่'
          : status === 403 ? 'บัญชีนี้ไม่มีสิทธิ์ดูสถานะงานแล้ว' : 'โหลดสถานะงานไม่ได้ กรุณาลองอีกครั้ง')
      },
    )
    return () => controller.abort()
  }, [area, revision])

  const reload = useCallback(() => {
    setProjects(null)
    setError('')
    setRevision((value) => value + 1)
  }, [])

  return { projects, error, reload }
}
