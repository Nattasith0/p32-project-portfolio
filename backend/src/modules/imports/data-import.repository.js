const pageSize = 50

export function createDataImportRepository(database) {
  const call = async (text, values) => (await database.query(text, values)).rows[0].result
  const input = (actor, { batch, rows, courseOfferingId, managers }) =>
    [actor, JSON.stringify(batch), JSON.stringify(rows), courseOfferingId, JSON.stringify(managers)]

  return {
    preview: (actor, pack) => call('SELECT p32.preview_import($1, $2::jsonb, $3::jsonb, $4, $5::jsonb) AS result', input(actor, pack)),
    // คำสั่งเดียวคือ transaction เดียว ล้มเหลวกลางทางจึงไม่เหลือข้อมูลบางส่วน
    confirm: (actor, pack, fingerprint) =>
      call('SELECT p32.confirm_import($1, $2::jsonb, $3::jsonb, $4, $5::jsonb, $6) AS result', [...input(actor, pack), fingerprint]),
    async overview(actor, role) {
      const overview = await call('SELECT p32.get_import_overview($1, $2) AS result', [actor, role])
      return { ...overview, received: await call('SELECT p32.list_received_batches($1, $2) AS result', [actor, role]) }
    },
    // แพ็กที่ระบบเพื่อนส่งเข้ามาทาง API (modules/partners) ผ่านการตรวจรูปแบบแล้วตอนรับ
    readReceived: (actor, receivedId) => call('SELECT p32.read_received_batch($1, $2) AS result', [actor, receivedId]),
    rejectReceived: (actor, receivedId, reason) => call('SELECT p32.reject_received_batch($1, $2, $3) AS result', [actor, receivedId, reason]),
    async listPeople(actor, role, waiting, after) {
      const result = await call('SELECT p32.list_import_people($1, $2, $3, $4) AS result', [actor, role, waiting, after])
      return { people: result.slice(0, pageSize), nextCursor: result.length > pageSize ? result[pageSize - 1].personRefId : null }
    },
    linkPerson: (actor, role, personRefId, username, reason) =>
      call('SELECT p32.link_import_person($1, $2, $3, $4, $5) AS result', [actor, role, personRefId, username, reason]),
  }
}
