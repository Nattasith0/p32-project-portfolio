import { createContext } from 'react'
import type { WorkspaceAccess } from '../../api/reportMenuApi'

export const WorkspaceAccessContext = createContext<WorkspaceAccess | null>(null)
