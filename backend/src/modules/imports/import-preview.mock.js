import { readFile } from 'node:fs/promises'
import { createReadOnlyTransaction } from '../../database/read-only-transaction.js'
import { createImportConfirmationService, ImportConfirmationError } from './import-confirmation.service.js'
import { createMockImportRepository } from './import-confirmation.repository.js'
import { createMockImportTransaction } from './import-confirmation.transaction.js'
import { digestImportPackage, fingerprintImportPreview } from './import-digest.js'
import { previewImport } from './import-preview.service.js'

export function isMockImportEnabled({ environment, enabled }) {
  return environment === 'development' && enabled === 'true'
}

export function createMockImportTools({ withReadRepository, withTransaction }) {
  const { confirmImport } = createImportConfirmationService({ withTransaction })

  async function preview(batch) {
    return withReadRepository(async (repository) => {
      const snapshot = await repository.readSnapshot(batch)
      const result = previewImport(batch, snapshot)
      const previous = await repository.findReceipt({
        interfaceId: batch.interface_id, sourceSystem: batch.source_system, batchId: batch.batch_id,
      })
      if (previous !== null && previous.packageDigest !== digestImportPackage(batch)) {
        throw new ImportConfirmationError('BATCH_ID_CONFLICT')
      }

      return {
        ...result,
        receiptId: previous?.receiptId ?? null,
        previewFingerprint: previous === null && result.canConfirm ? fingerprintImportPreview(batch, result) : null,
      }
    })
  }

  return { preview, confirmImport }
}

export async function loadMockImportTools({ environment, enabled, pool }) {
  if (!isMockImportEnabled({ environment, enabled })) return undefined

  const file = new URL('../../../examples/import-preview/reference-snapshot.json', import.meta.url)
  const snapshot = JSON.parse(await readFile(file, 'utf8'))
  const read = createReadOnlyTransaction(pool)
  return createMockImportTools({
    withReadRepository: (operation) => read((database) => operation(createMockImportRepository(database, snapshot))),
    withTransaction: createMockImportTransaction(pool, snapshot),
  })
}
