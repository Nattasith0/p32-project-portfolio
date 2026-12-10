import { getApiHealth } from '../../api/healthApi'

export type ApiHealthState = {
    status: 'loading' | 'success' | 'error'
    message: string
}

// รอให้คำขอจบก่อนนับรอบถัดไป เพื่อไม่ให้คำขอตรวจสถานะซ้อนกัน
export const HEALTH_POLL_INTERVAL_MS = 15_000
export const HEALTH_REQUEST_TIMEOUT_MS = 5_000

/** ตรวจการเชื่อมต่อจนกว่าจะเรียก cleanup ของ effect ที่เป็นเจ้าของ */
export function startApiHealthMonitor(onChange: (state: ApiHealthState) => void): () => void {
    let stopped = false
    let currentRequest: AbortController | undefined
    let nextCheck: ReturnType<typeof setTimeout> | undefined
    let requestTimeout: ReturnType<typeof setTimeout> | undefined

    async function checkHealth() {
        const controller = new AbortController()
        currentRequest = controller
        requestTimeout = setTimeout(() => controller.abort(), HEALTH_REQUEST_TIMEOUT_MS)

        try {
            const data = await getApiHealth(controller.signal)
            if (!stopped) onChange({ status: 'success', message: data.message })
        } catch {
            if (!stopped) {
                onChange({ status: 'error', message: 'ยังไม่สามารถติดต่อบริการ P32 ได้' })
            }
        } finally {
            clearTimeout(requestTimeout)
            currentRequest = undefined
            if (!stopped) nextCheck = setTimeout(checkHealth, HEALTH_POLL_INTERVAL_MS)
        }
    }

    void checkHealth()

    return () => {
        stopped = true
        clearTimeout(nextCheck)
        clearTimeout(requestTimeout)
        currentRequest?.abort()
    }
}
