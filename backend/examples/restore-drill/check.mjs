import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { mkdtemp, realpath, rm, unlink, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Client } from 'pg'
import { createCourseManagerReportRepository } from '../../src/modules/reports/course-manager-report.repository.js'

const [postgresBin] = process.argv.slice(2)
const executableSuffix = process.platform === 'win32' ? '.exe' : ''
const fixtureUser = 'p32_fixture'
const sourceDb = 'p32_fixture_source'
const restoredDb = 'p32_fixture_restored'
const prefix = 'p32-restore-drill-'
const password = randomBytes(24).toString('hex')

function run(file, args, env = process.env) {
  const name = file + executableSuffix
  const executable = postgresBin ? join(postgresBin, name) : name
  const result = spawnSync(executable, args, { env, stdio: 'inherit', windowsHide: true })
  if (result.error) throw result.error
  assert.equal(result.status, 0, file + ' failed')
}

async function unusedPort() {
  const server = createServer()
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close((error) => error ? reject(error) : resolve(port))
    })
  })
}

const port = await unusedPort()
const baseEnv = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.toUpperCase().startsWith('PG')),
)
const pgEnv = {
  ...baseEnv,
  PGHOST: '127.0.0.1',
  PGHOSTADDR: '127.0.0.1',
  PGPORT: String(port),
  PGUSER: fixtureUser,
  PGPASSWORD: password,
  PGSSLMODE: 'disable',
}

async function withDatabase(database, operation) {
  const client = new Client({
    host: pgEnv.PGHOST, port, user: fixtureUser, database, password, ssl: false,
    connectionTimeoutMillis: 5000,
  })
  await client.connect()
  try {
    return await operation(client)
  } finally {
    await client.end()
  }
}

function quoteIdentifier(name) {
  return '"' + name.replaceAll('"', '""') + '"'
}

async function readManifest(client) {
  const { rows: tables } = await client.query(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = 'p32' AND table_type = 'BASE TABLE' ORDER BY table_name",
  )
  const { rows: binaryColumns } = await client.query(
    "SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'p32' AND udt_name = 'bytea' ORDER BY table_name, column_name",
  )
  const { rows: keyColumns } = await client.query(
    "SELECT table_name, column_name FROM information_schema.key_column_usage JOIN information_schema.table_constraints USING (constraint_catalog, constraint_schema, constraint_name, table_catalog, table_schema, table_name) WHERE table_schema = 'p32' AND constraint_type = 'PRIMARY KEY' ORDER BY table_name, ordinal_position",
  )
  const counts = {}
  const binary = {}
  for (const { table_name: table } of tables) {
    const relation = 'p32.' + quoteIdentifier(table)
    const { rows: [{ count }] } = await client.query('SELECT count(*)::integer AS count FROM ' + relation)
    counts[table] = count
    const columns = binaryColumns.filter((column) => column.table_name === table)
    if (!columns.length) continue
    const keys = keyColumns.filter((key) => key.table_name === table).map((key) => quoteIdentifier(key.column_name))
    assert.ok(keys.length, 'Missing primary key for ' + table)
    for (const { column_name: column } of columns) {
      const field = quoteIdentifier(column)
      const { rows } = await client.query(
        'SELECT jsonb_build_array(' + keys.join(', ') + ') AS key, octet_length(' + field + ') AS bytes, ' +
        'encode(sha256(' + field + "), 'hex') AS sha256 FROM " + relation + ' ORDER BY ' + keys.join(', '),
      )
      binary[table + '.' + column] = rows
    }
  }
  return { counts, binary }
}

async function verifyRestoredPermissions(client) {
  await client.query('SET ROLE p32_app')
  const { rows: [privileges] } = await client.query(
    "SELECT has_table_privilege(current_user, 'p32.report_versions', 'SELECT') AS report_table, " +
    "has_table_privilege(current_user, 'p32.portfolio_revision_audit', 'SELECT') AS audit_table, " +
    "has_function_privilege(current_user, 'p32.get_course_manager_signed_pdf(uuid,uuid,smallint,integer)', 'EXECUTE') AS report_function",
  )
  assert.deepEqual(privileges, { report_table: false, audit_table: false, report_function: true })
  const assigned = '00000000-0000-4000-8000-000000000003'
  const unassigned = '00000000-0000-4000-8000-000000000006'
  const repository = createCourseManagerReportRepository(client)
  const { reports } = await repository.listSigned({ userId: assigned, roundNumber: 2, afterProjectId: null })
  const [report] = reports
  assert.ok(report, 'Expected a signed report for the assigned manager')
  const { projectId, roundNumber, versionNumber } = report
  const key = { projectId, roundNumber, versionNumber }
  const pdf = await repository.getSignedPdf({ ...key, userId: assigned })
  assert.ok(Buffer.isBuffer(pdf) && pdf.subarray(0, 5).toString() === '%PDF-')
  assert.equal(await repository.getSignedPdf({ ...key, userId: unassigned }), null)
  await client.query('RESET ROLE')
  const { rows: [approval] } = await client.query(
    'SELECT encode(signed_pdf_sha256, $1) AS digest FROM p32.report_approval_documents ' +
    'WHERE project_id = $2 AND round_number = 2 AND version_number = $3',
    ['hex', projectId, versionNumber],
  )
  assert.equal(createHash('sha256').update(pdf).digest('hex'), approval.digest)
  await verifyRestoredReceipts(client, assigned, unassigned)
}

