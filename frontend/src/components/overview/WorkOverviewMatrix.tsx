'use client'

import Link from 'next/link'
import { useState } from 'react'
import { offeringLabel, overviewOfferings, stagePage, stagesFor, stateLabels } from '../../api/workOverviewApi'
import type { OverviewArea, OverviewState } from '../../api/workOverviewApi'
import { reportDeadlineDate } from '../reports/reportDisplay'
import { Card, PageHead, Row, Rows } from '../ui/Kit'
import type { Tone } from '../ui/Kit'
import OverviewStatus from './OverviewStatus'
import { useWorkOverview } from './useWorkOverview'
import styles from './WorkOverview.module.css'

const marks: Record<OverviewState, string> = { you: '●', waiting: '○', done: '✓', failed: '✕', none: '–' }
const tones: Record<OverviewState, Tone> = { you: 'wait', waiting: 'idle', done: 'ok', failed: 'bad', none: 'idle' }

const wording = {
  advisor: { title: 'ทุกกลุ่มที่ดูแล', empty: 'ยังไม่มีกลุ่มที่คุณเป็นที่ปรึกษา' },
  'course-manager': { title: 'ทุกกลุ่มในรายวิชา', empty: 'ยังไม่มีกลุ่มในรายวิชาที่คุณดูแล' },
} as const

export default function WorkOverviewMatrix({ area }: { area: OverviewArea }) {
  const { projects, error, reload } = useWorkOverview(area)
  const stages = stagesFor(area)
  const [chosenOffering, setOffering] = useState('')
  const [chosenProject, setProject] = useState('')

  const { labels: offerings, initial } = overviewOfferings(projects ?? [])
  const offering = offerings.includes(chosenOffering) ? chosenOffering : initial
  const shown = (projects ?? []).filter((project) => offeringLabel(project) === offering)
    .sort((a, b) => a.groupLabel.localeCompare(b.groupLabel, 'th', { numeric: true }))
  const selected = shown.find((project) => project.projectId === chosenProject) ?? shown[0]

  return (
    <div className={styles.page}>
      <PageHead title={wording[area].title}>
        {offerings.length > 0 && (
          <select aria-label="รายวิชาและภาคเรียน" value={offering} onChange={(event) => setOffering(event.target.value)}>
            {offerings.map((key) => <option key={key}>{key}</option>)}
          </select>
        )}
      </PageHead>
      {projects === null ? <OverviewStatus error={error} reload={reload} /> : !selected ? (
        <p className={styles.notice}>{wording[area].empty}</p>
      ) : (
        <>
          <section className={styles.matrix} aria-label={`ทุกกลุ่ม ${offering}`}>
            <ul className={styles.legend} aria-label="ความหมายของเครื่องหมาย">
              {(Object.keys(marks) as OverviewState[]).map((state) => (
                <li key={state}><span className={styles.mark} data-state={state} aria-hidden="true">{marks[state]}</span>{stateLabels[state]}</li>
              ))}
            </ul>
            <div className={styles.scroll} role="region" aria-label="ตารางสถานะทุกกลุ่ม" tabIndex={0}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">กลุ่ม</th>
                    {stages.map(([stage, short, title]) => <th key={stage} scope="col" title={title}>{short}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {shown.map((project) => (
                    <tr key={project.projectId} data-selected={project.projectId === selected.projectId}>
                      <th scope="row">
                        <button type="button" aria-pressed={project.projectId === selected.projectId} onClick={() => setProject(project.projectId)}>{project.groupLabel}</button>
                      </th>
                      {stages.map(([stage]) => {
                        const state = project.stages[stage]?.state ?? 'none'
                        return (
                          <td key={stage}>
                            <span className={styles.mark} data-state={state} title={stateLabels[state]}>
                              {state === 'you' ? stateLabels.you : <><span aria-hidden="true">{marks[state]}</span><span className="visually-hidden">{stateLabels[state]}</span></>}
                            </span>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <Card title={selected.groupLabel}>
            <Rows>{stages.map(([stage, , title]) => {
              const state = selected.stages[stage]?.state ?? 'none'
              const dueOn = selected.stages[stage]?.dueOn
              const href = state === 'you' ? stagePage(area, stage) : null
              return (
                <Row key={stage} title={title} tag={stateLabels[state]} tone={tones[state]}
                  note={dueOn && <>ครบกำหนด <time dateTime={dueOn}>{reportDeadlineDate.format(new Date(dueOn))}</time></>}
                  action={href && <Link data-button className={styles.open} href={href} aria-label={`เปิด ${title}`}>เปิด</Link>} />
              )
            })}</Rows>
          </Card>
        </>
      )}
    </div>
  )
}
