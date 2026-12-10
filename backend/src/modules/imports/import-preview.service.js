import { isDeepStrictEqual } from 'node:util'
import { digestImportRecord } from './import-digest.js'

const MOCK_SOURCES = new Map([['IF01', 'P1P2'], ['IF02', 'P31']])
const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/

export function isMockImportId(value) {
  return typeof value === 'string' && ID_PATTERN.test(value) && value === value.trim()
}

function isPeriod(period) {
  return isMockImportId(period?.academic_year_id) && isMockImportId(period?.term_id)
}

function samePeriod(left, right) {
  return left.academic_year_id === right.academic_year_id && left.term_id === right.term_id
}

function sourceKey(interfaceId, sourceSystem, record) {
  return JSON.stringify([interfaceId, sourceSystem, record.source_record_id])
}

function recordKey(interfaceId, sourceSystem, record) {
  return JSON.stringify([interfaceId, sourceSystem, record.source_record_id, record.source_record_version])
}

export function isMockImportRecord(record) {
  return isMockImportId(record?.source_record_id) &&
    Number.isSafeInteger(record.source_record_version) && record.source_record_version > 0 &&
    record.data !== null && typeof record.data === 'object' && !Array.isArray(record.data)
}

function inspectProject(project, period, reference) {
  const issues = []
  if (!isMockImportId(project.approved_project_id)) issues.push('INVALID_PROJECT_ID')
  if (project.approval_status !== 'approved') issues.push('PROJECT_NOT_APPROVED')
  if (!Array.isArray(project.member_refs) || project.member_refs.length === 0 ||
      Array.from(project.member_refs).some((id) => !isMockImportId(id) || !reference.members.has(id))) {
    issues.push('UNKNOWN_PROJECT_MEMBER')
  }
  if (!isMockImportId(project.advisor_ref) || !reference.advisors.has(project.advisor_ref)) {
    issues.push('UNKNOWN_PROJECT_ADVISOR')
  }

  const offeringId = project.course_offering_id
  const needsMapping = offeringId === undefined || offeringId === null
  const offerings = reference.offerings.get(offeringId)
  const offeringMatches = offerings?.some((offering) => samePeriod(offering.period, period))
  if (!needsMapping) {
    if (!isMockImportId(offeringId)) issues.push('INVALID_COURSE_OFFERING_ID')
    else if (!offerings) issues.push('COURSE_OFFERING_NOT_FOUND')
    else if (!offeringMatches) issues.push('COURSE_OFFERING_PERIOD_MISMATCH')
  }

  return {
    status: issues.length ? 'error' : needsMapping ? 'pending' : 'ready',
    issues: needsMapping ? [...issues, 'COURSE_MAPPING_REQUIRED'] : issues,
    targetId: isMockImportId(project.approved_project_id) ? project.approved_project_id : null,
    matchedOfferingId: offeringMatches ? offeringId : null,
  }
}

function inspectOffering(offering) {
  const valid = isMockImportId(offering.course_offering_id) && isMockImportId(offering.course_code)
  return {
    status: valid ? 'ready' : 'error',
    issues: valid ? [] : ['INVALID_COURSE_OFFERING'],
    targetId: isMockImportId(offering.course_offering_id) ? offering.course_offering_id : null,
    matchedOfferingId: null,
  }
}

export function isMockImportBatch(batch) {
  const sourceSystem = MOCK_SOURCES.get(batch?.interface_id)
  return Boolean(sourceSystem) && batch.source_system === sourceSystem && batch.schema_version === 'mock-v1' &&
    isMockImportId(batch.batch_id) && isPeriod(batch.period) &&
    Array.isArray(batch.records) && batch.records.length > 0
}

/** Preview สำหรับสัญญาจำลอง ข้อมูลอ้างอิงและประวัติมาจากฝั่ง Backend */
export function previewImport(batch, snapshot) {
  if (!isMockImportBatch(batch)) {
    return { batch: null, issues: ['INVALID_MOCK_BATCH'], rows: [], canConfirm: false }
  }

  const interfaceId = batch.interface_id
  const sourceSystem = batch.source_system
  const reference = {
    offerings: Map.groupBy(snapshot.offerings, (entry) => entry.course_offering_id),
    members: new Set(snapshot.memberRefs),
    advisors: new Set(snapshot.advisorRefs),
  }
  const history = new Map(snapshot.importedRecords.map((record) => [
    recordKey(record.interface_id, record.source_system, record), record,
  ]))
  const latestVersion = new Map()
  for (const record of snapshot.importedRecords) {
    const key = sourceKey(record.interface_id, record.source_system, record)
    latestVersion.set(key, Math.max(latestVersion.get(key) ?? 0, record.source_record_version))
  }
  const period = {
    academic_year_id: batch.period.academic_year_id,
    term_id: batch.period.term_id,
  }

  const seenRecords = new Map()
  const seenTargets = new Map()
  function markDuplicate(row, key, seen, code) {
    if (key === null) return
    const first = seen.get(key)
    if (first) {
      for (const duplicate of [first, row]) {
        duplicate.status = 'error'
        if (!duplicate.issues.includes(code)) duplicate.issues.push(code)
      }
    } else {
      seen.set(key, row)
    }
  }

  const rows = Array.from(batch.records, (record, index) => {
    const row = {
      index,
      sourceRecordId: isMockImportId(record?.source_record_id) ? record.source_record_id : null,
      sourceRecordVersion: null,
      targetId: null,
      matchedOfferingId: null,
      status: 'error',
      issues: ['INVALID_RECORD'],
    }
    if (!isMockImportRecord(record)) return row
    row.sourceRecordVersion = record.source_record_version

    Object.assign(row, interfaceId === 'IF01'
      ? inspectOffering(record.data)
      : inspectProject(record.data, period, reference))

    const key = recordKey(interfaceId, sourceSystem, record)
    const previous = history.get(key)
    if (previous) {
      const same = previous.record_digest === undefined
        ? samePeriod(previous.period, period) && isDeepStrictEqual(previous.data, record.data)
        : previous.record_digest === digestImportRecord(period, record.data)
      row.status = same ? 'already_imported' : 'error'
      row.issues = same ? [] : ['RECORD_VERSION_CONFLICT']
    } else if (record.source_record_version < (latestVersion.get(sourceKey(interfaceId, sourceSystem, record)) ?? 0)) {
      row.status = 'error'
      row.issues.push('RECORD_VERSION_OUTDATED')
    }

    markDuplicate(row, record.source_record_id, seenRecords, 'DUPLICATE_SOURCE_RECORD')
    markDuplicate(row, row.targetId, seenTargets, 'DUPLICATE_TARGET')
    return row
  })

  return {
    batch: {
      id: batch.batch_id,
      interfaceId,
      period,
      referenceVersion: snapshot.referenceVersion,
    },
    issues: [],
    rows,
    canConfirm: rows.some((row) => row.status === 'ready') &&
      rows.every((row) => row.status === 'ready' || row.status === 'already_imported'),
  }
}
