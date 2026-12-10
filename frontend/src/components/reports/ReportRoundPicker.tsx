'use client'

import { useId } from 'react'
import { isReportRound, REPORT_ROUNDS } from '../../api/reportRounds'
import type { ReportRound } from '../../api/reportRounds'
import styles from './ReportWorkspace.module.css'

export default function ReportRoundPicker({ roundNumber, onChange }: {
  roundNumber: ReportRound
  onChange: (round: ReportRound) => void
}) {
  const id = useId()
  return (
    <div className={styles.projectPicker}>
      <label htmlFor={id}>รอบรายงาน</label>
      <select id={id} value={roundNumber} onChange={(event) => {
        const round = Number(event.currentTarget.value)
        if (isReportRound(round)) onChange(round)
      }}>
        {REPORT_ROUNDS.map((round) => <option key={round} value={round}>รอบที่ {round}</option>)}
      </select>
    </div>
  )
}
