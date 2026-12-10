import { createContext, useContext } from 'react'

export const WorkspaceDraftContext = createContext<{ confirmDiscard: () => boolean; clear: () => void; setDirty: (value: boolean) => void }>({ confirmDiscard: () => true, clear: () => {}, setDirty: () => {} })
export const useWorkspaceDraft = () => useContext(WorkspaceDraftContext)
