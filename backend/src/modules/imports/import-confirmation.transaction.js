import { createMockImportRepository } from './import-confirmation.repository.js'

export function createMockImportTransaction(pool, referenceSnapshot) {
  if (typeof pool?.connect !== 'function' || !referenceSnapshot) {
    throw new TypeError('A database pool and mock reference snapshot are required')
  }

  return async function withTransaction(operation) {
    const client = await pool.connect()
    let committed = false
    let connectionError = null
    const onConnectionError = (error) => {
      connectionError ??= error
    }
    client.on('error', onConnectionError)

    async function query(text, values) {
      if (connectionError) throw connectionError
      const result = await client.query({ text, values, query_timeout: 10000 })
      if (connectionError) throw connectionError
      return result
    }

    try {
      await query('BEGIN ISOLATION LEVEL READ COMMITTED')
      await query("SET LOCAL statement_timeout = '5s'")
      await query("SET LOCAL lock_timeout = '2s'")
      await query("SET LOCAL idle_in_transaction_session_timeout = '15s'")

      // Serialize การยืนยันแพ็กจำลองก่อนอ่านใบรับผลและประวัติรุ่น
      await query('SELECT pg_advisory_xact_lock(32, 3)')
      const result = await operation(createMockImportRepository({ query }, referenceSnapshot))
      if ((await query('COMMIT'))?.command !== 'COMMIT') {
        throw new TypeError('Mock import transaction did not confirm COMMIT')
      }
      committed = true
      return result
    } catch (error) {
      try {
        await query('ROLLBACK')
      } catch {
        // ทิ้ง connection ที่ยืนยันสถานะไม่ได้ และคง error เดิมให้ผู้เรียก
      }
      throw error
    } finally {
      const discard = !committed || connectionError !== null
      client.release(discard)
      if (!discard) client.removeListener('error', onConnectionError)
    }
  }
}
