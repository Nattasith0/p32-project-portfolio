import { readdir } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { PGlite } from '@electric-sql/pglite'

// โหลดทุก migration ตามลำดับเวลาจากโฟลเดอร์จริง เพื่อให้ชุดทดสอบใหม่ตรวจกับ schema ที่ติดตั้งครบเสมอ
const migrationsDirectory = fileURLToPath(new URL('../../../../migrations/', import.meta.url))

export const id = (suffix) => `00000000-0000-4000-8000-${String(suffix).padStart(12, '0')}`

async function execute(database, migration) {
  const statements = []
  migration({ sql: (sql) => statements.push(sql) })
  for (const sql of statements) await database.exec(sql)
}

// ชุดทดสอบ HTTP เดิมไม่ลง migration ของ audit บทบาทและประวัตินำเข้าจำลอง (ต้องใช้สิทธิ์สร้าง schema/ตารางที่ PGlite ไม่มี) จึงข้ามเหมือนกัน
const NOT_NEEDED = ['create-user-role-audit', 'create-user-role-change-function', 'create-mock-import-history']

export async function migrationFiles() {
  return (await readdir(migrationsDirectory))
    .filter((name) => name.endsWith('.js') && !NOT_NEEDED.some((part) => name.includes(part))).sort()
}

export async function loadMigration(file) {
  return import(pathToFileURL(migrationsDirectory + file).href)
}

export async function createFixtureDatabase({ before = () => false } = {}) {
  const database = new PGlite()
  await database.exec('CREATE ROLE p32_migrator; CREATE ROLE p32_app;')
  const files = await migrationFiles()
  // create-p32-schema ต้องรันก่อนด้วยสิทธิ์เริ่มต้น ที่เหลือรันด้วยบทบาท migrator ตามการติดตั้งจริง
  const [schemaFile] = files.filter((file) => file.includes('create-p32-schema'))
  await execute(database, (await loadMigration(schemaFile)).up)
  await database.exec('SET ROLE p32_migrator')
  for (const file of files.filter((name) => name !== schemaFile)) {
    if (before(file)) break
    await execute(database, (await loadMigration(file)).up)
  }
  await database.exec('RESET ROLE')
  return database
}

export async function applyMigration(database, file, direction = 'up') {
  await database.exec('SET ROLE p32_migrator')
  try { await execute(database, (await loadMigration(file))[direction]) } finally { await database.exec('RESET ROLE') }
}

export async function grantConsents(database, userId) {
  await database.query(
    `INSERT INTO p32.consent_events (user_id, purpose, granted, version, request_id)
     SELECT $1, purpose, TRUE, '0.1', $1 FROM unnest(ARRAY['avatar', 'portfolio_share']) AS purpose`,
    [userId],
  )
}

export async function addUser(database, userId, { username = userId, displayName = username, roles = [] } = {}) {
  await database.query(
    `INSERT INTO p32.users (user_id, username, email, display_name, password_hash, is_active, email_verified_at)
     VALUES ($1, $2, $3, $4, '$argon2id$fixture', TRUE, now())`,
    [userId, username, username + '@example.test', displayName],
  )
  for (const role of roles) {
    await database.query('INSERT INTO p32.user_roles (user_id, role_code, assigned_by) VALUES ($1, $2, $1)', [userId, role])
  }
}
