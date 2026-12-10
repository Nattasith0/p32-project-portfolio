'use client'

import { useEffect, useId, useRef, useState } from 'react'
import AppIcon from '../ui/AppIcon'
import { addPortfolioSkill, MAX_PORTFOLIO_SKILLS, portfolioSkillGroups, portfolioSkillsError, skillKey } from './portfolioSkills'
import design from './PortfolioSkillPicker.module.css'

export default function PortfolioSkillPicker({ value, onApply, onClose }: { value: string[]; onApply: (skills: string[]) => void; onClose: () => void }) {
  const [selected, setSelected] = useState(() => [...value])
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('ทั้งหมด')
  const [error, setError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const id = useId()
  const groups = portfolioSkillGroups([...new Set([...value, ...selected])])
  const needle = skillKey(query)
  const visible = groups.filter(g => category === 'ทั้งหมด' || g.name === category)
    .map(g => ({ ...g, skills: g.skills.filter(s => skillKey(s).includes(needle)) })).filter(g => g.skills.length)
  const hasExact = groups.some(g => g.skills.some(s => skillKey(s) === needle))
  useEffect(() => {
    const element = dialog.current
    const previous = document.activeElement
    element?.showModal()
    search.current?.focus()
    return () => { element?.close(); if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true }) }
  }, [])
  function add(skill: string) {
    const result = addPortfolioSkill(selected, skill)
    setSelected(result.skills)
    setError(result.error)
  }
  function remove(skill: string) { setSelected(current => current.filter(s => skillKey(s) !== skillKey(skill))); setError('') }
  return <dialog ref={dialog} className={design.dialog} aria-labelledby={id + '-title'} aria-describedby={id + '-help'} onCancel={onClose}>
    <header className={design.header}><div><span>ทักษะที่ใช้ในผลงาน</span><h2 id={id + '-title'}>เลือกทักษะ</h2></div><button type="button" className={design.close} aria-label="ปิดตัวเลือกทักษะ" onClick={onClose}><AppIcon name="close" /></button></header>
    <div className={design.body}>
      <p id={id + '-help'}>ค้นหาและเลือกได้หลายรายการ สูงสุด 10 ทักษะ ทักษะที่บันทึกไว้เดิมยังคงอยู่</p>
      <section className={design.selected} aria-label="ทักษะที่เลือก"><div className={design.count}><h3>ทักษะที่เลือก</h3><span aria-live="polite">{selected.length} / {MAX_PORTFOLIO_SKILLS}</span></div><div className={design.chips}>
        {selected.map(skill => <button type="button" key={skill} onClick={() => remove(skill)} aria-label={`เอา ${skill} ออก`}>{skill}<AppIcon name="close" /></button>)}
        {!selected.length && <span>ยังไม่ได้เลือกทักษะ</span>}
      </div></section>
      <label className={design.search} htmlFor={id + '-search'}>ค้นหาทักษะ<input ref={search} id={id + '-search'} type="search" value={query} onChange={e => { setQuery(e.target.value); setError('') }} placeholder="เช่น React, Python, UX/UI" /></label>
      <div className={design.categories} role="group" aria-label="หมวดทักษะ">{['ทั้งหมด', ...groups.map(g => g.name)].map(name => <button type="button" key={name} aria-pressed={category === name} onClick={() => setCategory(name)}>{name}</button>)}</div>
      {error && <p className={design.error} role="alert">{error}</p>}
      {selected.length === MAX_PORTFOLIO_SKILLS && <p className={design.hint} role="status">เลือกครบ 10 ทักษะแล้ว เอาบางรายการออกเพื่อเลือกเพิ่ม</p>}
      {visible.map(group => <fieldset className={design.group} key={group.name}><legend>{group.name}</legend><div className={design.options}>{group.skills.map(skill => {
        const checked = selected.some(s => skillKey(s) === skillKey(skill))
        return <label key={skill} data-selected={checked}><input type="checkbox" checked={checked} disabled={!checked && selected.length >= MAX_PORTFOLIO_SKILLS} onChange={() => checked ? remove(skill) : add(skill)} />{skill}</label>
      })}</div></fieldset>)}
      {!visible.length && <p className={design.empty} role="status">ไม่พบทักษะที่ค้นหา ลองเปลี่ยนคำค้นหรือเลือกหมวดทั้งหมด</p>}
      {needle && !hasExact && <div className={design.other}><p>ถ้าไม่มีทักษะในรายการ สามารถเพิ่มชื่อทักษะที่คุณใช้ได้</p><button type="button" disabled={selected.length >= MAX_PORTFOLIO_SKILLS || [...query.trim()].length > 60} onClick={() => { const result = addPortfolioSkill(selected, query); setSelected(result.skills); setError(result.error); if (!result.error) { setQuery(''); setCategory('ทั้งหมด') } }}>เพิ่ม “{query.trim()}”</button><small>ไม่เกิน 60 ตัวอักษร</small></div>}
    </div>
    <footer className={design.footer}><span>เลือกแล้วกดใช้ จากนั้นบันทึกข้อมูลผลงาน</span><div><button type="button" onClick={onClose}>ยกเลิก</button><button type="button" className={design.apply} disabled={Boolean(portfolioSkillsError(selected))} onClick={() => { onApply(selected); onClose() }}>ใช้ทักษะที่เลือก</button></div></footer>
  </dialog>
}