// หลักฐานส่งเล่ม (PLAN-10) ที่กู้คืนต้องตรงไบต์ เปิดได้เฉพาะผู้ดูแลรายวิชานั้น และแอปยังอ่านตารางตรงไม่ได้
async function verifyRestoredReceipts(client, assigned, unassigned) {
  const { rows: [stored] } = await client.query(
    "SELECT request_id, sequence, encode(sha256(pdf), 'hex') AS digest FROM p32.thesis_receipt_submissions ORDER BY request_id, sequence LIMIT 1")
  await client.query('SET ROLE p32_app')
  const open = async (actor) => (await client.query(
    "SELECT p32.get_thesis_receipt_pdf($1, 'course_manager', $2, $3) AS pdf", [actor, stored.request_id, stored.sequence])).rows[0].pdf
  assert.equal(createHash('sha256').update(await open(assigned)).digest('hex'), stored.digest)
  assert.equal(await open(unassigned), null)
  await assert.rejects(client.query('SELECT pdf FROM p32.thesis_receipt_submissions'), { code: '42501' })
  await client.query('RESET ROLE')
}

const parent = await realpath(tmpdir())
const directory = await mkdtemp(join(parent, prefix))
const dataDir = join(directory, 'data')
const archive = join(directory, 'fixtures.dump')
let started = false

try {
  const passwordFile = join(directory, 'init-password.txt')
  await writeFile(passwordFile, password + '\n', { flag: 'wx' })
  run('initdb', ['-D', dataDir, '-U', fixtureUser, '--auth=scram-sha-256', '--encoding=UTF8', '--locale=C', '--pwfile', passwordFile])
  await unlink(passwordFile)
  run('pg_ctl', ['-D', dataDir, '-l', join(directory, 'postgres.log'), '-w', '-o', '-h 127.0.0.1 -p ' + port, 'start'])
  started = true

  await withDatabase('postgres', async (client) => {
    await client.query('CREATE DATABASE p32_fixture_source')
    await client.query('CREATE DATABASE p32_fixture_restored')
  })
  const workflow = fileURLToPath(new URL('../scoped-authorization/checks/report-submission.mjs', import.meta.url))
  const result = spawnSync(process.execPath, ['--test', '--test-reporter=spec', workflow], {
    env: { ...baseEnv, P32_RESTORE_DRILL_PORT: String(port), P32_RESTORE_DRILL_PASSWORD: password },
    stdio: 'inherit',
    windowsHide: true,
  })
  if (result.error) throw result.error
  assert.equal(result.status, 0, 'Native PostgreSQL workflow failed')

  // ข้อมูลสมมติของโปรไฟล์และสถานะผู้ชม Portfolio เพื่อให้รูปและแถวสถานะถูกสำรอง กู้คืน และเทียบ SHA-256 จริง
  await withDatabase(sourceDb, async (client) => {
    const { rows: [user] } = await client.query('SELECT user_id FROM p32.users ORDER BY user_id LIMIT 1')
    assert.ok(user, 'Missing fixture user for profile restore check')
    const avatar = Buffer.concat([Buffer.from('RIFF'), Buffer.from([4, 0, 0, 0]), Buffer.from('WEBP'), randomBytes(2048)])
    await client.query('INSERT INTO p32.user_profiles (user_id, revision, avatar_webp, avatar_version) VALUES ($1, 1, $2, 1)', [user.user_id, avatar])
    await client.query("INSERT INTO p32.internal_student_statuses (user_id, source, status) VALUES ($1, 'fixture', 'verified')", [user.user_id])
  })
  const before = await withDatabase(sourceDb, readManifest)
  for (const column of [
    'report_versions.document_pdf', 'report_approval_documents.signed_pdf',
    'continuation_requests.form_pdf', 'exam_requests.manuscript_pdf', 'exam_advisor_reviews.signed_pdf', 'exam_similarity_checks.report_pdf',
    'continuation_assessments.evidence_pdf', 'continuation_exceptions.evidence_pdf', 'exam_result_announcements.evidence_pdf',
    'exam_results.assessment_pdf', 'exam_correction_versions.pdf', 'thesis_versions.pdf', 'thesis_receipt_submissions.pdf',
    'portfolio_attachments.pdf', 'course_announcement_images.image_webp', 'user_profiles.avatar_webp',
  ]) {
    assert.ok(before.binary[column]?.some(({ bytes }) => bytes > 0), 'Missing fixture file in ' + column)
  }
  const dumpArgs = ['--no-password', '--format=custom', '--file', archive, '--dbname', sourceDb]
  run('pg_dump', dumpArgs, pgEnv)
  run('pg_restore', ['--no-password', '--single-transaction', '--exit-on-error', '--dbname', restoredDb, archive], pgEnv)

  const after = await withDatabase(restoredDb, readManifest)
  assert.deepEqual(after, before, 'Row counts or binary checksums changed after restore')
  await withDatabase(restoredDb, verifyRestoredPermissions)
  const rows = Object.values(before.counts).reduce((total, count) => total + count, 0)
  const binaryValues = Object.values(before.binary).flat().filter(({ bytes }) => bytes !== null).length
  console.log('PASS: ' + Object.keys(before.counts).length + ' tables, ' + rows + ' rows, ' +
    binaryValues + ' binary values compared by key, length and SHA-256')
  console.log('PASS: restored signed PDF matches its stored SHA-256 and remains scoped to the assigned course manager')
  console.log('PASS: restored thesis delivery evidence matches its SHA-256 and remains scoped to the assigned course manager')
} finally {
  if (started) run('pg_ctl', ['-D', dataDir, '-w', '-m', 'fast', 'stop'])
  const resolved = await realpath(directory)
  assert.equal(dirname(resolved), parent)
  assert.ok(basename(resolved).startsWith(prefix))
  await rm(resolved, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 })
}
