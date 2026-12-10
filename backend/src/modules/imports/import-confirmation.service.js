import {
  digestImportPackage,
  digestImportRecord,
  fingerprintImportPreview,
} from './import-digest.js'
import { isMockImportBatch, previewImport } from './import-preview.service.js'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DIGEST_PATTERN = /^[0-9a-f]{64}$/

function isUuid(value) {
  return typeof value === 'string' && value.length === 36 && UUID_PATTERN.test(value)
}

function isDigest(value) {
  return typeof value === 'string' && value.length === 64 && DIGEST_PATTERN.test(value)
}

export class ImportConfirmationError extends Error {
  constructor(code) {
    super('Mock import confirmation rejected')
    this.name = 'ImportConfirmationError'
    this.code = code
  }
}

export function createImportConfirmationService({ withTransaction } = {}) {
  if (typeof withTransaction !== 'function') {
    throw new TypeError('An import transaction is required')
  }

  async function confirmImport({ actorUserId, batch, previewFingerprint } = {}) {
    if (!isUuid(actorUserId)) throw new TypeError('A valid server actor is required')
    if (!isMockImportBatch(batch) || !isDigest(previewFingerprint)) {
      throw new ImportConfirmationError('INVALID_CONFIRMATION_INPUT')
    }

    // เก็บแพ็กที่ตรวจแล้วให้คงเดิมระหว่างรอ transaction
    const input = structuredClone(batch)
    const actor = actorUserId.toLowerCase()
    const packageDigest = digestImportPackage(input)
    const identity = {
      interfaceId: input.interface_id,
      sourceSystem: input.source_system,
      batchId: input.batch_id,
    }

    return withTransaction(async (repository) => {
      // Repository ต้องยืนยันและคงสถานะผู้ยืนยันตลอด transaction
      if (await repository.hasActiveSystemAdmin(actor) !== true) {
        throw new ImportConfirmationError('FORBIDDEN')
      }

      const previous = await repository.findReceipt(identity)
      if (previous !== null) {
        if (!isUuid(previous?.receiptId) || !isDigest(previous.packageDigest)) {
          throw new TypeError('Invalid stored import receipt')
        }
        if (previous.packageDigest !== packageDigest) {
          throw new ImportConfirmationError('BATCH_ID_CONFLICT')
        }
        return { receiptId: previous.receiptId, replayed: true }
      }

      const snapshot = await repository.readSnapshot(input)
      const preview = previewImport(input, snapshot)
      if (!preview.canConfirm) throw new ImportConfirmationError('IMPORT_NOT_READY')
      if (fingerprintImportPreview(input, preview) !== previewFingerprint) {
        throw new ImportConfirmationError('PREVIEW_CHANGED')
      }

      const records = preview.rows.filter((row) => row.status === 'ready').map((row) => ({
        sourceRecordId: row.sourceRecordId,
        sourceRecordVersion: row.sourceRecordVersion,
        targetId: row.targetId,
        recordDigest: digestImportRecord(input.period, input.records[row.index].data),
      }))
      const receiptId = await repository.insertConfirmation({
        ...identity,
        actorUserId: actor,
        academicYearId: input.period.academic_year_id,
        termId: input.period.term_id,
        referenceVersion: preview.batch.referenceVersion,
        packageDigest,
        records,
      })
      if (!isUuid(receiptId)) throw new TypeError('Invalid new import receipt')
      return { receiptId, replayed: false }
    })
  }

  return { confirmImport }
}
