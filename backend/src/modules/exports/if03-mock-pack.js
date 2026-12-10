import { createHash } from 'node:crypto'

const evidenceTypes = ['proposal', 'progress', 'output', 'feedback']
const sourceSystems = ['P31', 'P32']
const identifierPattern = /^[A-Z0-9][A-Z0-9_-]{0,95}$/i
const schemaVersion = 'if03-mock-v1'

function readId(value, field) {
  if (typeof value !== 'string' || !identifierPattern.test(value)) {
    throw new TypeError('Invalid IF03 ' + field)
  }
  return value
}

function readVersion(value, field) {
  if (!Number.isSafeInteger(value) || value < 1) throw new TypeError('Invalid IF03 ' + field)
  return value
}

function readList(value, field) {
  if (!Array.isArray(value)) throw new TypeError('Invalid IF03 ' + field)
  return Array.from(value)
}

function readEvidence({ sourceSystem, evidenceRef, type, version, milestoneRef, outcomeRefs = [] }) {
  if (!sourceSystems.includes(sourceSystem)) throw new TypeError('Unknown IF03 evidence source')
  if (!evidenceTypes.includes(type)) throw new TypeError('Unknown IF03 evidence type')
  return {
    sourceSystem,
    evidenceRef: readId(evidenceRef, 'evidence reference'),
    type,
    version: readVersion(version, 'evidence version'),
    milestoneRef: readId(milestoneRef, 'milestone reference'),
    outcomeRefs: [...new Set(readList(outcomeRefs, 'outcome references').map((ref) => readId(ref, 'outcome reference')))].sort(),
  }
}

function hash(value) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex')
}

function sortByKey(entries) {
  return [...entries.keys()].sort().map((key) => entries.get(key))
}

export function createMockIf03Pack({ academicYearId, termId, courseOfferingId, ownerRef, version, evidenceRows }) {
  const scope = {
    academicYearId: readId(academicYearId, 'academic year'),
    termId: readId(termId, 'term'),
    courseOfferingId: readId(courseOfferingId, 'course offering'),
  }
  const dataOwnerRef = readId(ownerRef, 'data owner reference')
  const packVersion = readVersion(version, 'pack version')
  const projects = new Map()
  const evidenceByIdentity = new Map()

  for (const row of readList(evidenceRows, 'evidence rows')) {
    if (row == null || typeof row.approvedForIf03 !== 'boolean') {
      throw new TypeError('Missing IF03 evidence approval flag')
    }
    if (!row.approvedForIf03) continue

    if (row.academicYearId !== scope.academicYearId || row.termId !== scope.termId ||
        row.courseOfferingId !== scope.courseOfferingId) throw new RangeError('IF03 evidence scope mismatch')
    const projectId = readId(row.projectId, 'project identifier')
    const evidence = readEvidence(row)
    const key = JSON.stringify([evidence.sourceSystem, evidence.evidenceRef, evidence.version])
    const record = { projectId, ...evidence }
    if (evidenceByIdentity.has(key)) {
      if (JSON.stringify(evidenceByIdentity.get(key)) !== JSON.stringify(record)) {
        throw new RangeError('Conflicting IF03 evidence for the same source reference and version')
      }
      continue
    }
    evidenceByIdentity.set(key, record)
    if (!projects.has(projectId)) projects.set(projectId, new Map())
    projects.get(projectId).set(key, evidence)
  }

  const summary = {
    projectCount: projects.size,
    evidenceCount: evidenceByIdentity.size,
    evidenceByType: Object.fromEntries(evidenceTypes.map((type) => [type, 0])),
  }
  for (const { type } of evidenceByIdentity.values()) summary.evidenceByType[type]++

  const batchId = 'IF03-MOCK-' + hash([schemaVersion, scope, dataOwnerRef, packVersion])
  const pack = {
    schemaVersion,
    batchId,
    sourceSystem: 'P32',
    destinationSystem: 'P1',
    scope,
    ownerRef: dataOwnerRef,
    version: packVersion,
    summary,
    projects: [...projects.keys()].sort().map((projectId) => ({
      projectId, evidence: sortByKey(projects.get(projectId)),
    })),
  }
  return { ...pack, contentDigest: hash(pack) }
}
