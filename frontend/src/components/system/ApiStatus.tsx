'use client'

import { useEffect, useState } from 'react'
import { startApiHealthMonitor, type ApiHealthState } from './apiHealthMonitor'

export default function ApiStatus() {
    const [apiState, setApiState] = useState<ApiHealthState>({ status: 'loading', message: '' })

    useEffect(() => startApiHealthMonitor(setApiState), [])

    if (apiState.status === 'loading') {
        return <p role="status">กำลังตรวจการเชื่อมต่อ...</p>
    }

    if (apiState.status === 'error') {
        return <p role="alert">{apiState.message}</p>
    }

    return <p role="status">{apiState.message}</p>
}
