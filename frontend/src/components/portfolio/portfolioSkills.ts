export const MAX_PORTFOLIO_SKILLS = 10
export const PORTFOLIO_SKILL_GROUPS = [
  { name: 'ภาษาโปรแกรม', skills: ['JavaScript', 'TypeScript', 'Python', 'Java', 'C#'] },
  { name: 'พัฒนาเว็บ', skills: ['HTML', 'CSS', 'React', 'Next.js', 'Vue.js', 'Node.js', 'Express'] },
  { name: 'ฐานข้อมูล', skills: ['PostgreSQL', 'MySQL', 'MongoDB'] },
  { name: 'ออกแบบ', skills: ['UX/UI', 'Figma', 'Wireframing', 'Prototyping'] },
  { name: 'เครื่องมือและการทดสอบ', skills: ['Git', 'GitHub', 'API Design', 'Software Testing'] },
]
export function skillKey(skill: string) { return skill.trim().toLowerCase() }
export function portfolioSkillsError(skills: string[]) {
  if (!skills.length || skills.length > MAX_PORTFOLIO_SKILLS || skills.some(s => !s.trim() || [...s.trim()].length > 60)) return 'เลือก 1–10 ทักษะ ทักษะละไม่เกิน 60 ตัวอักษร'
  if (new Set(skills.map(skillKey)).size !== skills.length) return 'กรุณาลบทักษะที่ซ้ำกัน'
  return ''
}
export function addPortfolioSkill(selected: string[], value: string): { skills: string[]; error: string } {
  const skill = value.trim()
  if (!skill || [...skill].length > 60) return { skills: selected, error: 'ทักษะต้องมี 1–60 ตัวอักษร' }
  if (selected.some(s => skillKey(s) === skillKey(skill))) return { skills: selected, error: 'เลือกทักษะนี้ไว้แล้ว' }
  if (selected.length >= MAX_PORTFOLIO_SKILLS) return { skills: selected, error: 'เลือกได้สูงสุด 10 ทักษะ เอาบางรายการออกเพื่อเลือกเพิ่ม' }
  return { skills: [...selected, skill], error: '' }
}
export function portfolioSkillGroups(selected: string[]) {
  const known = new Set(PORTFOLIO_SKILL_GROUPS.flatMap(g => g.skills.map(skillKey)))
  const existing = selected.filter(s => !known.has(skillKey(s)))
  return existing.length ? [...PORTFOLIO_SKILL_GROUPS, { name: 'ทักษะเดิมและทักษะอื่น', skills: existing }] : PORTFOLIO_SKILL_GROUPS
}