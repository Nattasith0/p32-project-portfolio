// ออก ดู และเพิกถอน API key ของระบบเพื่อน (CFR-01.02) ใช้บัญชี p32_migrator จาก .env.migrations
import { createPartnerKey, hashPartnerKey, PARTNER_INTERFACES } from '../src/modules/partners/partner-key.js'

const USAGE = `ใช้:
  npm.cmd --prefix backend run partner:key -- issue P31 180     ออกกุญแจให้ P31 (หรือ P1P2) ใช้ได้ 180 วัน
  npm.cmd --prefix backend run partner:key -- list
  npm.cmd --prefix backend run partner:key -- revoke <รหัสกุญแจ>`

export async function runPartnerKeyCommand(database, [command, target, days = '180'], print = console.log) {
  if (command === 'issue' && Object.hasOwn(PARTNER_INTERFACES, target ?? '') && /^\d{1,3}$/.test(days) && days >= 1 && days <= 365) {
    const key = createPartnerKey()
    const { rows: [saved] } = await database.query(
      `INSERT INTO p32.partner_api_keys (caller_system, interfaces, key_hash, expires_at)
       VALUES ($1, $2, $3, clock_timestamp() + make_interval(days => $4)) RETURNING key_id, expires_at`,
      [target, PARTNER_INTERFACES[target], hashPartnerKey(key), Number(days)],
    )
    print(`รหัสกุญแจ: ${saved.key_id} (ใช้ตอนเพิกถอน)\nหมดอายุ: ${new Date(saved.expires_at).toISOString()}\nช่องทาง: ${PARTNER_INTERFACES[target].join(', ')}`)
    print(`\nAPI key ของ ${target} แสดงครั้งเดียว ส่งให้ผู้ดูแลของทีมนั้นโดยตรง ห้ามวางในแชตกลุ่มหรือ Git:\n${key}`)
    return true
  }
  if (command === 'list') {
    const { rows } = await database.query(`SELECT key_id, caller_system, interfaces, expires_at, last_used_at,
      CASE WHEN revoked_at IS NOT NULL THEN 'เพิกถอนแล้ว' WHEN expires_at <= clock_timestamp() THEN 'หมดอายุ' ELSE 'ใช้ได้' END AS state
      FROM p32.partner_api_keys ORDER BY created_at DESC`)
    for (const row of rows) {
      print([row.key_id, row.caller_system, row.interfaces.join(','), row.state, 'หมดอายุ ' + new Date(row.expires_at).toISOString(),
        'ใช้ล่าสุด ' + (row.last_used_at ? new Date(row.last_used_at).toISOString() : '-')].join('  '))
    }
    if (rows.length === 0) print('ยังไม่มีกุญแจ')
    return true
  }
  if (command === 'revoke' && /^[0-9a-f-]{36}$/i.test(target ?? '')) {
    const { rows } = await database.query(
      'UPDATE p32.partner_api_keys SET revoked_at = clock_timestamp() WHERE key_id = $1 AND revoked_at IS NULL RETURNING caller_system', [target])
    print(rows.length > 0 ? `เพิกถอนกุญแจของ ${rows[0].caller_system} แล้ว ใช้ไม่ได้ทันที` : 'ไม่พบกุญแจที่ยังใช้ได้')
    return rows.length > 0
  }
  print(USAGE)
  return false
}

if (import.meta.main) {
  const { pool } = await import('../src/database/pool.js')
  try {
    if (!await runPartnerKeyCommand(pool, process.argv.slice(2))) process.exitCode = 1
  } catch (error) {
    // ไม่พิมพ์ข้อความจากฐานข้อมูล เพราะอาจมีค่าที่ส่งเข้าไป
    console.error('ไม่สำเร็จ รหัสจากฐานข้อมูล:', error.code ?? 'UNKNOWN', error.code === '42501' ? '(ต้องใช้บัญชี p32_migrator)' : '')
    process.exitCode = 1
  } finally { await pool.end() }
}
