import assert from 'node:assert/strict'
import test from 'node:test'
import { addPortfolioSkill, portfolioSkillGroups, portfolioSkillsError } from '../src/components/portfolio/portfolioSkills.ts'

test('skill options retain existing free-text values without replacing them with the catalog', () => {
  const groups = portfolioSkillGroups(['SQL', 'React', 'ทักษะเฉพาะทาง'])
  assert.deepEqual(groups.at(-1).skills, ['SQL', 'ทักษะเฉพาะทาง'])
  assert.ok(groups.find(g => g.name === 'พัฒนาเว็บ').skills.includes('React'))
})
test('adding a skill trims it and rejects duplicates across casing without changing the selection', () => {
  assert.deepEqual(addPortfolioSkill(['React'], '  Python  '), { skills: ['React', 'Python'], error: '' })
  assert.deepEqual(addPortfolioSkill(['React'], ' react ').skills, ['React'])
  assert.ok(addPortfolioSkill(['React'], ' react ').error)
})
test('a custom skill keeps the existing 60-code-point limit including non-BMP characters', () => {
  assert.equal(addPortfolioSkill([], '🧪'.repeat(60)).error, '')
  assert.ok(addPortfolioSkill([], '🧪'.repeat(61)).error)
  assert.ok(addPortfolioSkill([], '  ').error)
})
test('a picker cannot add an eleventh skill and removing one lets another be added', () => {
  const selected = Array.from({ length: 10 }, (_, i) => 'Skill ' + i)
  assert.deepEqual(addPortfolioSkill(selected, 'Python').skills, selected)
  assert.ok(addPortfolioSkill(selected, 'Python').error)
  assert.equal(addPortfolioSkill(selected.slice(1), 'Python').skills.length, 10)
})
test('draft validation covers empty selection, duplicates and lengths even outside the picker', () => {
  for (const skills of [[], [' '], ['React', ' react '], ['x'.repeat(61)], Array(11).fill('x')]) assert.ok(portfolioSkillsError(skills))
  assert.equal(portfolioSkillsError(['React', 'SQL']), '')
})