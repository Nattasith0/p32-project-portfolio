// สิทธิ์ของกุญแจและสถานะแพ็กตัดสินใน migration 1794495600000
export function createPartnerRepository(database) {
  const call = async (text, values) => (await database.query(text, values)).rows[0]?.result ?? null
  return {
    authenticate: (keyHash) => call('SELECT p32.authenticate_partner($1) AS result', [keyHash]),
    receive: (keyId, { batch, rows, ignoredAttachments }, checksum) =>
      call('SELECT p32.receive_import_batch($1, $2::jsonb, $3::jsonb, $4) AS result',
        [keyId, JSON.stringify(batch), JSON.stringify({ batch, rows, ignoredAttachments }), checksum]),
    receipt: (keyId, receivedId) => call('SELECT p32.get_partner_receipt($1, $2) AS result', [keyId, receivedId]),
  }
}
