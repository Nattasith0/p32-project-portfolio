import { createAuthorizationRepository } from '../authorization/authorization.repository.js'
import { isMockImportId, isMockImportRecord } from './import-preview.service.js'

export function createMockImportRepository(database, referenceSnapshot) {
  if (typeof database?.query !== 'function' || !referenceSnapshot) {
    throw new TypeError('A query executor and mock reference snapshot are required')
  }
  const authorization = createAuthorizationRepository(database)

  async function hasActiveSystemAdmin(actorUserId) {
    // ใช้ key เดียวกับการเปลี่ยนบทบาทและ seed เพื่อคงสิทธิ์จนจบ transaction
    await database.query('SELECT pg_advisory_xact_lock_shared(32, 1)')
    const { rows } = await database.query(
      'SELECT user_id FROM p32.users WHERE user_id = $1 FOR SHARE',
      [actorUserId],
    )
    if (rows.length === 0) return false

    return (await authorization.findRoleCodesByUserId(actorUserId)).includes('system_admin')
  }

  async function findReceipt({ interfaceId, sourceSystem, batchId }) {
    const { rows } = await database.query(
      `
        SELECT receipt_id AS "receiptId", package_digest AS "packageDigest"
        FROM p32_import_mock.batches
        WHERE interface_id = $1 AND source_system = $2 AND batch_id = $3
      `,
      [interfaceId, sourceSystem, batchId],
    )
    return rows[0] ?? null
  }

  async function readCommittedOfferings(records) {
    const offeringIds = [...new Set(records.map((record) => record.data.course_offering_id).filter(isMockImportId))]
    if (offeringIds.length === 0) return []

    const { rows } = await database.query(
      `
        SELECT DISTINCT version.target_id AS course_offering_id, batch.academic_year_id, batch.term_id
        FROM p32_import_mock.record_versions AS version
        JOIN p32_import_mock.batches AS batch ON batch.receipt_id = version.receipt_id
        WHERE version.interface_id = 'IF01' AND version.source_system = 'P1P2'
          AND version.target_id = ANY($1::text[])
      `,
      [offeringIds],
    )
    return rows.map(({ course_offering_id, academic_year_id, term_id }) => ({
      course_offering_id,
      period: { academic_year_id, term_id },
    }))
  }

  async function readSnapshot(batch) {
    const records = batch.records.filter(isMockImportRecord)
    if (records.length === 0) return referenceSnapshot

    const { rows } = await database.query(
      `
        WITH requested AS (
          SELECT DISTINCT record_id, version
          FROM unnest($3::text[], $4::bigint[]) AS entry(record_id, version)
        )
        SELECT DISTINCT $1::text AS interface_id, $2::text AS source_system,
          requested.record_id AS source_record_id, history.source_record_version, history.record_digest
        FROM requested
        CROSS JOIN LATERAL (
          SELECT source_record_version, record_digest
          FROM p32_import_mock.record_versions
          WHERE interface_id = $1 AND source_system = $2
            AND source_record_id = requested.record_id
            AND source_record_version = requested.version
          UNION
          (
            SELECT source_record_version, record_digest
            FROM p32_import_mock.record_versions
            WHERE interface_id = $1 AND source_system = $2
              AND source_record_id = requested.record_id
            ORDER BY source_record_version DESC
            LIMIT 1
          )
        ) AS history
      `,
      [
        batch.interface_id,
        batch.source_system,
        records.map((record) => record.source_record_id),
        records.map((record) => record.source_record_version),
      ],
    )
    const committedOfferings = batch.interface_id === 'IF02' ? await readCommittedOfferings(records) : []
    return {
      ...referenceSnapshot,
      offerings: [...referenceSnapshot.offerings, ...committedOfferings],
      importedRecords: [
        ...referenceSnapshot.importedRecords,
        ...rows.map((row) => ({
          ...row,
          source_record_version: Number(row.source_record_version),
        })),
      ],
    }
  }

  async function insertConfirmation(confirmation) {
    const {
      interfaceId, sourceSystem, batchId, academicYearId, termId, referenceVersion,
      packageDigest, actorUserId, records,
    } = confirmation
    const { rows: [receipt] } = await database.query(
      `
        INSERT INTO p32_import_mock.batches (
          interface_id, source_system, batch_id, academic_year_id,
          term_id, reference_version, package_digest, confirmed_by
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING receipt_id
      `,
      [interfaceId, sourceSystem, batchId, academicYearId, termId, referenceVersion, packageDigest, actorUserId],
    )
    if (!receipt?.receipt_id) throw new TypeError('Missing mock import receipt')

    const { rowCount } = await database.query(
      `
        INSERT INTO p32_import_mock.record_versions (
          receipt_id, interface_id, source_system, source_record_id,
          source_record_version, target_id, record_digest
        )
        SELECT $1, $2, $3, entry.record_id, entry.version, entry.target_id, entry.digest
        FROM unnest($4::text[], $5::bigint[], $6::text[], $7::text[])
          AS entry(record_id, version, target_id, digest)
      `,
      [
        receipt.receipt_id,
        interfaceId,
        sourceSystem,
        records.map((record) => record.sourceRecordId),
        records.map((record) => record.sourceRecordVersion),
        records.map((record) => record.targetId),
        records.map((record) => record.recordDigest),
      ],
    )
    if (rowCount !== records.length) throw new TypeError('Incomplete mock import confirmation')

    return receipt.receipt_id
  }

  return { hasActiveSystemAdmin, findReceipt, readSnapshot, insertConfirmation }
}
