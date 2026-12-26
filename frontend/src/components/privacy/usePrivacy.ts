'use client'

import { useCallback, useEffect, useState } from 'react'
import { getMyPrivacy, getPrivacyNotice, PrivacyError, privacyErrorMessage, type MyPrivacy, type PrivacyNotice } from '../../api/privacyApi'

type State = { mine: MyPrivacy | null; notice: PrivacyNotice | null; error: string }

/** สถานะความยินยอมของตัวเองกับข้อความในประกาศฉบับปัจจุบัน */
export function usePrivacy() {
  const [state, setState] = useState<State>({ mine: null, notice: null, error: '' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([getMyPrivacy(controller.signal), getPrivacyNotice(controller.signal)]).then(
      ([mine, notice]) => { if (!controller.signal.aborted) setState({ mine, notice, error: '' }) },
      (failure) => {
        if (controller.signal.aborted) return
        // 404 คือระบบที่ยังไม่เปิดส่วนนี้ ไม่ต้องแสดงอะไร
        const error = failure instanceof PrivacyError && failure.status === 404 ? '' : privacyErrorMessage(failure)
        setState((current) => ({ ...current, error }))
      },
    )
    return () => controller.abort()
  }, [attempt])

  const setMine = useCallback((mine: MyPrivacy) => setState((current) => ({ ...current, mine })), [])
  const reload = useCallback(() => setAttempt((value) => value + 1), [])
  return { ...state, setMine, reload }
}
