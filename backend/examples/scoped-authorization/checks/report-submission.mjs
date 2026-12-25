import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { after, before, test } from 'node:test'
import { createHash, randomBytes } from 'node:crypto'
import { createApp } from '../../../src/app.js'
import { readAuthConfig } from '../../../src/config/auth.config.js'
import { createAuthRepository } from '../../../src/modules/auth/auth.repository.js'
import { createAuthService } from '../../../src/modules/auth/auth.service.js'
import { createLoginCsrfCookie } from '../../../src/modules/auth/login-csrf.cookie.js'
import { createSessionAuthService } from '../../../src/modules/auth/session-auth.service.js'
import { createSessionCookie } from '../../../src/modules/auth/session.cookie.js'
import { createSessionRepository } from '../../../src/modules/auth/session.repository.js'
import { createSessionService } from '../../../src/modules/auth/session.service.js'
import { createCsrfProtection } from '../../../src/security/csrf.js'
import { createJwtService } from '../../../src/security/jwt.js'
import { createLoginCsrfProtection } from '../../../src/security/login-csrf.js'
import { hashPassword } from '../../../src/security/password.js'
import { up as createAuthSessions } from '../../../migrations/1793591551835_create-auth-sessions.js'
import { PGlite } from '@electric-sql/pglite'
import { Client } from 'pg'
import sharp from 'sharp'
import { up as createContinuation } from '../../../migrations/1794319200000_create-continuation-requests.js'
import { up as addPortfolioSharing } from '../../../migrations/1794362400000_add-portfolio-sharing.js'
import { up as addPortfolioAttachments } from '../../../migrations/1794358800000_add-portfolio-attachments.js'
import { up as addPortfolioPreviewSelection } from '../../../migrations/1794355200000_add-portfolio-preview-selection.js'
import { up as createPortfolioDrafts } from '../../../migrations/1794351600000_create-portfolio-drafts.js'
import { createPortfolioRepository } from '../../../src/modules/portfolio/portfolio.repository.js'
import { up as createSpecialCases } from '../../../migrations/1794348000000_create-special-cases.js'
import { createSpecialCaseRepository } from '../../../src/modules/special-cases/special-case.repository.js'
import { up as createThesisBindingDecisions } from '../../../migrations/1794344400000_create-thesis-binding-decisions.js'
import { up as createThesisReviews } from '../../../migrations/1794340800000_create-thesis-reviews.js'
import { createThesisReviewRepository } from '../../../src/modules/exam-requests/thesis-review.repository.js'
import { up as createExamCorrections } from '../../../migrations/1794337200000_create-exam-corrections.js'
import { createExamCorrectionRepository } from '../../../src/modules/exam-requests/exam-correction.repository.js'
import { up as createExamResults } from '../../../migrations/1794333600000_create-exam-results.js'
import { up as createExamSchedules } from '../../../migrations/1794330000000_create-exam-schedules.js'
import { up as createExamRequestReviews } from '../../../migrations/1794326400000_create-exam-request-reviews.js'
import { up as createExamRequests } from '../../../migrations/1794322800000_create-exam-requests.js'
import { createExamRequestRepository } from '../../../src/modules/exam-requests/exam-request.repository.js'
import { createContinuationRepository } from '../../../src/modules/continuation/continuation.repository.js'
import { up as createSchema } from '../../../migrations/1793506907556_create-p32-schema.js'
import { up as createUsers } from '../../../migrations/1793509633028_create-users.js'
import { up as createRoles } from '../../../migrations/1793512532893_create-roles-and-user-roles.js'
import { up as createReportWorkflow, down as dropReportWorkflow } from '../../../migrations/1794268800000_create-report-workflow.js'
import { up as createAdvisorReportReview } from '../../../migrations/1794272400000_add-advisor-report-review.js'
import { up as createReportRevisions } from '../../../migrations/1794276000000_add-student-report-revisions.js'
import { up as createSignedApprovals } from '../../../migrations/1794279600000_add-signed-report-approvals.js'
import { up as createCourseManagerReviews } from '../../../migrations/1794283200000_add-course-manager-report-reviews.js'
import { up as createStudentProjectList } from '../../../migrations/1794286800000_add-student-report-project-list.js'
import { up as createReportProgress } from '../../../migrations/1794290400000_add-report-progress-details.js'
import { up as createCourseCalendarMonth } from '../../../migrations/1794301200000_add-course-calendar-month.js'
import { up as createCourseAnnouncementImages } from '../../../migrations/1794304800000_add-course-announcement-images.js'
import { up as createCourseSchedule } from '../../../migrations/1794297600000_add-course-schedule.js'
import { createCourseScheduleRepository } from '../../../src/modules/courses/course-schedule.repository.js'
import { up as linkReportDeadlines } from '../../../migrations/1794315600000_link-report-round-deadlines.js'
import { up as enableReportRounds } from '../../../migrations/1794312000000_enable-three-report-rounds.js'
import { up as createCourseDocuments } from '../../../migrations/1794308400000_add-course-documents.js'
import { up as addEngse212FormDownloads } from '../../../migrations/1794366000000_add-engse212-form-downloads.js'
import { up as addReportNotifications } from '../../../migrations/1794369600000_add-report-notifications.js'
import { up as addCourseReportStatusExport } from '../../../migrations/1794373200000_add-course-report-submission-status-export.js'
import { up as addCourseReportProgressSummary } from '../../../migrations/1794376800000_add-course-report-progress-summary.js'
import { up as addPortfolioRevisionAudit } from '../../../migrations/1794380400000_add-portfolio-revision-audit.js'
import {
  up as addStudentReportVersionFiles, down as dropStudentReportVersionFiles,
} from '../../../migrations/1794384000000_add-student-report-version-files.js'
import {
  up as addContinuationFileHistory, down as dropContinuationFileHistory,
} from '../../../migrations/1794387600000_add-continuation-file-history.js'
import {
  up as addExamRequestFileHistory, down as dropExamRequestFileHistory,
} from '../../../migrations/1794391200000_add-exam-request-file-history.js'
import {
  up as addExamCorrectionFileHistory, down as dropExamCorrectionFileHistory,
} from '../../../migrations/1794394800000_add-exam-correction-file-history.js'
import {
  up as addThesisFileHistory, down as dropThesisFileHistory,
} from '../../../migrations/1794398400000_add-thesis-file-history.js'
import {
  up as addAppointmentHistory, down as dropAppointmentHistory,
} from '../../../migrations/1794402000000_add-student-appointment-history.js'
import { up as enforceInternalCommittee, down as restorePreviousCommittee } from '../../../migrations/1794405600000_enforce-internal-exam-committee.js'
import { up as addReportHistoryActors, down as dropReportHistoryActors } from '../../../migrations/1794409200000_add-student-report-history-actors.js'
import { up as addDocumentHistory, down as dropDocumentHistory } from '../../../migrations/1794412800000_create-project-document-history.js'
import { up as addExamCertification } from '../../../migrations/1794423600000_add-exam-advisor-certification.js'
import { up as requireExamSimilarity } from '../../../migrations/1794427200000_require-exam-similarity-evidence.js'
import { up as addPlan14, down as dropPlan14 } from '../../../migrations/1794430800000_add-plan14-evaluation-and-periods.js'
import { up as addPlan10, down as dropPlan10 } from '../../../migrations/1794434400000_add-thesis-delivery-evidence.js'
import { up as addAccountProfiles } from '../../../migrations/1794438000000_add-account-profiles.js'
import { up as addPortfolioViewerAccess } from '../../../migrations/1794441600000_add-portfolio-viewer-access.js'
import { up as addPrivacyConsent } from '../../../migrations/1794456000000_add-privacy-notice-consent.js'
import { up as addSignatureImages } from '../../../migrations/1794459600000_add-signature-images.js'
import { up as addReportSignatures } from '../../../migrations/1794463200000_add-report-signatures.js'
import { up as addExamSignatures } from '../../../migrations/1794466800000_add-exam-signatures.js'
import { up as addEmailNotifications } from '../../../migrations/1794470400000_add-email-notifications.js'
import { up as endSpecialCaseDelegations } from '../../../migrations/1794474000000_end-special-case-delegations.js'
import { up as addDataImports } from '../../../migrations/1794477600000_add-data-imports.js'
import { up as extendWorkEmail, down as dropWorkEmail } from '../../../migrations/1794481200000_extend-email-notifications.js'
import { up as describeEmailContent } from '../../../migrations/1794484800000_describe-email-content-in-notice.js'
import { up as addLineNotifications, down as dropLineNotifications } from '../../../migrations/1794488400000_add-line-notifications.js'
import { createDataImportRepository } from '../../../src/modules/imports/data-import.repository.js'
import { readImportPack } from '../../../src/modules/imports/import-pack.js'
import { up as addDataExports } from '../../../migrations/1794492000000_add-data-exports.js'
import { up as addPartnerApi } from '../../../migrations/1794495600000_add-partner-api.js'
import { createPartnerRepository } from '../../../src/modules/partners/partner.repository.js'
import { createDataExportRepository } from '../../../src/modules/exports/data-export.repository.js'
import { buildIf03Pack } from '../../../src/modules/exports/if03-pack.js'
import { grantConsents } from './support/fixture-database.mjs'
import { up as addReportWindows, down as dropReportWindows } from '../../../migrations/1794416400000_add-report-submission-windows.js'
import { up as confirmWindowRules, down as dropWindowRules } from '../../../migrations/1794420000000_confirm-report-window-rules.js'
import { createReportWindowRepository } from '../../../src/modules/courses/report-window.repository.js'
import { createDocumentHubRepository } from '../../../src/modules/documents/document-hub.repository.js'
import { createWorkOverviewRepository } from '../../../src/modules/overview/work-overview.repository.js'
import { up as addWorkOverview } from '../../../migrations/1794445200000_add-project-work-overview.js'
import { down as dropOverviewStatus, up as addOverviewStatus } from '../../../migrations/1794452400000_add-work-overview-status.js'
import { createReportNotificationsRepository } from '../../../src/modules/reports/report-notifications.repository.js'
import { createCourseDocumentsRepository } from '../../../src/modules/courses/course-documents.repository.js'
import { up as createCourseAnnouncements } from '../../../migrations/1794294000000_add-course-announcements.js'
import { createCourseAnnouncementsRepository } from '../../../src/modules/courses/course-announcements.repository.js'
import { createCourseManagerReportRepository } from '../../../src/modules/reports/course-manager-report.repository.js'
import { createAdvisorReportRepository } from '../../../src/modules/reports/advisor-report.repository.js'
import { createRequireSession } from '../../../src/modules/auth/auth.middleware.js'
import { createAuthorizationRepository } from '../../../src/modules/authorization/authorization.repository.js'
import { createAuthorizationService } from '../../../src/modules/authorization/authorization.service.js'
import { createReportSubmissionRepository } from '../../../src/modules/reports/report-submission.repository.js'

const id = (suffix) => `00000000-0000-4000-8000-${String(suffix).padStart(12, '0')}`
const [student, advisor, manager, otherStudent, otherAdvisor, otherManager] = [1, 2, 3, 4, 5, 6].map(id)
const [examiner, otherExaminer, examStudent] = [7, 8, 9].map(id)
const [groupA, groupB] = [21, 22].map(id)
const webOrigin = 'http://localhost:5173'
const sessions = new Map()

function sessionHeaders(actor) {
  return sessions.get(actor) ?? {}
}

async function signIn(actor, password, sessionCookieName) {
  const challenge = await fetch(baseUrl + '/api/v1/auth/login-csrf')
  assert.equal(challenge.status, 200, 'Login challenge')
  const { csrfToken } = await challenge.json()
  const login = await fetch(baseUrl + '/api/v1/auth/login', {
    method: 'POST',
    headers: {
      Origin: webOrigin,
      Cookie: challenge.headers.getSetCookie()[0].split(';')[0],
      'X-CSRF-Token': csrfToken,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ username: actor, password }),
  })
  assert.equal(login.status, 200, 'Sign in as a fixture account')
  assert.equal((await login.json()).user.userId, actor)
  const cookie = login.headers.getSetCookie().find((value) => value.startsWith(sessionCookieName + '='))
  assert.ok(cookie, 'Session cookie')
  const Cookie = cookie.split(';')[0]
  const csrf = await fetch(baseUrl + '/api/v1/auth/csrf', { headers: { Cookie } })
  assert.equal(csrf.status, 200, 'Session CSRF')
  sessions.set(actor, { Cookie, 'X-CSRF-Token': (await csrf.json()).csrfToken })
}
const pdf = Buffer.from('%PDF-1.7\nfixture\n%%EOF\n')

async function readCheckedPrivateFile(response) {
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store, no-transform')
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
  const bytes = Buffer.from(await response.arrayBuffer())
  assert.equal(Number(response.headers.get('content-length')), bytes.length)
  assert.equal(response.headers.get('repr-digest'), 'sha-256=:' + createHash('sha256').update(bytes).digest('base64') + ':')
  return bytes
}
async function connectFixtureDatabase() {
  const port = process.env.P32_RESTORE_DRILL_PORT
  if (!port) return new PGlite()

  const password = process.env.P32_RESTORE_DRILL_PASSWORD
  assert.match(port, /^\d{4,5}$/)
  assert.match(password ?? '', /^[a-f0-9]{48}$/)
  const client = new Client({
    host: '127.0.0.1', port: Number(port), user: 'p32_fixture',
    database: 'p32_fixture_source', password, ssl: false,
    connectionTimeoutMillis: 5000,
  })
  await client.connect()
  try {
    const { rows: [target] } = await client.query(`
      SELECT current_database() AS db, current_user AS owner,
             to_regnamespace('p32') IS NULL AS empty
    `)
    assert.deepEqual(target, { db: 'p32_fixture_source', owner: 'p32_fixture', empty: true })
  } catch (error) {
    await client.end()
    throw error
  }

  const executor = { query: client.query.bind(client), exec: (sql) => client.query(sql) }
  return {
    ...executor,
    async transaction(operation) {
      await executor.exec('BEGIN')
      try {
        const result = await operation(executor)
        await executor.exec('COMMIT')
        return result
      } catch (error) {
        await executor.exec('ROLLBACK')
        throw error
      }
    },
    close: () => client.end(),
  }
}

let database
let submitDefinitionBeforeWindows
let definitionsBeforeConfirmedRules
let server
let baseUrl

// ช่องทาง LINE ต่อยอดจากคิวอีเมล จึงย้อนและลงคู่กันเสมอ
const dropEmailExtension = (pgm) => { dropLineNotifications(pgm); dropWorkEmail(pgm) }
const extendEmailNotifications = (pgm) => { extendWorkEmail(pgm); addLineNotifications(pgm) }

async function executeMigration(migration, executor = database) {
  const statements = []
  migration({ sql: (sql) => statements.push(sql) })
  for (const sql of statements) await executor.exec(sql)
}

before(async () => {
  database = await connectFixtureDatabase()
  await database.exec('CREATE ROLE p32_migrator; CREATE ROLE p32_app;')
  await executeMigration(createSchema)
  await database.exec('SET ROLE p32_migrator')
  for (const migration of [createUsers, createRoles, createAuthSessions, createReportWorkflow, createAdvisorReportReview, createReportRevisions, createSignedApprovals, createCourseManagerReviews, createStudentProjectList, createReportProgress, createCourseAnnouncements, createCourseSchedule, createCourseCalendarMonth, createCourseAnnouncementImages, createCourseDocuments, enableReportRounds, linkReportDeadlines, createContinuation, createExamRequests, createExamRequestReviews, createExamSchedules, createExamResults, createExamCorrections, createThesisReviews, createThesisBindingDecisions, createSpecialCases, createPortfolioDrafts, addPortfolioPreviewSelection, addPortfolioAttachments, addPortfolioSharing, addEngse212FormDownloads, addReportNotifications, addCourseReportStatusExport, addCourseReportProgressSummary, addPortfolioRevisionAudit, addStudentReportVersionFiles, addContinuationFileHistory, addExamRequestFileHistory, addExamCorrectionFileHistory, addThesisFileHistory, addAppointmentHistory, enforceInternalCommittee, addReportHistoryActors, addDocumentHistory]) {
    await executeMigration(migration)
  }
  await database.exec('RESET ROLE')
  submitDefinitionBeforeWindows = (await database.query(
    "SELECT pg_get_functiondef('p32.submit_report_for_round(uuid,uuid,smallint,integer,bytea,text,text)'::regprocedure) AS body",
  )).rows[0].body
  await database.exec('SET ROLE p32_migrator')
  await executeMigration(addReportWindows)
  await database.exec('RESET ROLE')
  definitionsBeforeConfirmedRules = await reportRuleDefinitions(database)
  await database.exec('SET ROLE p32_migrator')
  await executeMigration(confirmWindowRules)
  await executeMigration(addExamCertification)
  await executeMigration(requireExamSimilarity)
  await executeMigration(addPlan14)
  await executeMigration(addPlan10)
  await executeMigration(addAccountProfiles)
  await executeMigration(addPortfolioViewerAccess)
  await executeMigration(addWorkOverview)
  await executeMigration(addOverviewStatus)
  await executeMigration(addPrivacyConsent)
  await executeMigration(addSignatureImages)
  await executeMigration(addReportSignatures)
  await executeMigration(addExamSignatures)
  await executeMigration(addEmailNotifications)
  await executeMigration(endSpecialCaseDelegations)
  await executeMigration(addDataImports)
  await executeMigration(extendWorkEmail)
  await executeMigration(describeEmailContent)
  await executeMigration(addLineNotifications)
  await executeMigration(addDataExports)
  await executeMigration(addPartnerApi)
  const password = randomBytes(24).toString('hex')
  const passwordHash = await hashPassword(password)
  const accounts = [[student, 'student'], [advisor, 'advisor'], [manager, 'course_manager'], [otherStudent, 'student'], [otherAdvisor, 'advisor'], [otherManager, 'course_manager'], [examiner, 'examiner'], [otherExaminer, 'examiner'], [examStudent, 'student']]
  for (const [userId, role] of accounts) {
    await database.query(
      `INSERT INTO p32.users (user_id, username, email, display_name, password_hash, is_active, email_verified_at)
       VALUES ($1, $2, $3, $2, $4, TRUE, now())`,
      [userId, userId, `${userId}@example.test`, passwordHash],
    )
    await database.query('INSERT INTO p32.user_roles (user_id, role_code, assigned_by) VALUES ($1, $2, $1)', [userId, role])
  }
  await database.query(
    "INSERT INTO p32.course_offerings VALUES ($1, 'PROJECT', 2569, '1'), ($2, 'PROJECT', 2569, '2')",
    [id(11), id(12)],
  )
  await database.query(
    'INSERT INTO p32.course_manager_assignments VALUES ($1, $2), ($3, $4)',
    [id(11), manager, id(12), otherManager],
  )
  await database.query("INSERT INTO p32.projects VALUES ($1, $3, 'A'), ($2, $3, 'B')", [groupA, groupB, id(11)])
  await database.query(
    "INSERT INTO p32.project_participants VALUES ($1, $3, 'student'), ($1, $4, 'advisor'), ($2, $5, 'student')",
    [groupA, groupB, student, advisor, otherStudent],
  )

  // เทสต์ก่อน PLAN-12 ตรวจกฎอื่น จึงเปิดช่วงรับกว้างให้สองภาคเรียนเดิม กฎเวลามีเทสต์แยกท้ายไฟล์
  await database.query(`INSERT INTO p32.report_windows (course_offering_id, round_number, opens_at, closes_at, changed_by)
    SELECT offering, round, '2000-01-01T00:00:00Z', '2199-01-01T00:00:00Z', $3
    FROM unnest(ARRAY[$1::uuid, $2::uuid]) AS offering CROSS JOIN generate_series(1, 3) AS round`, [id(11), id(12), manager])

  await database.exec('SET ROLE p32_app')
  const authorizationService = createAuthorizationService({
    authorizationRepository: createAuthorizationRepository(database),
  })
  const config = readAuthConfig({
    NODE_ENV: 'test',
    P32_WEB_ORIGIN: webOrigin,
    P32_JWT_SECRET_HEX: randomBytes(32).toString('hex'),
    P32_CSRF_SECRET_HEX: randomBytes(32).toString('hex'),
  })
  const jwtService = createJwtService({ secretHex: config.jwtSecretHex })
  const sessionRepository = createSessionRepository(database)
  const sessionCookie = createSessionCookie(config.cookie)
  const sessionService = createSessionService({ sessionRepository, csrfProtection: createCsrfProtection(config.csrfSecretHex) })
  const requireSession = createRequireSession({
    sessionCookie, sessionAuthService: createSessionAuthService({ jwtService, sessionRepository }),
  })
  const app = createApp({
    webOrigin, requireSession, authorizationService, jwtService, sessionRepository, sessionCookie, sessionService,
    authService: createAuthService({
      findUserByUsername: createAuthRepository(database).findUserByUsername,
      dummyPasswordHash: await hashPassword(randomBytes(24).toString('hex')),
    }),
    loginCsrfProtection: createLoginCsrfProtection({ secretHex: config.csrfSecretHex }),
    loginCsrfCookie: createLoginCsrfCookie(config.cookie.options),
    roleService: { listRoles() { assert.fail('Unexpected admin role lookup') } },
    userSearchService: { searchUsers() { assert.fail('Unexpected admin user search') } },
    roleChangeService: { changeUserRole() { assert.fail('Unexpected admin role mutation') } },
    reportSubmissionRepository: createReportSubmissionRepository(database),
    advisorReportRepository: createAdvisorReportRepository(database),
    reportNotificationsRepository: createReportNotificationsRepository(database),
    courseManagerReportRepository: createCourseManagerReportRepository(database),
    courseScheduleRepository: createCourseScheduleRepository(database),
    courseAnnouncementsRepository: createCourseAnnouncementsRepository(database),
    courseDocumentsRepository: createCourseDocumentsRepository(database),
    continuationRepository: createContinuationRepository(database),
    documentHubRepository: createDocumentHubRepository(database),
    workOverviewRepository: createWorkOverviewRepository(database),
    reportWindowRepository: createReportWindowRepository(database),
    examRequestRepository: createExamRequestRepository(database),
    examCorrectionRepository: createExamCorrectionRepository(database),
    thesisReviewRepository: createThesisReviewRepository(database),
    specialCaseRepository: createSpecialCaseRepository(database),
    portfolioRepository: createPortfolioRepository(database),
  })
  server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  baseUrl = `http://127.0.0.1:${server.address().port}`
  for (const [actor] of accounts) await signIn(actor, password, config.cookie.name)
})

after(async () => {
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  await database?.close()
})

function submit({ project = groupA, actor = student, headers = {}, body = pdf } = {}) {
  return fetch(`${baseUrl}/api/v1/projects/${project}/report-rounds/1/versions`, {
    method: 'POST',
    headers: {
      Origin: webOrigin,
      ...sessionHeaders(actor),
      'Content-Type': 'application/pdf',
      ...headers,
    },
    body,
  })
}

async function assertFailure(options, status, code) {
  const response = await submit(options)
  assert.equal(response.status, status)
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  assert.equal((await response.json()).code, code)
}

function courseRequest(path = '', { actor = manager, method = 'GET', body, headers = {} } = {}) {
  return fetch(`${baseUrl}/api/v1/courses${path}`, {
    method,
    headers: {
      Origin: webOrigin,
      ...sessionHeaders(actor),
      'Content-Type': 'application/json',
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}


function continuationRequest(area, path, { actor = student, fields, headers = {} } = {}) {
  const body = fields === undefined ? undefined : new FormData()
  for (const [key, value] of Object.entries(fields ?? {})) {
    body.append(key, Buffer.isBuffer(value) ? new Blob([value], { type: 'application/pdf' }) : value)
  }
  return fetch(`${baseUrl}/api/v1/${area}/continuation${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Origin: webOrigin, ...sessionHeaders(actor), ...headers },
    body,
  })
}

test('TC06 scopes private continuation requests, preserves each version and records exactly one scoped result', async () => {
  const path = `/projects/${groupA}`
  const form = { title: 'ขอทำโครงงานต่อ', pdf }
  const evidence = Buffer.from('%PDF-1.7\nRecorded decision\n%%EOF\n')
  const decision = { outcome: 'changes_requested', note: 'แนบรายละเอียดเพิ่ม', pdf: evidence }
  const submit = (options = {}) => continuationRequest('student', path, { fields: form, ...options })

  assert.equal((await submit({ actor: '' })).status, 401)
  assert.equal((await submit({ actor: advisor })).status, 403)
  assert.equal((await submit({ headers: { Origin: 'https://untrusted.example' } })).status, 403)
  assert.equal((await submit({ headers: { 'X-CSRF-Token': '' } })).status, 403)
  assert.equal((await submit({ actor: otherStudent })).status, 404)
  assert.equal((await submit({ fields: { ...form, outcome: 'approved' } })).status, 400)
  assert.equal((await submit({ fields: { ...form, pdf: Buffer.from('not a pdf') } })).status, 400)
  const requests = await Promise.all([submit(), submit()])
  assert.deepEqual(requests.map((response) => response.status).sort(), [201, 409])
  const created = await requests.find((response) => response.status === 201).json()
  assert.equal(created.versionNumber, 1)
  const { requestId } = created

  const list = await continuationRequest('course-manager', '/', { actor: manager })
  assert.equal(list.headers.get('cache-control'), 'no-store')
  const { requests: [pending] } = await list.json()
  assert.equal(pending.requestId, requestId)
  assert.equal(pending.status, 'submitted')
  assert.equal(pending.groupLabel, 'A')
  assert.equal(Object.hasOwn(pending, 'formPdf'), false)
  assert.equal((await (await continuationRequest('course-manager', '/', { actor: otherManager })).json()).requests.length, 0)

  const file = await continuationRequest('course-manager', `/${requestId}/form`, { actor: manager })
  assert.match(file.headers.get('content-disposition'), /^attachment/)
  assert.deepEqual(Buffer.from(await file.arrayBuffer()), pdf)
  assert.equal((await continuationRequest('course-manager', `/${requestId}/form`, { actor: otherManager })).status, 404)
  assert.equal((await continuationRequest('student', `/${requestId}/form`, { actor: otherStudent })).status, 404)
  assert.equal((await continuationRequest('student', `/${requestId}/evidence`)).status, 404)

  const record = (target = requestId, options = {}) => continuationRequest('course-manager', `/${target}/decision`, {
    actor: manager, fields: decision, ...options,
  })
  assert.equal((await record(requestId, { actor: student })).status, 403)
  assert.equal((await record(requestId, { actor: otherManager })).status, 404)
  assert.equal((await record(requestId, { fields: { outcome: 'approved', note: 'missing PDF' } })).status, 400)
  assert.equal((await record()).status, 204)
  assert.equal((await record()).status, 409)
  assert.equal((await submit()).status, 409)
  const revise = await submit({ fields: { ...form, previousRequestId: requestId } })
  assert.equal(revise.status, 201)
  const revised = await revise.json()
  assert.equal(revised.versionNumber, 2)

  const history = await (await continuationRequest('student', path)).json()
  assert.deepEqual(history.requests.map((request) => request.status), ['submitted', 'changes_requested'])
  assert.equal(history.requests[1].note, decision.note)
  const proof = await continuationRequest('student', `/${requestId}/evidence`)
  assert.deepEqual(Buffer.from(await proof.arrayBuffer()), evidence)
  assert.equal((await continuationRequest('student', `/${revised.requestId}/evidence`)).status, 404)
  assert.equal((await record(revised.requestId, { fields: { ...decision, outcome: 'approved' } })).status, 204)
  assert.equal((await submit({ fields: { ...form, previousRequestId: revised.requestId } })).status, 409)

  await assert.rejects(database.query('SELECT form_pdf FROM p32.continuation_requests'), { code: '42501' })
  await assert.rejects(database.query('SELECT evidence_pdf FROM p32.continuation_decisions'), { code: '42501' })
})

// PLAN-13: คำขอสอบต้องผ่านการรับรองของที่ปรึกษาพร้อม PDF ลงนามก่อนเข้าคิวผู้ดูแลรายวิชา
const signedExamPdf = (requestId) => Buffer.from('%PDF-1.7\nsigned exam request ' + requestId + '\n%%EOF\n')

function examCall(path, actor, { fields, json, headers = {} } = {}) {
  let body
  if (fields) {
    body = new FormData()
    for (const [name, value] of Array.isArray(fields) ? fields : Object.entries(fields)) {
      body.append(name, Buffer.isBuffer(value) ? new Blob([value], { type: 'application/pdf' }) : value)
    }
  }
  return fetch(baseUrl + path, {
    method: fields || json ? 'POST' : 'GET',
    headers: {
      Origin: webOrigin, ...sessionHeaders(actor), ...(json && { 'Content-Type': 'application/json' }), ...headers,
    },
    body: json ? JSON.stringify(json) : body,
  })
}

const advisorExams = '/api/v1/advisor/exam-requests'

// หลักฐานภายนอกสมมติสำหรับ flow ที่ทดสอบขั้นสอบถัดไป ต้องผูกกับฉบับที่กำลังพิจารณา
function recordExamSimilarity(requestId, actor = manager) {
  return examCall(`/api/v1/course-manager/exam-requests/${requestId}/similarity-checks`, actor, {
    fields: { previous: '0', similarityPercent: '12.5', outcome: 'acceptable',
      considerer: 'ผู้พิจารณาสมมติ', note: 'รายงานตรวจภายนอกตรงกับร่างเล่มฉบับนี้',
      report: Buffer.from('%PDF-1.7\nexternal check ' + requestId + '\n%%EOF\n') },
  })
}

function certifyExam(requestId, actor = advisor, { fields, headers } = {}) {
  return examCall(`${advisorExams}/${requestId}/certification`, actor, {
    fields: fields ?? { confirmed: 'true', note: '', signed: signedExamPdf(requestId) }, headers,
  })
}

test('TC07 accepts the three private exam PDFs atomically and scopes the queue and each download', async () => {
  const uploadPath = `/api/v1/student/exam-requests/projects/${groupA}`
  const queuePath = '/api/v1/course-manager/exam-requests'
  const files = {
    form: Buffer.from('%PDF-1.7\nENG.P.03 fixture\n%%EOF\n'),
    manuscript: Buffer.from('%PDF-1.7\nManuscript fixture\n%%EOF\n'),
    supporting: Buffer.from('%PDF-1.7\nSupporting fixture\n%%EOF\n'),
  }
  const parts = [['title', 'ระบบจัดการโครงงาน'], ...Object.entries(files)]
  function send(path, actor, values, headers = {}) {
    const body = values === undefined ? undefined : new FormData()
    for (const [name, value] of values ?? []) {
      body.append(name, Buffer.isBuffer(value) ? new Blob([value], { type: 'application/pdf' }) : value)
    }
    return fetch(baseUrl + path, {
      method: body ? 'POST' : 'GET',
      headers: { Origin: webOrigin, ...sessionHeaders(actor), ...headers },
      body,
    })
  }

  assert.equal((await send(uploadPath, '', parts)).status, 401)
  assert.equal((await send(uploadPath, manager, parts)).status, 403)
  assert.equal((await send(uploadPath, student, parts, { Origin: 'https://untrusted.example' })).status, 403)
  assert.equal((await send(uploadPath, student, parts, { 'X-CSRF-Token': '' })).status, 403)
  assert.equal((await send(uploadPath, otherStudent, parts)).status, 404)
  assert.equal((await send(uploadPath, student, parts.slice(0, -1))).status, 400)
  assert.equal((await send(uploadPath, student, [...parts, ['form', pdf]])).status, 400)
  assert.equal((await send(uploadPath, student, [...parts, ['eligible', 'true']])).status, 400)
  assert.equal((await send(uploadPath, student, [...parts.slice(0, -1), ['supporting', Buffer.from('not PDF')]])).status, 400)
  const tooLarge = Buffer.concat([pdf, Buffer.alloc(5 * 1024 * 1024)])
  assert.equal((await send(uploadPath, student, [...parts.slice(0, -1), ['supporting', tooLarge]])).status, 413)
  assert.deepEqual(await (await send(uploadPath, student)).json(), { requests: [], nextCursor: null })

  const submitted = await Promise.all([send(uploadPath, student, parts), send(uploadPath, student, parts)])
  assert.deepEqual(submitted.map((response) => response.status).sort(), [201, 409])
  const { requestId, versionNumber } = await submitted.find((response) => response.status === 201).json()
  assert.equal(versionNumber, 1)
  assert.deepEqual(await (await send(queuePath, manager)).json(), { requests: [], nextCursor: null })
  assert.equal((await send(`${queuePath}/${requestId}/manuscript`, manager)).status, 404)
  const waiting = (await (await send(uploadPath, student)).json()).requests[0]
  assert.equal(waiting.status, 'submitted')
  assert.equal((await certifyExam(requestId)).status, 204)
  const visible = await send(queuePath, manager)
  assert.equal(visible.status, 200)
  assert.equal(visible.headers.get('cache-control'), 'no-store')
  const { requests: [entry], nextCursor } = await visible.json()
  assert.equal(nextCursor, null)
  assert.equal(entry.requestId, requestId)
  assert.equal(entry.status, 'advisor_certified')
  assert.equal(entry.versionNumber, 1)
  assert.equal(entry.title, parts[0][1])
  assert.equal(Object.hasOwn(entry, 'formPdf'), false)
  assert.deepEqual(await (await send(queuePath, otherManager)).json(), { requests: [], nextCursor: null })
  assert.equal((await send(queuePath, student)).status, 403)
  assert.equal((await send(uploadPath, otherStudent)).status, 404)
  // ผลตรวจความซ้ำเป็นข้อมูลของผู้ดูแลรายวิชา รายการของนักศึกษาจึงไม่มีสองคีย์นี้
  const { similarityChecks, latestCheckedVersion, ...shared } = entry
  assert.deepEqual([similarityChecks, latestCheckedVersion], [[], null])
  assert.deepEqual((await (await send(uploadPath, student)).json()).requests, [shared])

  for (const [kind, expected] of Object.entries(files)) {
    const managerFile = `${queuePath}/${requestId}/${kind}`
    const studentFile = `/api/v1/student/exam-requests/${requestId}/${kind}`
    const download = await send(managerFile, manager)
    assert.equal(download.status, 200)
    assert.match(download.headers.get('content-disposition'), /^attachment/)
    assert.deepEqual(Buffer.from(await download.arrayBuffer()), expected)
    assert.equal((await send(managerFile, otherManager)).status, 404)
    assert.equal((await send(studentFile, otherStudent)).status, 404)
    assert.deepEqual(Buffer.from(await (await send(studentFile, student)).arrayBuffer()), expected)
  }
  assert.equal((await send(`${queuePath}/${requestId}/unexpected`, manager)).status, 400)
  await assert.rejects(database.query('SELECT form_pdf FROM p32.exam_requests'), { code: '42501' })
})

test('TC08 records the document review and the authority decision in order for the exact exam request version', async (context) => {
  const studentPath = '/api/v1/student/exam-requests'
  const projectPath = `${studentPath}/projects/${groupB}`
  const managerPath = '/api/v1/course-manager/exam-requests'
  const evidence = Buffer.from('%PDF-1.7\nApproved by course authority fixture\n%%EOF\n')
  const files = { title: 'โครงงานสำหรับทดสอบสิทธิ์สอบ', form: pdf, manuscript: pdf, supporting: pdf }

  function send(path, actor, input, { multipart = false, ...extraHeaders } = {}) {
    const headers = { Origin: webOrigin, ...sessionHeaders(actor), ...extraHeaders }
    if (input === undefined) return fetch(baseUrl + path, { headers })
    if (!multipart) {
      headers['Content-Type'] = 'application/json'
      return fetch(baseUrl + path, { method: 'POST', headers, body: JSON.stringify(input) })
    }
    const body = new FormData()
    for (const [key, value] of Object.entries(input)) {
      body.append(key, Buffer.isBuffer(value) ? new Blob([value], { type: 'application/pdf' }) : value)
    }
    return fetch(baseUrl + path, { method: 'POST', headers, body })
  }

  await asDatabaseOwner(() => database.query(
    "INSERT INTO p32.project_participants VALUES ($1, $2, 'advisor')", [groupB, otherAdvisor]))
  context.after(() => asDatabaseOwner(() => database.query(
    "DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2", [groupB, otherAdvisor])))
  const created = await send(projectPath, otherStudent, files, { multipart: true })
  assert.equal(created.status, 201)
  const { requestId: first } = await created.json()
  const review = (id, actor, outcome, headers = {}) =>
    send(`${managerPath}/${id}/document-review`, actor, { outcome, note: 'ตรวจเอกสารแล้ว' }, headers)
  const decision = (id, actor, data = {}, headers = {}) => send(`${managerPath}/${id}/eligibility`, actor, {
    outcome: 'eligible', authority: 'ผู้รับผิดชอบรายวิชา', note: 'พิจารณาตามเอกสารแนบ', evidence, ...data,
  }, { multipart: true, ...headers })
  const revise = (id) => send(`${projectPath}/revisions/${id}`, otherStudent, files, { multipart: true })

  assert.equal((await decision(first, manager)).status, 404)
  assert.equal((await review(first, manager, 'documents_complete')).status, 404)
  assert.equal((await revise(first)).status, 409)
  assert.equal((await certifyExam(first, otherAdvisor)).status, 204)
  assert.equal((await decision(first, manager)).status, 409)
  assert.equal((await revise(first)).status, 409)
  assert.equal((await review(first, otherStudent, 'documents_complete')).status, 403)
  assert.equal((await review(first, otherManager, 'documents_complete')).status, 404)
  assert.equal((await review(first, manager, 'eligible')).status, 400)
  assert.equal((await review(first, manager, 'changes_requested', { 'X-CSRF-Token': '' })).status, 403)
  assert.equal((await review(first, manager, 'changes_requested')).status, 204)
  assert.equal((await review(first, manager, 'documents_complete')).status, 409)
  assert.equal((await decision(first, manager)).status, 409)

  const revisions = await Promise.all([revise(first), revise(first)])
  assert.deepEqual(revisions.map((response) => response.status).sort(), [201, 409])
  const { requestId: second, versionNumber } = await revisions.find((response) => response.status === 201).json()
  assert.equal(versionNumber, 2)
  assert.equal((await revise(first)).status, 409)
  // AC-07-03: ฉบับใหม่ยังใช้การรับรองของฉบับก่อนไม่ได้
  assert.equal((await decision(second, manager)).status, 404)
  assert.equal((await review(second, manager, 'documents_complete')).status, 404)
  assert.equal((await certifyExam(second, otherAdvisor)).status, 204)
  assert.equal((await review(second, manager, 'documents_complete')).status, 204)
  assert.equal((await decision(second, otherStudent)).status, 403)
  assert.equal((await decision(second, otherManager)).status, 404)
  assert.equal((await decision(second, manager, { authority: '' })).status, 400)
  assert.equal((await decision(second, manager, { evidence: 'missing PDF' })).status, 400)
  assert.equal((await decision(second, manager, {}, { Origin: 'https://untrusted.example' })).status, 403)
  assert.equal((await send(`${studentPath}/${second}/evidence`, otherStudent)).status, 404)

  const missingCheck = await decision(second, manager)
  assert.equal(missingCheck.status, 409)
  assert.equal((await missingCheck.json()).code, 'EXAM_SIMILARITY_REQUIRED')
  assert.equal((await recordExamSimilarity(second)).status, 204)
  const records = await Promise.all([decision(second, manager), decision(second, manager)])
  assert.deepEqual(records.map((response) => response.status).sort(), [204, 409])
  const { requests } = await (await send(projectPath, otherStudent)).json()
  assert.deepEqual(requests.map(({ status }) => status), ['eligible', 'changes_requested'])
  assert.equal(requests[0].documentReview.outcome, 'documents_complete')
  assert.equal(requests[0].eligibility.authority, 'ผู้รับผิดชอบรายวิชา')
  assert.equal(requests[1].eligibility, null)
  assert.equal((await send(`${studentPath}/${first}/evidence`, otherStudent)).status, 404)
  assert.equal((await send(`${studentPath}/${second}/evidence`, student)).status, 404)
  assert.equal((await send(`${managerPath}/${second}/evidence`, otherManager)).status, 404)
  const download = await send(`${studentPath}/${second}/evidence`, otherStudent)
  assert.equal(download.status, 200)
  assert.match(download.headers.get('content-disposition'), /^attachment/)
  assert.deepEqual(Buffer.from(await download.arrayBuffer()), evidence)
  await assert.rejects(database.query('SELECT evidence_pdf FROM p32.exam_eligibility_decisions'), { code: '42501' })
})

test('PLAN-13 sends each exam request version through the advisor, then the course manager, without carrying results across versions', async (context) => {
  const [project, certOffering] = [id(1601), id(1600)]
  await asDatabaseOwner(async () => {
    // รายวิชาแยกของกรณีนี้ ไม่ให้โครงงานทดสอบไปเพิ่มจำนวนในรายงานรายวิชาของเทสต์อื่น
    await database.query("INSERT INTO p32.course_offerings VALUES ($1, 'PLAN13', 2569, '5')", [certOffering])
    await database.query('INSERT INTO p32.course_manager_assignments VALUES ($1, $2)', [certOffering, manager])
    await database.query("INSERT INTO p32.projects VALUES ($1, $2, 'CERT')", [project, certOffering])
    await database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'advisor')",
      [project, examStudent, advisor])
  })
  const studentArea = '/api/v1/student/exam-requests'
  const managerArea = '/api/v1/course-manager/exam-requests'
  const projectPath = `${studentArea}/projects/${project}`
  const fixture = (label) => Buffer.from('%PDF-1.7\nplan13 ' + label + '\n%%EOF\n')
  const versionFiles = (version) => Object.fromEntries(['form', 'manuscript', 'supporting'].map((kind) => [kind, fixture(`v${version} ${kind}`)]))
  const submit = async (version, previous) => {
    const response = await examCall(projectPath + (previous ? `/revisions/${previous}` : ''), examStudent,
      { fields: { title: 'โครงงานงาน 85% เล่มยังไม่ครบ 5 บท', ...versionFiles(version) } })
    assert.equal(response.status, 201, `submit v${version}`)
    return (await response.json()).requestId
  }
  const list = async (path, actor) => {
    const response = await examCall(path, actor)
    assert.equal(response.status, 200, path)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    return response.json()
  }
  const mine = async (path, actor) => (await list(path, actor)).requests.filter((item) => item.projectId === project)
  const studentItems = () => mine(projectPath, examStudent)
  const managerItems = () => mine(managerArea, manager)
  const queue = () => mine(advisorExams, advisor)
  const everything = () => mine(advisorExams + '?view=all', advisor)
  const review = (requestId, outcome, note = 'ผลตรวจเอกสาร ' + outcome, actor = manager) =>
    examCall(`${managerArea}/${requestId}/document-review`, actor, { json: { outcome, note } })
  const decide = (requestId) => examCall(`${managerArea}/${requestId}/eligibility`, manager,
    { fields: { outcome: 'eligible', authority: 'ประธานหลักสูตรสมมติ', note: 'ตามหลักฐาน', evidence: fixture('eligibility') } })
  const giveBack = (requestId, json, actor = advisor, headers) =>
    examCall(`${advisorExams}/${requestId}/return`, actor, { json, headers })
  const similarityFields = (previous, label, extra = {}) => ({
    previous: String(previous), similarityPercent: '45.5', outcome: 'revision_required', considerer: 'ผู้รับผิดชอบรายวิชาสมมติ',
    note: 'ผลจากบริการภายนอกตามรายงานแนบ', report: fixture(label), ...extra,
  })
  const similarity = (requestId, fields, actor = manager, headers) =>
    examCall(`${managerArea}/${requestId}/similarity-checks`, actor, { fields, headers })
  const codeOf = async (response, status, code) => {
    assert.equal(response.status, status)
    assert.equal(response.headers.get('repr-digest'), null)
    assert.equal((await response.json()).code, code)
  }

  // AC-07-01: ยื่นไฟล์ขั้นต่ำได้ สถานะรอที่ปรึกษา ยังไม่มีสิทธิ์สอบ และยังไม่อยู่ในคิวผู้ดูแล
  const first = await submit(1)
  const [pending] = await studentItems()
  assert.deepEqual([pending.status, pending.advisorReview, pending.documentReview, pending.eligibility],
    ['submitted', null, null, null])
  assert.equal(Object.hasOwn(pending, 'similarityChecks'), false)
  assert.deepEqual(await managerItems(), [])
  for (const kind of ['form', 'manuscript', 'supporting', 'certification', 'evidence']) {
    await codeOf(await examCall(`${managerArea}/${first}/${kind}`, manager), 404, 'EXAM_REQUEST_NOT_FOUND')
  }
  await codeOf(await review(first, 'documents_complete'), 404, 'EXAM_REQUEST_NOT_FOUND')
  await codeOf(await decide(first), 404, 'EXAM_REQUEST_NOT_FOUND')
  await codeOf(await similarity(first, similarityFields(0, 'early')), 404, 'EXAM_REQUEST_NOT_FOUND')

  // FR-07.03: คิวและไฟล์เฉพาะที่ปรึกษาที่ได้รับมอบหมาย
  const [queued] = await queue()
  assert.deepEqual([queued.requestId, queued.status, queued.versionNumber, queued.submittedByName],
    [first, 'submitted', 1, examStudent])
  assert.equal(queued.fileBytes.manuscript, versionFiles(1).manuscript.length)
  assert.deepEqual(await mine(advisorExams, otherAdvisor), [])
  for (const kind of ['form', 'manuscript', 'supporting']) {
    assert.deepEqual(await readCheckedPrivateFile(await examCall(`${advisorExams}/${first}/${kind}`, advisor)), versionFiles(1)[kind])
    await codeOf(await examCall(`${advisorExams}/${first}/${kind}`, otherAdvisor), 404, 'EXAM_REQUEST_NOT_FOUND')
  }
  await codeOf(await examCall(`${advisorExams}/${first}/certification`, advisor), 404, 'EXAM_REQUEST_NOT_FOUND')
  await codeOf(await examCall(`${advisorExams}/${first}/evidence`, advisor), 400, 'INVALID_EXAM_REQUEST')
  assert.equal((await examCall(advisorExams, examStudent)).status, 403)
  assert.equal((await examCall(advisorExams, manager)).status, 403)
  assert.equal((await examCall(advisorExams, '')).status, 401)
  assert.equal((await examCall(advisorExams + '?view=other', advisor)).status, 400)

  // FR-07.04: ต้องยืนยันและแนบ PDF ลงนาม ตรวจ Origin, CSRF, บทบาท และขอบเขต
  const signed = signedExamPdf(first)
  const complete = { confirmed: 'true', note: 'ตรงกับฉบับที่ตรวจ', signed }
  await codeOf(await certifyExam(first, advisor, { fields: { note: '', signed } }), 400, 'INVALID_EXAM_CERTIFICATION')
  await codeOf(await certifyExam(first, advisor, { fields: { ...complete, confirmed: 'false' } }), 400, 'INVALID_EXAM_CERTIFICATION')
  await codeOf(await certifyExam(first, advisor, { fields: { confirmed: 'true', note: '' } }), 400, 'INVALID_EXAM_CERTIFICATION')
  await codeOf(await certifyExam(first, advisor, { fields: { ...complete, signed: Buffer.from('not a pdf') } }), 400, 'INVALID_EXAM_CERTIFICATION')
  await codeOf(await certifyExam(first, advisor, { fields: { ...complete, signed: Buffer.concat([signed, Buffer.alloc(5 * 1024 * 1024)]) } }), 413, 'PAYLOAD_TOO_LARGE')
  await codeOf(await certifyExam(first, advisor, { fields: { ...complete, reviewedBy: otherAdvisor } }), 400, 'INVALID_EXAM_CERTIFICATION')
  await codeOf(await certifyExam(first, otherAdvisor, { fields: complete }), 404, 'EXAM_REQUEST_NOT_FOUND')
  assert.equal((await certifyExam(first, examStudent, { fields: complete })).status, 403)
  assert.equal((await certifyExam(first, advisor, { fields: complete, headers: { 'X-CSRF-Token': '' } })).status, 403)
  assert.equal((await certifyExam(first, advisor, { fields: complete, headers: { Origin: 'https://untrusted.example' } })).status, 403)
  await codeOf(await giveBack(first, { note: '' }), 400, 'INVALID_EXAM_CERTIFICATION')
  await codeOf(await giveBack(first, { note: 'x', outcome: 'certified' }), 400, 'INVALID_EXAM_CERTIFICATION')
  await codeOf(await giveBack(first, { note: 'ข้ามขอบเขต' }, otherAdvisor), 404, 'EXAM_REQUEST_NOT_FOUND')
  assert.equal((await studentItems())[0].status, 'submitted')

  const certified = await Promise.all([certifyExam(first, advisor, { fields: complete }), certifyExam(first, advisor, { fields: complete })])
  assert.deepEqual(certified.map(({ status }) => status).sort(), [204, 409])
  await codeOf(await giveBack(first, { note: 'ส่งกลับหลังรับรอง' }), 409, 'EXAM_REVIEW_CONFLICT')

  // AC-07-02: ผู้รับรอง เวลา ไฟล์ตรงฉบับ แล้วจึงเข้าคิวผู้ดูแลที่รับผิดชอบ
  assert.deepEqual(await queue(), [])
  assert.deepEqual((await everything()).map(({ requestId }) => requestId), [first])
  const [accepted] = await managerItems()
  assert.equal(accepted.status, 'advisor_certified')
  assert.deepEqual([accepted.advisorReview.outcome, accepted.advisorReview.reviewerName, accepted.advisorReview.note],
    ['certified', advisor, complete.note])
  assert.ok(Date.parse(accepted.advisorReview.recordedAt) >= Date.parse(accepted.submittedAt))
  assert.equal(accepted.fileBytes.certification, signed.length)
  assert.deepEqual([accepted.documentReview, accepted.eligibility], [null, null])
  for (const [area, actor] of [['student', examStudent], ['advisor', advisor], ['course-manager', manager]]) {
    const response = await examCall(`/api/v1/${area}/exam-requests/${first}/certification`, actor)
    assert.equal(response.headers.get('content-disposition'), `attachment; filename=exam-request-${project}-v1-certification.pdf`)
    assert.deepEqual(await readCheckedPrivateFile(response), signed)
  }
  assert.deepEqual(await mine(managerArea, otherManager), [])
  await codeOf(await examCall(`${managerArea}/${first}/certification`, otherManager), 404, 'EXAM_REQUEST_NOT_FOUND')
  await codeOf(await decide(first), 409, 'EXAM_REVIEW_CONFLICT')

  // FR-08.04: ผลตรวจภายนอกผูกร่างเล่มฉบับที่พิจารณา เก็บหลักฐาน ผู้พิจารณา เวลา และไม่เปลี่ยนสถานะเอง
  for (const extra of [{ similarityPercent: '100.01' }, { similarityPercent: '-1' }, { similarityPercent: '12.345' },
    { similarityPercent: '1e1' }, { considerer: '' }, { note: '' }, { outcome: 'eligible' }, { report: Buffer.from('not a pdf') }]) {
    await codeOf(await similarity(first, similarityFields(0, 'bad', extra)), 400, 'INVALID_EXAM_SIMILARITY')
  }
  await codeOf(await similarity(first, similarityFields(0, 'x'), otherManager), 404, 'EXAM_REQUEST_NOT_FOUND')
  assert.equal((await similarity(first, similarityFields(0, 'x'), advisor)).status, 403)
  assert.equal((await similarity(first, similarityFields(0, 'x'), examStudent)).status, 403)
  assert.equal((await similarity(first, similarityFields(0, 'x'), manager, { 'X-CSRF-Token': '' })).status, 403)
  assert.equal((await similarity(first, similarityFields(0, 'x'), manager, { Origin: 'https://untrusted.example' })).status, 403)
  assert.equal((await similarity(first, similarityFields(0, 'report one'))).status, 204)
  await codeOf(await similarity(first, similarityFields(0, 'stale')), 409, 'EXAM_REVIEW_CONFLICT')
  const twice = await Promise.all([1, 2].map(() => similarity(first, similarityFields(1, 'report two', { similarityPercent: '12', outcome: 'acceptable' }))))
  assert.deepEqual(twice.map(({ status }) => status).sort(), [204, 409])
  const [checked] = await managerItems()
  assert.deepEqual([checked.status, checked.latestCheckedVersion], ['advisor_certified', 1])
  assert.deepEqual(checked.similarityChecks.map((check) => [check.sequence, check.similarityPercent, check.outcome, check.considerer, check.recordedByName, check.reportBytes]), [
    [1, 45.5, 'revision_required', 'ผู้รับผิดชอบรายวิชาสมมติ', manager, fixture('report one').length],
    [2, 12, 'acceptable', 'ผู้รับผิดชอบรายวิชาสมมติ', manager, fixture('report two').length],
  ])
  const reportUrl = (requestId, sequence, area = 'course-manager') => `/api/v1/${area}/exam-requests/${requestId}/similarity-checks/${sequence}`
  const report = await examCall(reportUrl(first, 1), manager)
  assert.equal(report.headers.get('content-disposition'), `attachment; filename=exam-request-${project}-v1-similarity-1.pdf`)
  assert.deepEqual(await readCheckedPrivateFile(report), fixture('report one'))
  await codeOf(await examCall(reportUrl(first, 1), otherManager), 404, 'EXAM_REQUEST_NOT_FOUND')
  await codeOf(await examCall(reportUrl(first, 9), manager), 404, 'EXAM_REQUEST_NOT_FOUND')
  await codeOf(await examCall(reportUrl(first, 'x'), manager), 400, 'INVALID_EXAM_REQUEST')
  for (const [area, actor] of [['student', examStudent], ['advisor', advisor]]) {
    const response = await examCall(reportUrl(first, 1, area), actor)
    assert.equal(response.status, 404, area)
    assert.equal(response.headers.get('repr-digest'), null)
    await response.arrayBuffer()
  }
  assert.equal(JSON.stringify([await studentItems(), await everything()]).includes('similarity'), false)

  // AC-08-02 / FR-08.05 ส่งกลับโดยผู้ดูแล แล้วฉบับ 2 ต้องรับรองใหม่
  assert.equal((await review(first, 'changes_requested', 'แก้บทที่ 4')).status, 204)
  const second = await submit(2, first)
  const [latest, previous] = await studentItems()
  assert.deepEqual([latest.requestId, latest.status, latest.advisorReview, latest.documentReview], [second, 'submitted', null, null])
  assert.deepEqual([previous.status, previous.advisorReview.outcome, previous.documentReview.note], ['changes_requested', 'certified', 'แก้บทที่ 4'])
  assert.deepEqual((await managerItems()).map(({ requestId }) => requestId), [first])
  await codeOf(await review(second, 'documents_complete'), 404, 'EXAM_REQUEST_NOT_FOUND')
  await codeOf(await decide(second), 404, 'EXAM_REQUEST_NOT_FOUND')
  await codeOf(await certifyExam(first), 409, 'EXAM_REVIEW_CONFLICT')
  await codeOf(await giveBack(first, { note: 'ฉบับเก่า' }), 409, 'EXAM_REVIEW_CONFLICT')
  await codeOf(await similarity(first, similarityFields(2, 'after revision')), 409, 'EXAM_REVIEW_CONFLICT')
  // ไฟล์รับรองของฉบับก่อนใช้แทนการรับรองฉบับใหม่ไม่ได้
  await codeOf(await certifyExam(second, advisor, { fields: complete }), 409, 'SIGNED_DOCUMENT_ALREADY_USED')
  assert.equal((await certifyExam(second)).status, 204)
  const [fresh] = await managerItems()
  assert.deepEqual([fresh.requestId, fresh.similarityChecks, fresh.latestCheckedVersion], [second, [], 1])
  await codeOf(await examCall(reportUrl(second, 1), manager), 404, 'EXAM_REQUEST_NOT_FOUND')
  await codeOf(await decide(second), 409, 'EXAM_REVIEW_CONFLICT')
  assert.equal((await review(second, 'changes_requested', 'แก้อีกครั้ง')).status, 204)

  // FR-07.06 ส่งกลับโดยที่ปรึกษา เก็บข้อเสนอแนะกับฉบับนั้น และไม่เข้าคิวผู้ดูแล
  const third = await submit(3, second)
  assert.equal((await giveBack(third, { note: 'แก้ภาคผนวกก่อนรับรอง' }, advisor, { 'X-CSRF-Token': '' })).status, 403)
  assert.equal((await giveBack(third, { note: 'แก้ภาคผนวกก่อนรับรอง' })).status, 204)
  const [returned] = await studentItems()
  assert.deepEqual([returned.status, returned.advisorReview.outcome, returned.advisorReview.note, returned.fileBytes.certification],
    ['changes_requested', 'changes_requested', 'แก้ภาคผนวกก่อนรับรอง', null])
  assert.deepEqual((await managerItems()).map(({ requestId }) => requestId), [second, first])
  await codeOf(await certifyExam(third), 409, 'EXAM_REVIEW_CONFLICT')
  await codeOf(await examCall(`${managerArea}/${third}/manuscript`, manager), 404, 'EXAM_REQUEST_NOT_FOUND')

  const fourth = await submit(4, third)
  assert.equal((await certifyExam(fourth)).status, 204)
  assert.equal((await review(fourth, 'documents_complete', 'เอกสารครบ')).status, 204)
  assert.equal((await studentItems())[0].status, 'documents_complete')
  // ผลของฉบับ 1 มีอยู่แล้ว แต่ใช้แทนผลและหลักฐานของฉบับ 4 ไม่ได้
  await codeOf(await decide(fourth), 409, 'EXAM_SIMILARITY_REQUIRED')
  assert.equal((await studentItems())[0].eligibility, null)
  assert.equal((await similarity(fourth, similarityFields(0, 'report four', { similarityPercent: '8', outcome: 'acceptable' }))).status, 204)
  assert.equal((await studentItems())[0].eligibility, null)
  assert.equal((await decide(fourth)).status, 204)
  await codeOf(await similarity(fourth, similarityFields(1, 'after decision')), 409, 'EXAM_REVIEW_CONFLICT')
  const history = await studentItems()
  assert.deepEqual(history.map(({ versionNumber, status }) => [versionNumber, status]),
    [[4, 'eligible'], [3, 'changes_requested'], [2, 'changes_requested'], [1, 'changes_requested']])
  assert.deepEqual(history.map(({ advisorReview }) => advisorReview.outcome), ['certified', 'changes_requested', 'certified', 'certified'])
  assert.deepEqual(await readCheckedPrivateFile(await examCall(`${studentArea}/${first}/certification`, examStudent)), signed)

  // สิทธิ์ตารางและฟังก์ชัน
  for (const sql of ['SELECT signed_pdf FROM p32.exam_advisor_reviews', 'SELECT report_pdf FROM p32.exam_similarity_checks']) {
    await assert.rejects(database.query(sql), { code: '42501' })
  }
  for (const sql of ["SELECT p32.get_exam_request_pdf($1, 'course_manager', $2, 'form')", "SELECT p32.get_exam_eligibility_pdf($1, 'course_manager', $2)"]) {
    await assert.rejects(database.query(sql, [manager, third]), { code: '42501' })
  }

  // ถอนที่ปรึกษา สมาชิก ผู้ดูแลรายวิชา และ session หมดอายุ มีผลกับรายการ ไฟล์ และการบันทึกทันที
  const without = async (remove, restore, values, check) => {
    await asDatabaseOwner(() => database.query(remove, values))
    try { await check() } finally { await asDatabaseOwner(() => database.query(restore, values)) }
  }
  const fifthProject = id(1602)
  await asDatabaseOwner(async () => {
    await database.query("INSERT INTO p32.projects VALUES ($1, $2, 'CERT-2')", [fifthProject, certOffering])
    await database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'advisor')", [fifthProject, examStudent, advisor])
  })
  const openResponse = await examCall(`${studentArea}/projects/${fifthProject}`, examStudent, { fields: { title: 'คำขอรอตรวจ', ...versionFiles(1) } })
  const { requestId: open } = await openResponse.json()
  await without("DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2 AND relationship = 'advisor'",
    "INSERT INTO p32.project_participants VALUES ($1, $2, 'advisor')", [fifthProject, advisor], async () => {
      await codeOf(await certifyExam(open), 404, 'EXAM_REQUEST_NOT_FOUND')
      await codeOf(await giveBack(open, { note: 'หลังถอน' }), 404, 'EXAM_REQUEST_NOT_FOUND')
      await codeOf(await examCall(`${advisorExams}/${open}/manuscript`, advisor), 404, 'EXAM_REQUEST_NOT_FOUND')
      assert.equal((await list(advisorExams + '?view=all', advisor)).requests.some((item) => item.projectId === fifthProject), false)
    })
  await without('DELETE FROM p32.course_manager_assignments WHERE course_offering_id = $1 AND user_id = $2',
    'INSERT INTO p32.course_manager_assignments VALUES ($1, $2)', [certOffering, manager], async () => {
      assert.deepEqual(await managerItems(), [])
      await codeOf(await examCall(`${managerArea}/${first}/certification`, manager), 404, 'EXAM_REQUEST_NOT_FOUND')
      await codeOf(await examCall(reportUrl(first, 1), manager), 404, 'EXAM_REQUEST_NOT_FOUND')
    })
  await without("DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2 AND relationship = 'student'",
    "INSERT INTO p32.project_participants VALUES ($1, $2, 'student')", [project, examStudent], async () => {
      await codeOf(await examCall(`${studentArea}/${first}/certification`, examStudent), 404, 'EXAM_REQUEST_NOT_FOUND')
    })
  const sessionsBefore = await asDatabaseOwner(async () => (await database.query(
    'SELECT session_id, expires_at FROM p32.auth_sessions WHERE user_id = $1 AND revoked_at IS NULL', [advisor])).rows)
  await asDatabaseOwner(() => database.query("UPDATE p32.auth_sessions SET expires_at = created_at + interval '1 millisecond' WHERE user_id = $1", [advisor]))
  try {
    assert.equal((await certifyExam(open)).status, 401)
    assert.equal((await examCall(`${advisorExams}/${first}/certification`, advisor)).status, 401)
  } finally {
    for (const row of sessionsBefore) {
      await asDatabaseOwner(() => database.query('UPDATE p32.auth_sessions SET expires_at = $2 WHERE session_id = $1', [row.session_id, row.expires_at]))
    }
  }
  const raced = await Promise.all([certifyExam(open), giveBack(open, { note: 'ส่งพร้อมการรับรอง' })])
  assert.deepEqual(raced.map(({ status }) => status).sort(), [204, 409])

  // แบ่งหน้าคิวที่ปรึกษา 23 โครงงานรอตรวจ
  await asDatabaseOwner(async () => {
    for (let n = 0; n < 23; n += 1) {
      const target = id(1620 + n)
      await database.query("INSERT INTO p32.projects VALUES ($1, $2, $3)", [target, certOffering, 'CERT-P' + n])
      await database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'advisor')", [target, otherAdvisor])
      await database.query(`INSERT INTO p32.exam_requests (project_id, title, submitted_by, submitted_at, form_pdf, manuscript_pdf, supporting_pdf)
        VALUES ($1, 'แบ่งหน้าคิว', $2, timestamptz '2026-11-01 08:00+07' + $3 * interval '1 minute', $4, $4, $4)`, [target, examStudent, n, pdf])
    }
  })
  context.after(() => asDatabaseOwner(() => database.query(
    "DELETE FROM p32.project_participants WHERE user_id = $1 AND project_id IN (SELECT project_id FROM p32.projects WHERE group_label LIKE 'CERT-P%')", [otherAdvisor])))
  const pageOne = await list(advisorExams, otherAdvisor)
  assert.equal(pageOne.requests.length, 20)
  const pageTwo = await list(`${advisorExams}?after=${pageOne.nextCursor}`, otherAdvisor)
  assert.equal(pageTwo.nextCursor, null)
  const walked = [...pageOne.requests, ...pageTwo.requests]
  assert.equal(new Set(walked.map(({ requestId }) => requestId)).size, walked.length)
  assert.equal(walked.filter(({ title }) => title === 'แบ่งหน้าคิว').length, 23)
})

test('Phase 6 HTTP journey (TC06–TC14) from continuation and exam request to binding and special cases', async (context) => {
  const project = id(29)
  await database.exec('SET ROLE p32_migrator')
  try {
    await database.query('INSERT INTO p32.projects VALUES ($1, $2, $3)', [project, id(11), 'TC09'])
    await database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'advisor')",
      [project, examStudent, advisor])
  } finally {
    await database.exec('SET ROLE p32_app')
  }

  const managerPath = '/api/v1/course-manager/exam-schedules'
  const examinerPath = '/api/v1/examiner/exam-schedules'
  const studentPath = '/api/v1/student/exam-schedules'
  const committee = [
    { role: 'chair', name: 'ประธานทดสอบ', username: examiner, affiliation: 'internal_program' },
    { role: 'member', name: 'กรรมการในหลักสูตร 1', affiliation: 'internal_program' },
    { role: 'member', name: 'กรรมการในหลักสูตร 2', affiliation: 'internal_program' },
    { role: 'advisor', name: 'ที่ปรึกษาทดสอบ', username: advisor, affiliation: 'internal_program' },
  ]
  const fields = {
    revision: '0', examDate: '2027-01-12', startTime: '09:30', room: 'ห้องสอบ 1',
    committee: JSON.stringify(committee), confirmed: 'true', appointment: pdf,
  }
  function send(path, actor, input, extraHeaders = {}) {
    const headers = { Origin: webOrigin, ...sessionHeaders(actor), ...extraHeaders }
    if (input === undefined) return fetch(baseUrl + path, { headers })
    const body = new FormData()
    for (const [key, value] of Object.entries(input)) {
      body.set(key, Buffer.isBuffer(value) ? new Blob([value], { type: 'application/pdf' }) : value)
    }
    return fetch(baseUrl + path, { method: 'POST', headers, body })
  }

  const continuation = await send('/api/v1/student/continuation/projects/' + project, examStudent, {
    title: 'โครงงานทดสอบระยะ 6', pdf,
  })
  assert.equal(continuation.status, 201)
  const { requestId: continuationId } = await continuation.json()
  assert.equal((await send('/api/v1/course-manager/continuation/' + continuationId + '/decision', manager, {
    outcome: 'approved', note: 'ผลตามเอกสาร', pdf,
  })).status, 204)
  const continuationHistory = await send('/api/v1/student/continuation/projects/' + project, examStudent)
  assert.equal(continuationHistory.status, 200)
  assert.equal((await continuationHistory.json()).requests[0].status, 'approved')

  const examRequests = '/api/v1/student/exam-requests/projects/' + project
  const exam = await send(examRequests, examStudent, {
    title: 'โครงงานทดสอบระยะ 6', form: pdf, manuscript: pdf, supporting: pdf,
  })
  assert.equal(exam.status, 201)
  const { requestId } = await exam.json()
  assert.ok(requestId)

  assert.equal((await certifyExam(requestId)).status, 204)
  const save = (input = fields, actor = manager, headers) => send(`${managerPath}/${requestId}`, actor, input, headers)
  assert.equal((await save()).status, 409)
  const reviewPath = '/api/v1/course-manager/exam-requests/' + requestId
  const eligibility = { outcome: 'eligible', authority: 'ผู้รับผิดชอบรายวิชา', note: 'ตามหลักฐาน', evidence: pdf }
  assert.equal((await send(reviewPath + '/eligibility', manager, eligibility)).status, 409)
  const reviewed = await fetch(baseUrl + reviewPath + '/document-review', {
    method: 'POST',
    headers: { Origin: webOrigin, ...sessionHeaders(manager), 'Content-Type': 'application/json' },
    body: JSON.stringify({ outcome: 'documents_complete', note: 'เอกสารครบ' }),
  })
  assert.equal(reviewed.status, 204)
  assert.equal((await recordExamSimilarity(requestId)).status, 204)
  assert.equal((await send(reviewPath + '/eligibility', manager, eligibility)).status, 204)
  assert.deepEqual(await (await send(examinerPath, examiner)).json(), { exams: [], nextCursor: null })
  assert.equal((await save(fields, otherManager)).status, 404)
  assert.equal((await save(fields, examStudent)).status, 403)
  assert.equal((await save(fields, manager, { 'X-CSRF-Token': '' })).status, 403)
  assert.equal((await save(fields, manager, { Origin: 'https://untrusted.example' })).status, 403)
  assert.equal((await save({ ...fields, appointment: 'missing' })).status, 400)
  assert.equal((await save({ ...fields, confirmed: 'false' })).status, 400)
  assert.equal((await save({ ...fields, examDate: '2027-02-29' })).status, 400)
  assert.equal((await save({ ...fields, committee: JSON.stringify([committee[0], committee[0], committee[2]]) })).status, 400)
  assert.equal((await save({ ...fields, committee: JSON.stringify([{ ...committee[0], username: advisor }, ...committee.slice(1)]) })).status, 400)
  assert.equal((await save({ ...fields, committee: JSON.stringify([{ ...committee[0], username: student }, ...committee.slice(1)]) })).status, 400)

  const results = await Promise.all([save(), save()])
  assert.deepEqual(results.map(({ status }) => status).sort(), [204, 409])
  const { requests: [own] } = await (await send(`/api/v1/student/exam-requests/projects/${project}`, examStudent)).json()
  assert.equal(own.status, 'eligible')
  assert.deepEqual(own.schedule.committee, committee.map(({ name, role, affiliation }) => ({ name, role, affiliation })))
  assert.equal(own.schedule.startTime, '09:30')
  const { requests: managed } = await (await send('/api/v1/course-manager/exam-requests', manager)).json()
  assert.equal(managed.find((entry) => entry.requestId === requestId).schedule.committee[0].username, examiner)
  for (const actor of [examiner, advisor]) {
    const response = await send(examinerPath, actor)
    assert.equal(response.status, 200)
    assert.equal((await response.json()).exams[0].requestId, requestId)
  }
  assert.deepEqual((await (await send(examinerPath, otherExaminer)).json()).exams, [])
  assert.equal((await send(`${studentPath}/${requestId}/appointment/1`, student)).status, 404)
  const document = await send(`${examinerPath}/${requestId}/appointment/1`, examiner)
  assert.match(document.headers.get('content-disposition'), /^attachment/)
  assert.deepEqual(Buffer.from(await document.arrayBuffer()), pdf)

  const moved = [{ ...committee[0], username: otherExaminer }, ...committee.slice(1)]
  assert.equal((await save({ ...fields, revision: '1', room: 'ห้องสอบ 2', committee: JSON.stringify(moved) })).status, 204)
  assert.deepEqual((await (await send(examinerPath, examiner)).json()).exams, [])
  assert.equal((await send(`${examinerPath}/${requestId}/appointment/1`, examiner)).status, 404)
  assert.equal((await send(`${examinerPath}/${requestId}/appointment/2`, examiner)).status, 404)
  assert.equal((await send(`${examinerPath}/${requestId}/appointment/2`, otherExaminer)).status, 200)
  const { requests: [updated] } = await (await send(`/api/v1/student/exam-requests/projects/${project}`, examStudent)).json()
  assert.equal(updated.schedule.revision, 2)
  assert.equal(updated.schedule.room, 'ห้องสอบ 2')
  await assert.rejects(database.query('SELECT appointment_pdf FROM p32.exam_schedule_revisions'), { code: '42501' })

  await context.test('TC10 records only the confirmed exam result for the current schedule and protects assessment documents', async () => {
    const recorderUrl = `${managerPath}/${requestId}/result-recorder`
    const delegate = (username, actor = manager, revision = 2) => fetch(baseUrl + recorderUrl, {
      method: 'PUT',
      headers: { Origin: webOrigin, ...sessionHeaders(actor), 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, revision }),
    })
    const result = { revision: '2', outcome: 'passed_with_revisions', note: 'แก้บทสรุป', confirmed: 'true', assessment: pdf }
    const managerResult = `${managerPath}/${requestId}/result`
    const examinerResult = `${examinerPath}/${requestId}/result`
    assert.equal((await delegate(otherExaminer, otherManager)).status, 404)
    assert.equal((await delegate(otherExaminer, manager, 1)).status, 409)
    assert.equal((await delegate(examiner)).status, 400)
    assert.equal((await send(examinerResult, otherExaminer, result)).status, 404)
    assert.equal((await delegate(otherExaminer)).status, 204)
    const { exams: [assigned] } = await (await send(examinerPath, otherExaminer)).json()
    assert.equal(assigned.canRecordResult, true)
    assert.equal((await delegate(null)).status, 204)
    assert.equal((await send(examinerResult, otherExaminer, result)).status, 404)
    assert.equal((await delegate(otherExaminer)).status, 204)
    assert.equal((await send(examinerResult, otherExaminer, { ...result, revision: '1' })).status, 409)
    assert.equal((await send(examinerResult, otherExaminer, { ...result, note: '' })).status, 400)
    assert.equal((await send(examinerResult, otherExaminer, { ...result, confirmed: 'false' })).status, 400)
    assert.equal((await send(examinerResult, otherExaminer, result, { 'X-CSRF-Token': '' })).status, 403)
    assert.equal((await send(managerResult, otherManager, result)).status, 404)
    assert.equal((await send(managerResult, manager, { ...result, assessment: 'not PDF' })).status, 400)
    const saved = await Promise.all([send(examinerResult, otherExaminer, result), send(examinerResult, otherExaminer, result)])
    assert.deepEqual(saved.map(({ status }) => status).sort(), [204, 409])
    assert.equal((await send(managerResult, manager, result)).status, 409)
    assert.equal((await save({ ...fields, revision: '2' })).status, 409)
    assert.equal((await delegate(null)).status, 409)
    const { requests: [studentCopy] } = await (await send(`/api/v1/student/exam-requests/projects/${project}`, examStudent)).json()
    assert.equal(studentCopy.status, 'eligible')
    assert.equal(studentCopy.resultRecorder, null)
    assert.equal(studentCopy.examResult.outcome, 'passed_with_revisions')
    assert.equal(studentCopy.examResult.note, result.note)
    assert.equal(studentCopy.examResult.scheduleRevision, 2)
    const assessment = `/${requestId}/assessment/2`
    assert.equal((await send(studentPath + assessment, examStudent)).status, 404)
    assert.equal((await send(examinerPath + assessment, examiner)).status, 404)
    assert.equal((await send(managerPath + assessment, otherManager)).status, 404)
    const allowed = await send(examinerPath + assessment, otherExaminer)
    assert.equal(allowed.status, 200)
    assert.match(allowed.headers.get('content-disposition'), /^attachment/)
    assert.deepEqual(Buffer.from(await allowed.arrayBuffer()), pdf)
    await assert.rejects(database.query('SELECT assessment_pdf FROM p32.exam_results'), { code: '42501' })
  })

  await context.test('TC11 preserves correction items and reviews the exact private revision under project scope', async () => {
    const correctionPath = (area) => `/api/v1/${area}/exam-corrections/${requestId}`
    const studentCorrections = correctionPath('student')
    const advisorCorrections = correctionPath('advisor')
    const managerCorrections = correctionPath('course-manager')
    const examinerCorrections = correctionPath('examiner')
    const json = (path, actor, items, extraHeaders = {}) => fetch(baseUrl + path, {
      method: 'POST',
      headers: {
        Origin: webOrigin, ...sessionHeaders(actor),
        'Content-Type': 'application/json', ...extraHeaders,
      },
      body: JSON.stringify({ items }),
    })
    const first = { previous: '0', note: 'แก้บทที่สอง', pdf }
    const second = { previous: '1', note: 'เพิ่มแหล่งอ้างอิง', pdf: Buffer.from('%PDF-1.7\nRevised manuscript\n%%EOF\n') }
    const upload = (input, actor = examStudent) => send(studentCorrections + '/versions', actor, input)
    const read = async (path, actor) => {
      const response = await send(path, actor)
      assert.equal(response.status, 200)
      return response.json()
    }
    assert.equal((await send(studentCorrections, student)).status, 404)
    assert.equal((await send(advisorCorrections, otherAdvisor)).status, 404)
    assert.equal((await send(managerCorrections, otherManager)).status, 404)
    assert.equal((await send(examinerCorrections, examiner)).status, 404)
    assert.equal((await read(examinerCorrections, otherExaminer)).canSetItems, true)
    assert.equal((await upload(first)).status, 409)
    assert.equal((await send('/api/v1/student/theses/' + requestId, examStudent)).status, 404)
    assert.equal((await send('/api/v1/student/theses/' + requestId + '/versions', examStudent, { previous: '0', pdf })).status, 404)
    const duplicate = 'ก'.repeat(500)
    assert.equal((await json(examinerCorrections + '/items', otherExaminer, Array(20).fill(duplicate))).status, 400)
    assert.equal((await json(managerCorrections + '/items', manager, ['ก'], { 'X-CSRF-Token': '' })).status, 403)
    assert.equal((await json(examinerCorrections + '/items', otherExaminer, ['ปรับบทที่สอง', 'เพิ่มแหล่งอ้างอิง'])).status, 204)
    assert.equal((await json(managerCorrections + '/items', manager, ['แทนรายการเดิม'])).status, 409)
    const created = await Promise.all([upload(first), upload(first)])
    assert.deepEqual(created.map(({ status }) => status).sort(), [201, 409])
    assert.deepEqual((await read('/api/v1/advisor/exam-corrections', advisor)).requests.map((item) => item.requestId), [requestId])
    assert.deepEqual((await read('/api/v1/advisor/exam-corrections', otherAdvisor)).requests, [])
    const pending = await read(advisorCorrections, advisor)
    assert.equal(pending.versions[0].status, 'pending')
    assert.equal(Object.hasOwn(pending.versions[0], 'pdf'), false)
    const review = (version, checks, actor = advisor) =>
      json(advisorCorrections + `/versions/${version}/review`, actor, checks)
    const accepted = { itemNumber: 1, outcome: 'accepted' }
    const returned = { itemNumber: 2, outcome: 'changes_required', note: 'เพิ่มแหล่งอ้างอิงท้ายบท' }
    assert.equal((await review(1, [accepted, returned], otherAdvisor)).status, 404)
    assert.equal((await review(1, [accepted])).status, 400)
    assert.equal((await review(1, [accepted, accepted])).status, 400)
    assert.equal((await review(1, [accepted, { ...returned, note: '' }])).status, 400)
    assert.equal((await review(1, [accepted, returned])).status, 204)
    assert.equal((await upload(second)).status, 201)
    assert.equal((await review(1, [accepted, returned])).status, 409)
    assert.equal((await review(2, [accepted, { itemNumber: 2, outcome: 'accepted' }])).status, 204)
    assert.equal((await upload({ ...second, previous: '2' })).status, 409)
    const history = await read(studentCorrections, examStudent)
    assert.deepEqual(history.versions.map(({ version, status }) => [version, status]), [[2, 'accepted'], [1, 'changes_required']])
    assert.deepEqual(history.versions[1].checks[1], returned)
    assert.equal((await read(studentCorrections + '?before=2', examStudent)).versions[0].version, 1)
    const original = await send(advisorCorrections + '/versions/1/pdf', advisor)
    const revised = await send(managerCorrections + '/versions/2/pdf', manager)
    assert.match(revised.headers.get('content-disposition'), /^attachment/)
    assert.deepEqual(Buffer.from(await original.arrayBuffer()), pdf)
    assert.deepEqual(Buffer.from(await revised.arrayBuffer()), second.pdf)
    assert.equal((await send(advisorCorrections + '/versions/2/pdf', otherAdvisor)).status, 404)
    await assert.rejects(database.query('SELECT pdf FROM p32.exam_correction_versions'), { code: '42501' })
  })

  await context.test('TC12 records checklist and endorsement on the exact thesis PDF version', async () => {
    const studentPath = '/api/v1/student/theses/' + requestId
    const advisorPath = '/api/v1/advisor/theses/' + requestId
    const advisorQueue = '/api/v1/advisor/theses'
    const fetchJson = async (path, actor) => {
      const response = await send(path, actor)
      assert.equal(response.status, 200)
      return response.json()
    }
    const review = (version, items, actor = advisor, extraHeaders = {}) =>
      fetch(baseUrl + advisorPath + `/versions/${version}/review`, {
        method: 'POST',
        headers: {
          Origin: webOrigin, ...sessionHeaders(actor),
          'Content-Type': 'application/json', ...extraHeaders,
        },
        body: JSON.stringify({ items }),
      })
    const upload = (previous, input = pdf) => send(studentPath + '/versions', examStudent, { previous, pdf: input })
    assert.equal((await send(studentPath, student)).status, 404)
    assert.equal((await send(advisorPath, otherAdvisor)).status, 404)
    assert.deepEqual((await fetchJson(advisorQueue, advisor)).requests, [])
    const initial = await fetchJson(studentPath, examStudent)
    assert.equal(initial.checklist.length, 5)
    assert.deepEqual(initial.versions, [])
    const uploads = await Promise.all([upload('0'), upload('0')])
    assert.deepEqual(uploads.map((response) => response.status).sort(), [201, 409])
    assert.deepEqual((await fetchJson(advisorQueue, advisor)).requests.map((item) => item.requestId), [requestId])
    assert.deepEqual((await fetchJson(advisorQueue, otherAdvisor)).requests, [])
    const checks = initial.checklist.map(({ itemNumber }) => ({ itemNumber, outcome: 'passed', note: null }))
    const notApplicable = { ...checks[3], outcome: 'not_applicable', note: 'ไม่มีภาคผนวกสำหรับฉบับทดสอบ' }
    const changes = { ...checks[0], outcome: 'changes_required', note: 'อัปเดตสารบัญ' }
    assert.equal((await review(1, checks.slice(1))).status, 400)
    assert.equal((await review(1, [checks[1], ...checks.slice(1)])).status, 400)
    assert.equal((await review(1, checks.map((check) => ({ ...check, outcome: 'not_applicable', note: 'ทดสอบ' })))).status, 400)
    assert.equal((await review(1, [changes, ...checks.slice(1)], otherAdvisor)).status, 404)
    assert.equal((await review(1, checks, advisor, { 'X-CSRF-Token': '' })).status, 403)
    assert.equal((await review(1, [changes, ...checks.slice(1)])).status, 204)
    const newPdf = Buffer.from('%PDF-1.7\nThesis revision two\n%%EOF\n')
    assert.equal((await upload('1', newPdf)).status, 201)
    assert.equal((await review(1, checks)).status, 409)
    const pending = await fetchJson(studentPath, examStudent)
    const managerQueue = '/api/v1/course-manager/theses'
    assert.deepEqual((await fetchJson(managerQueue, manager)).requests, [])
    assert.equal((await send(managerQueue + '/' + requestId, manager)).status, 404)
    assert.equal((await send(managerQueue + '/' + requestId + '/versions/2/pdf', manager)).status, 404)
    assert.deepEqual(pending.versions.map(({ version, status }) => [version, status]), [[2, 'pending'], [1, 'changes_required']])
    assert.equal(pending.versions[0].checks, null)
    assert.equal(Object.hasOwn(pending.versions[0], 'pdf'), false)
    assert.equal(pending.versions[1].checks[0].note, changes.note)
    const reviews = await Promise.all([review(2, [...checks.slice(0, 3), notApplicable, checks[4]]), review(2, checks)])
    assert.deepEqual(reviews.map((response) => response.status).sort(), [204, 409])
    const final = await fetchJson(studentPath, examStudent)
    assert.equal(final.versions[0].status, 'endorsed')
    assert.equal(final.versions[0].checklistRevision, 'p32-dev-v1')
    assert.equal(typeof final.versions[0].reviewer, 'string')
    assert.ok(Number.isFinite(Date.parse(final.versions[0].reviewedAt)))
    assert.deepEqual((await fetchJson(studentPath + '?before=2', examStudent)).versions.map((v) => v.version), [1])
    const document = await send(advisorPath + '/versions/2/pdf', advisor)
    assert.match(document.headers.get('content-disposition'), /^attachment/)
    assert.deepEqual(Buffer.from(await document.arrayBuffer()), newPdf)
    assert.equal((await send(advisorPath + '/versions/2/pdf', otherAdvisor)).status, 404)
    assert.equal((await upload('2')).status, 409)
    await assert.rejects(database.query('SELECT pdf FROM p32.thesis_versions'), { code: '42501' })
  })

  await context.test('TC13 binds a course decision to an endorsed version and sends a revision back through the advisor', async () => {
    const studentPath = '/api/v1/student/theses/' + requestId
    const advisorPath = '/api/v1/advisor/theses/' + requestId
    const managerQueue = '/api/v1/course-manager/theses'
    const managerPath = managerQueue + '/' + requestId
    const fetchJson = async (path, actor) => {
      const response = await send(path, actor)
      assert.equal(response.status, 200)
      return response.json()
    }
    const post = (path, actor, body, extraHeaders = {}) => fetch(baseUrl + path, {
      method: 'POST',
      headers: {
        Origin: webOrigin, ...sessionHeaders(actor),
        'Content-Type': 'application/json', ...extraHeaders,
      },
      body: JSON.stringify(body),
    })
    const decide = (version, body, actor = manager, headers) =>
      post(managerPath + `/versions/${version}/binding-decision`, actor, body, headers)
    const approval = { outcome: 'approved' }
    assert.deepEqual((await fetchJson(managerQueue, manager)).requests.map((item) => item.requestId), [requestId])
    assert.deepEqual((await fetchJson(managerQueue, otherManager)).requests, [])
    assert.equal((await send(managerPath, otherManager)).status, 404)
    assert.equal((await send(managerPath + '/versions/1/pdf', manager)).status, 404)
    assert.equal((await send(managerPath + '/versions/2/pdf', manager)).status, 200)
    assert.equal((await send(managerPath + '/versions/2/pdf', otherManager)).status, 404)
    assert.equal((await decide(2, approval, otherManager)).status, 404)
    assert.equal((await decide(2, approval, examStudent)).status, 403)
    assert.equal((await decide(2, approval, manager, { Origin: 'https://other.example' })).status, 403)
    assert.equal((await decide(2, approval, manager, { 'X-CSRF-Token': '' })).status, 403)
    assert.equal((await decide(2, { outcome: 'changes_required' })).status, 400)
    assert.equal((await decide(1, approval)).status, 409)
    const returned = { outcome: 'changes_required', note: 'แก้ไขหน้าลงนาม' }
    assert.equal((await decide(2, returned)).status, 204)
    const newPdf = Buffer.from('%PDF-1.7\nThesis revision three\n%%EOF\n')
    const studentCopy = await fetchJson(studentPath, examStudent)
    assert.equal(studentCopy.versions[0].bindingDecision.note, returned.note)
    assert.equal((await send(studentPath + '/versions', examStudent, { previous: '2', pdf: newPdf })).status, 201)
    assert.deepEqual((await fetchJson(managerPath, manager)).versions.map(({ version }) => version), [2])
    assert.equal((await decide(3, approval)).status, 409)
    assert.equal((await decide(2, approval)).status, 409)
    assert.equal((await send(managerPath + '/versions/3/pdf', manager)).status, 404)
    const items = studentCopy.checklist.map(({ itemNumber }) => ({ itemNumber, outcome: 'passed' }))
    assert.equal((await post(advisorPath + '/versions/3/review', advisor, { items })).status, 204)
    const document = await send(managerPath + '/versions/3/pdf', manager)
    assert.deepEqual(Buffer.from(await document.arrayBuffer()), newPdf)
    const decisions = await Promise.all([decide(3, approval), decide(3, approval)])
    assert.deepEqual(decisions.map(({ status }) => status).sort(), [204, 409])
    const final = (await fetchJson(studentPath, examStudent)).versions[0]
    assert.equal(final.version, 3)
    assert.equal(final.bindingDecision.outcome, 'approved')
    assert.ok(Number.isFinite(Date.parse(final.bindingDecision.decidedAt)))
    assert.equal((await send(studentPath + '/versions', examStudent, { previous: '3', pdf: newPdf })).status, 409)
    await assert.rejects(database.query('SELECT * FROM p32.thesis_binding_decisions'), { code: '42501' })
  })

  await context.test('TC14 records special cases and evidence with a revocable project delegation', async () => {
    const base = '/api/v1/special-cases'
    const projectPath = base + '/projects/' + project
    const caseId = id(1401)
    const casePath = base + '/' + caseId
    const headers = (actor) => ({ ...sessionHeaders(actor), Origin: webOrigin })
    const assign = (username, actor = manager) => fetch(baseUrl + projectPath + '/recorder', {
      method: 'PUT', headers: { ...headers(actor), 'Content-Type': 'application/json' }, body: JSON.stringify({ username }),
    })
    const list = async (actor, path = projectPath) => {
      const response = await send(path, actor)
      assert.equal(response.status, 200)
      return response.json()
    }
    const evidence = Buffer.from('%PDF-1.7\nFR14 result evidence\n%%EOF\n')
    const draft = { caseId, kind: 'topic_change', reason: 'ปรับขอบเขตตามคำขอ', pdf }
    const resolution = { outcome: 'approved', authority: 'คณะกรรมการหลักสูตร', note: 'ตามบันทึกผลประชุม', pdf: evidence }
    const getOriginal = async () => {
      const response = await send('/api/v1/student/exam-requests/projects/' + project, examStudent)
      assert.equal(response.status, 200)
      return (await response.json()).requests
    }
    const original = await getOriginal()
    assert.equal((await send(projectPath, examStudent)).status, 403)
    assert.equal((await send(projectPath, otherManager)).status, 404)
    assert.equal((await send(projectPath, advisor)).status, 404)
    assert.equal((await assign(examStudent)).status, 400)
    assert.equal((await assign(advisor, otherManager)).status, 404)
    const menu = async (actor) => (await list(actor, '/api/v1/report-menu')).items
    assert.ok((await menu(manager)).includes('special-cases'))
    assert.ok(!(await menu(advisor)).includes('special-cases'))
    assert.equal((await assign(advisor)).status, 204)
    assert.ok((await menu(advisor)).includes('special-cases'))
    assert.ok(!(await menu(examStudent)).includes('special-cases'))
    const scopedProjects = await list(advisor, base + '/projects')
    assert.deepEqual(scopedProjects.projects.map(({ projectId, canDelegate }) => [projectId, canDelegate]), [[project, false]])
    assert.equal((await list(manager)).recorder, advisor)
    assert.equal((await assign(examiner, advisor)).status, 403)
    assert.equal((await send(projectPath, advisor, { ...draft, kind: 'unsupported' })).status, 400)
    assert.equal((await send(projectPath, advisor, draft, { Origin: 'https://other.example' })).status, 403)
    assert.equal((await send(projectPath, advisor, draft, { 'X-CSRF-Token': '' })).status, 403)
    const creates = await Promise.all([send(projectPath, advisor, draft), send(projectPath, advisor, draft)])
    assert.deepEqual(creates.map(({ status }) => status).sort(), [200, 201])
    assert.equal((await send(projectPath, advisor, { ...draft, reason: 'เปลี่ยนเหตุผล' })).status, 409)
    assert.equal((await send(projectPath, manager, draft)).status, 409)
    const pending = await list(advisor)
    assert.equal(pending.cases.length, 1)
    assert.equal(pending.cases[0].decision, null)
    assert.equal(Object.hasOwn(pending.cases[0], 'evidence'), false)
    assert.equal((await send(casePath + '/pdf/decision', advisor)).status, 404)
    const attached = await send(casePath + '/pdf/case', advisor)
    assert.equal(attached.status, 200)
    assert.match(attached.headers.get('content-disposition'), /^attachment/)
    assert.deepEqual(Buffer.from(await attached.arrayBuffer()), pdf)
    assert.equal((await send(casePath + '/pdf/case', otherManager)).status, 404)
    assert.equal((await send(casePath + '/decision', advisor, { ...resolution, authority: '' })).status, 400)
    const decisions = await Promise.all([
      send(casePath + '/decision', advisor, resolution), send(casePath + '/decision', manager, resolution),
    ])
    assert.deepEqual(decisions.map(({ status }) => status).sort(), [204, 409])
    const saved = (await list(manager)).cases[0]
    assert.equal(saved.decision.authority, resolution.authority)
    assert.equal(saved.decision.outcome, 'approved')
    assert.ok(Number.isFinite(Date.parse(saved.decision.recordedAt)))
    assert.deepEqual(Buffer.from(await (await send(casePath + '/pdf/decision', manager)).arrayBuffer()), evidence)
    assert.deepEqual(await getOriginal(), original)
    assert.equal((await assign(null)).status, 204)
    assert.ok(!(await menu(advisor)).includes('special-cases'))
    assert.deepEqual((await list(advisor, base + '/projects')).projects, [])
    assert.equal((await send(casePath + '/pdf/decision', advisor)).status, 404)
    assert.equal((await send(projectPath, advisor, { ...draft, caseId: id(1402) })).status, 404)
    await assert.rejects(database.query('SELECT * FROM p32.special_case_decisions'), { code: '42501' })
  })
})

test('TC15 keeps portfolio content private and persists separate sharing preferences', async () => {
  const project = id(31)
  await database.exec('SET ROLE p32_migrator')
  try {
    const offering = id(32)
    await database.query("INSERT INTO p32.course_offerings VALUES ($1, 'PORTFOLIO-FIXTURE', 2569, '2')", [offering])
    await database.query('INSERT INTO p32.projects VALUES ($1, $2, $3)', [project, offering, 'TC15'])
    await database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'student')",
      [project, student, otherStudent])
    // กติกาความยินยอมมีชุดตรวจของตัวเอง ข้อนี้ถือว่าเจ้าของยินยอมแชร์แล้ว
    await grantConsents(database, student)
  } finally {
    await database.exec('SET ROLE p32_app')
  }

  const target = '/api/v1/student/portfolio/projects/' + project
  const request = (path, actor, body, headers = {}) => fetch(baseUrl + path, {
    method: body === undefined ? 'GET' : 'PUT',
    headers: { Origin: webOrigin, ...sessionHeaders(actor), 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const get = async (actor) => {
    const response = await request(target, actor)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    return (await response.json()).draft
  }
  const menu = async (actor) => (await (await request('/api/v1/report-menu', actor)).json()).items
  assert.ok((await menu(student)).includes('student-portfolio'))
  assert.ok(!(await menu(advisor)).includes('student-portfolio'))
  assert.equal((await request(target, null)).status, 401)
  assert.equal((await request(target, advisor)).status, 403)
  assert.equal((await request(target, examStudent)).status, 404)
  assert.equal(await get(student), null)

  const draft = { revision: 0, title: 'ระบบจัดการโครงงาน', summary: 'สรุปผลงาน', contribution: 'พัฒนา API',
    skills: ['SQL', 'TypeScript'], collaborators: 'ทีมพัฒนา' }
  for (const input of [{ ...draft, ownerId: otherStudent }, { ...draft, published: true }, { ...draft, skills: ['SQL', 'sql'] },
    { ...draft, title: '📚'.repeat(201) }, { ...draft, skills: [] }]) {
    assert.equal((await request(target, student, input)).status, 400)
  }
  assert.equal((await request(target, student, draft, { 'X-CSRF-Token': '' })).status, 403)
  assert.equal((await request(target, student, draft, { Origin: 'https://other.example' })).status, 403)
  assert.equal((await request(target, examStudent, draft)).status, 404)
  const creates = await Promise.all([request(target, student, draft), request(target, student, draft)])
  assert.deepEqual(creates.map(({ status }) => status).sort(), [204, 409])
  const saved = await get(student)
  assert.equal(saved.revision, 1)
  assert.equal(saved.title, draft.title)
  assert.ok(Number.isFinite(Date.parse(saved.updatedAt)))
  assert.equal(await get(otherStudent), null)
  assert.equal((await request(target, otherStudent, { ...draft, contribution: 'ออกแบบหน้าเว็บ' })).status, 204)
  assert.equal((await get(student)).contribution, 'พัฒนา API')

  const update = (title) => request(target, student, { ...draft, title, revision: 1 })
  const updates = await Promise.all([update('ฉบับ A'), update('ฉบับ B')])
  assert.deepEqual(updates.map(({ status }) => status).sort(), [204, 409])
  assert.equal((await get(student)).revision, 2)
  assert.equal((await get(otherStudent)).revision, 1)

  const projectsPath = '/api/v1/student/portfolio/projects'
  const preview = projectsPath + '?view=preview'
  const read = async (path, actor) => {
    const response = await request(path, actor)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    return (await response.json()).projects
  }
  const select = (actor, revision, showInPreview, headers) =>
    request(target + '/preview-selection', actor, { revision, showInPreview }, headers)
  assert.deepEqual(await read(preview, student), [])
  assert.equal((await read(projectsPath, otherStudent)).find(({ projectId }) => projectId === project).draft.showInPreview, false)
  assert.equal((await select(examStudent, 2, true)).status, 404)
  assert.equal((await select(student, 2, 'true')).status, 400)
  assert.equal((await select(student, 2, true, { 'X-CSRF-Token': '' })).status, 403)
  assert.equal((await select(student, 2, true)).status, 204)
  assert.equal((await select(student, 2, false)).status, 409)
  assert.equal((await update('ฉบับเก่า')).status, 409)
  const selected = await read(preview, student)
  assert.deepEqual(selected.map(({ projectId, draft }) => [projectId, draft.revision, draft.showInPreview, draft.skills]),
    [[project, 3, true, ['SQL', 'TypeScript']]])
  assert.deepEqual(await read(preview, otherStudent), [])
  assert.equal((await request(preview, advisor)).status, 403)
  assert.equal((await select(student, 3, false)).status, 204)
  assert.deepEqual(await read(preview, student), [])
  assert.equal((await select(student, 4, true)).status, 204)
  assert.equal((await request(target, student, { ...draft, revision: 5 })).status, 204)
  assert.equal((await read(preview, student))[0].draft.showInPreview, true)

  const attachmentPath = target + '/attachment'
  const download = (actor) => request(attachmentPath, actor)
  const attach = (actor, revision, { content = pdf, rights = 'true', headers = {} } = {}) => {
    const body = new FormData()
    body.set('revision', String(revision))
    if (rights !== null) body.set('rightsConfirmed', rights)
    body.set('pdf', new Blob([content], { type: 'application/pdf' }), 'work.pdf')
    return fetch(baseUrl + attachmentPath, {
      method: 'PUT', headers: { Origin: webOrigin, ...sessionHeaders(actor), ...headers }, body,
    })
  }
  const remove = (actor, revision, headers = {}) => fetch(baseUrl + attachmentPath, {
    method: 'DELETE',
    headers: { Origin: webOrigin, ...sessionHeaders(actor), 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ revision }),
  })

  const sharing = (actor, revision, shareWork, shareFile, headers) =>
    request(target + '/sharing', actor, { revision, shareWork, shareFile }, headers)
  const selection = async (actor) => {
    const { shareWork, shareFile } = await get(actor)
    return [shareWork, shareFile]
  }

  assert.deepEqual(await selection(student), [false, false])
  assert.equal((await sharing(student, 6, true, true)).status, 400)
  assert.equal((await sharing(student, 6, false, true)).status, 400)
  assert.equal((await sharing(student, 6, 'true', false)).status, 400)
  assert.equal((await sharing(student, 6, true, false, { 'X-CSRF-Token': '' })).status, 403)
  assert.equal((await sharing(student, 6, true, false, { Origin: 'https://other.example' })).status, 403)
  assert.equal((await sharing(examStudent, 6, true, false)).status, 404)
  assert.equal((await get(student)).hasAttachment, false)
  assert.equal((await download(student)).status, 404)
  assert.equal((await attach(student, 6, { rights: null })).status, 400)
  assert.equal((await attach(student, 6, { rights: 'false' })).status, 400)
  assert.equal((await attach(student, 6, { content: Buffer.from('invalid file') })).status, 400)
  assert.equal((await attach(student, 6, { content: Buffer.concat([pdf, Buffer.alloc(5 * 1024 * 1024)]) })).status, 413)
  assert.equal((await attach(student, 6, { headers: { Origin: 'https://other.example' } })).status, 403)
  assert.equal((await attach(student, 6, { headers: { 'X-CSRF-Token': '' } })).status, 403)
  assert.equal((await attach(examStudent, 6)).status, 404)

  const uploads = await Promise.all([attach(student, 6), attach(student, 6)])
  assert.deepEqual(uploads.map(({ status }) => status).sort(), [204, 409])
  assert.equal((await get(student)).revision, 7)
  assert.equal((await get(student)).hasAttachment, true)
  assert.equal((await get(student)).showInPreview, true)
  assert.equal((await get(otherStudent)).hasAttachment, false)
  assert.equal((await download(null)).status, 401)
  assert.equal((await download(advisor)).status, 403)
  assert.equal((await download(otherStudent)).status, 404)
  assert.equal((await remove(otherStudent, 1)).status, 204)
  assert.equal((await get(otherStudent)).revision, 1)
  const originalFile = await download(student)
  assert.equal(originalFile.status, 200)
  assert.match(originalFile.headers.get('content-disposition'), /^attachment;/)
  assert.deepEqual(await readCheckedPrivateFile(originalFile), pdf)
  assert.equal((await sharing(student, 7, true, false)).status, 204)
  assert.deepEqual(await selection(student), [true, false])
  assert.equal((await get(student)).showInPreview, true)
  assert.equal((await sharing(student, 7, true, true)).status, 409)
  assert.equal((await sharing(student, 8, true, true)).status, 204)
  assert.deepEqual(await selection(student), [true, true])
  assert.deepEqual(await selection(otherStudent), [false, false])
  assert.equal((await download(otherStudent)).status, 404)

  assert.equal((await attach(student, 9, { content: signedPdf })).status, 204)
  assert.deepEqual(await selection(student), [true, false])
  assert.deepEqual(await readCheckedPrivateFile(await download(student)), signedPdf)
  assert.equal((await sharing(student, 10, true, true)).status, 204)
  assert.equal((await sharing(student, 11, false, false)).status, 204)
  assert.deepEqual(await selection(student), [false, false])
  assert.equal((await sharing(student, 12, true, false)).status, 204)
  assert.deepEqual(await selection(student), [true, false])
  assert.equal((await remove(student, 12)).status, 409)
  assert.equal((await remove(student, 13, { 'X-CSRF-Token': '' })).status, 403)
  assert.equal((await remove(student, 13)).status, 204)
  assert.equal((await download(student)).status, 404)
  assert.equal((await get(student)).hasAttachment, false)
  assert.deepEqual(await selection(student), [true, false])
  assert.equal((await attach(student, 14)).status, 204)
  assert.equal((await sharing(student, 15, true, true)).status, 204)
  await assert.rejects(database.query('SELECT * FROM p32.portfolio_drafts'), { code: '42501' })
  await assert.rejects(database.query('SELECT * FROM p32.portfolio_attachments'), { code: '42501' })
  await assert.rejects(database.query('SELECT * FROM p32.portfolio_revision_audit'), { code: '42501' })
  await database.exec('RESET ROLE')
  try {
    const { rows } = await database.query(
      `SELECT owner_id, revision, recorded_at, content_changed, show_in_preview, share_work, share_file,
        encode(attachment_sha256, 'hex') AS digest, attachment_bytes, attachment_confirmed_at
        FROM p32.portfolio_revision_audit WHERE project_id = $1 ORDER BY owner_id, revision`,
      [project],
    )
    const own = rows.filter((row) => row.owner_id === student)
    assert.deepEqual(own.map((row) => row.revision), Array.from({ length: 16 }, (_, index) => index + 1))
    assert.deepEqual(rows.filter((row) => row.owner_id === otherStudent).map((row) => row.revision), [1])
    assert.ok(own.every(({ recorded_at }) => Number.isFinite(Date.parse(recorded_at))))
    assert.equal(own[1].content_changed, true)
    assert.equal(own[2].content_changed, false)
    assert.equal(own[2].show_in_preview, true)
    assert.equal(own[6].attachment_bytes, pdf.length)
    assert.equal(own[6].digest, createHash('sha256').update(pdf).digest('hex'))
    assert.ok(own[6].attachment_confirmed_at)
    assert.equal(own[8].share_file, true)
    assert.equal(own[9].share_file, false)
    assert.equal(own[9].digest, createHash('sha256').update(signedPdf).digest('hex'))
    assert.equal(own[11].share_work, false)
    assert.equal(own[13].digest, null)
    assert.equal(own[13].attachment_bytes, null)
    assert.equal(own[13].attachment_confirmed_at, null)
  } finally {
    await database.exec('SET ROLE p32_app')
  }
  await database.exec('RESET ROLE')
  try {
    await database.query("DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2 AND relationship = 'student'",
      [project, student])
  } finally {
    await database.exec('SET ROLE p32_app')
  }
  assert.equal((await request(target, student)).status, 404)
  assert.deepEqual(await read(preview, student), [])
  assert.equal((await select(student, 16, true)).status, 404)
  assert.equal((await request(target, student, { ...draft, revision: 16 })).status, 404)
  assert.equal((await download(student)).status, 404)
  assert.equal((await remove(student, 16)).status, 404)
  assert.equal((await sharing(student, 16, false, false)).status, 404)
  assert.equal((await get(otherStudent)).revision, 1)

  await database.exec('SET ROLE p32_migrator')
  try {
    // Leave a historical attachment in the backup after access has been revoked.
    await database.query('DELETE FROM p32.project_participants WHERE project_id = $1', [project])
  } finally {
    await database.exec('SET ROLE p32_app')
  }
})

test('scopes course offerings and protects announcement writes by assignment, origin and CSRF', async () => {
  const offeringId = id(11)
  const path = `/${offeringId}/announcements`
  const list = await courseRequest('', { actor: student })
  assert.equal(list.status, 200)
  assert.equal(list.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await list.json(), {
    offerings: [{ offeringId, courseCode: 'PROJECT', academicYear: 2569, termCode: '1', canManage: false }],
    nextCursor: null,
  })
  const after = await courseRequest(`?after=${offeringId}`, { actor: student })
  assert.deepEqual(await after.json(), { offerings: [], nextCursor: null })
  assert.equal((await courseRequest('?after=bad')).status, 400)
  assert.equal((await courseRequest(path, { actor: '' })).status, 401)
  assert.equal((await courseRequest(path, { actor: otherManager })).status, 404)

  const body = { title: 'ประกาศรายวิชา', content: 'แจ้งให้นักศึกษาเตรียมส่งรายงาน' }
  for (const [changes, expected] of [
    [{ actor: student }, 403],
    [{ actor: otherManager }, 404],
    [{ headers: { Origin: 'https://untrusted.example' } }, 403],
    [{ headers: { 'X-CSRF-Token': '' } }, 403],
    [{ body: { ...body, canManage: true } }, 400],
    [{ body: { ...body, content: '📚'.repeat(3001) } }, 400],
  ]) {
    assert.equal((await courseRequest(path, { method: 'POST', body, ...changes })).status, expected)
  }
  assert.deepEqual(await (await courseRequest(path)).json(), { canManage: true, announcements: [], nextCursor: null })
  await assert.rejects(database.query('SELECT * FROM p32.course_announcement_revisions'), { code: '42501' })
  await assert.rejects(database.query('SELECT * FROM p32.course_content_scope($1, NULL)', [manager]), { code: '42501' })
})

test('TC02 publishes, edits and archives a scoped announcement without losing the audit history', async () => {
  const path = `/${id(11)}/announcements`
  const original = { title: 'กำหนดส่งงาน', content: 'แจ้งกำหนดส่งฉบับแรก' }
  const created = await courseRequest(path, { method: 'POST', body: original })
  assert.equal(created.status, 201)
  const { announcementId, revision } = await created.json()
  assert.equal(revision, 1)
  for (const actor of [student, advisor]) {
    const page = await (await courseRequest(path, { actor })).json()
    assert.equal(page.canManage, false)
    assert.equal(page.announcements[0].content, original.content)
    assert.equal(Object.hasOwn(page.announcements[0], 'actorUserId'), false)
  }

  const target = `${path}/${announcementId}`
  const revised = { ...original, content: 'ปรับรายละเอียดสำหรับนักศึกษา', revision: 1 }
  const results = await Promise.all([
    courseRequest(target, { method: 'PUT', body: revised }),
    courseRequest(target, { method: 'PUT', body: revised }),
  ])
  assert.deepEqual(results.map((response) => response.status).sort(), [200, 409])
  assert.equal((await (await courseRequest(path, { actor: student })).json()).announcements[0].revision, 2)

  const archived = await courseRequest(`${target}/archive`, { method: 'POST', body: { revision: 2 } })
  assert.equal(archived.status, 200)
  assert.equal((await archived.json()).revision, 3)
  assert.deepEqual((await (await courseRequest(path, { actor: student })).json()).announcements, [])
  assert.equal((await (await courseRequest(path)).json()).announcements[0].archived, true)
  assert.equal((await courseRequest(target, { method: 'PUT', body: { ...revised, revision: 3 } })).status, 409)

  await database.exec('RESET ROLE')
  try {
    const history = await database.query(
      'SELECT revision, action, content, actor_user_id FROM p32.course_announcement_revisions WHERE announcement_id = $1 ORDER BY revision',
      [announcementId],
    )
    assert.deepEqual(history.rows.map((entry) => [entry.revision, entry.action, entry.content, entry.actor_user_id]), [
      [1, 'publish', original.content, manager],
      [2, 'edit', revised.content, manager],
      [3, 'archive', revised.content, manager],
    ])
  } finally {
    await database.exec('SET ROLE p32_app')
  }
})

test('validates, serves and retains announcement images only for the current scoped revision', async () => {
  const path = `/${id(11)}/announcements`
  const png = await sharp({ create: { width: 12, height: 8, channels: 3, background: '#172e48' } }).png().toBuffer()
  function upload({ bytes = png, actor = manager, imageAlt = 'โปสเตอร์แจ้งส่งงาน' } = {}) {
    const form = new FormData()
    form.set('title', 'ประกาศพร้อมรูป')
    form.set('content', 'กำหนดส่งฉบับร่าง')
    form.set('imageAlt', imageAlt)
    form.set('image', new Blob([bytes], { type: 'image/png' }), 'poster.png')
    return fetch(baseUrl + '/api/v1/courses' + path, {
      method: 'POST', body: form,
      headers: { Origin: webOrigin, ...sessionHeaders(actor) },
    })
  }
  assert.equal((await upload({ bytes: Buffer.from('<svg/>') })).status, 400)
  assert.equal((await upload({ imageAlt: '   ' })).status, 400)
  assert.equal((await upload({ actor: student })).status, 403)
  assert.equal((await upload({ actor: otherManager })).status, 404)
  const created = await upload()
  assert.equal(created.status, 201)
  const { announcementId } = await created.json()
  const itemPath = path + '/' + announcementId
  const fetchImage = (revision, actor = student) => courseRequest(itemPath + '/image/' + revision, { actor })
  const visible = await (await courseRequest(path, { actor: student })).json()
  assert.equal(visible.announcements.find((row) => row.announcementId === announcementId)?.imageAlt, 'โปสเตอร์แจ้งส่งงาน')
  const image = await fetchImage(1)
  assert.equal(image.status, 200)
  assert.equal(image.headers.get('content-type'), 'image/webp')
  assert.equal(image.headers.get('x-content-type-options'), 'nosniff')
  const checkedImage = image.clone()
  assert.ok((await readCheckedPrivateFile(checkedImage)).length > 0)
  assert.equal((await sharp(Buffer.from(await image.arrayBuffer())).metadata()).format, 'webp')
  assert.equal((await fetchImage(1, otherManager)).status, 404)

  const edit = { title: 'หัวข้อใหม่', content: 'ปรับข้อความ', revision: 1 }
  assert.equal((await courseRequest(itemPath, { method: 'PUT', body: edit })).status, 200)
  assert.equal((await fetchImage(1)).status, 404)
  assert.equal((await fetchImage(2)).status, 200)
  assert.equal((await courseRequest(itemPath, { method: 'PUT', body: { ...edit, revision: 2, removeImage: true } })).status, 200)
  assert.equal((await fetchImage(3)).status, 404)
  const withoutImage = await (await courseRequest(path, { actor: student })).json()
  assert.equal(withoutImage.announcements.find((row) => row.announcementId === announcementId)?.imageAlt, undefined)

  const second = await upload()
  assert.equal(second.status, 201)
  const secondPath = path + '/' + (await second.json()).announcementId
  assert.equal((await courseRequest(secondPath + '/archive', { method: 'POST', body: { revision: 1 } })).status, 200)
  assert.equal((await courseRequest(secondPath + '/image/2', { actor: student })).status, 404)
  assert.equal((await courseRequest(secondPath + '/image/2')).status, 200)
})

test('validates dates and allows only assigned managers to write the course schedule', async () => {
  const path = `/${id(11)}/schedule`
  const deadline = { kind: 'deadline', title: 'ส่งรายงาน', startsOn: '2099-06-10' }
  for (const [options, status] of [
    [{ actor: '' }, 401],
    [{ actor: student }, 403],
    [{ actor: otherManager }, 404],
    [{ headers: { 'X-CSRF-Token': '' } }, 403],
    [{ headers: { Origin: 'https://untrusted.example' } }, 403],
    [{ body: { ...deadline, startsOn: '2099-02-29' } }, 400],
    [{ body: { ...deadline, endsOn: '2099-06-12' } }, 400],
    [{ body: { ...deadline, kind: 'event', endsOn: '2099-06-09' } }, 400],
    [{ body: { ...deadline, revision: 1 } }, 400],
  ]) {
    assert.equal((await courseRequest(path, { method: 'POST', body: deadline, ...options })).status, status)
  }
  assert.equal((await courseRequest(path, { actor: otherManager })).status, 404)
  assert.equal((await courseRequest(path + '?view=all&view=upcoming')).status, 400)
  assert.equal((await courseRequest(path + '/month?month=2099-02&day=2099-03-01')).status, 400)
  assert.equal((await courseRequest(path + '/month?month=2099-02', { actor: otherManager })).status, 404)
  assert.deepEqual((await (await courseRequest(path, { actor: student })).json()).events, [])
  await assert.rejects(database.query('SELECT * FROM p32.course_schedule_events'), { code: '42501' })
  await assert.rejects(database.query('SELECT * FROM p32.course_schedule_revisions'), { code: '42501' })
})

test('TC02 shows active Bangkok-date events and records edit and cancellation history', async () => {
  const path = `/${id(11)}/schedule`
  const { today } = await (await courseRequest(path)).json()
  const shift = (days) => new Date(Date.parse(today + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10)
  const create = async (body) => {
    const response = await courseRequest(path, { method: 'POST', body })
    assert.equal(response.status, 201)
    return response.json()
  }
  await create({ kind: 'deadline', title: 'กำหนดส่งที่ผ่านแล้ว', startsOn: shift(-2) })
  const ongoing = await create({ kind: 'event', title: 'กิจกรรมที่กำลังดำเนินอยู่', startsOn: shift(-1), endsOn: shift(1) })
  await create({ kind: 'deadline', title: 'ส่งวันนี้', startsOn: today })
  const deadline = await create({ kind: 'deadline', title: 'ส่งรายงาน', startsOn: shift(3) })
  const calendarResponse = await courseRequest(path + '/month?month=' + today.slice(0, 7) + '&day=' + today, { actor: student })
  assert.equal(calendarResponse.status, 200)
  const calendar = await calendarResponse.json()
  assert.equal(calendar.days.find(({ date }) => date === today)?.count, 2)
  assert.deepEqual(calendar.events.map(({ title }) => title).sort(), ['กิจกรรมที่กำลังดำเนินอยู่', 'ส่งวันนี้'].sort())

  const initial = await (await courseRequest(path, { actor: advisor })).json()
  assert.equal(initial.canManage, false)
  assert.deepEqual(initial.events.map(({ title }) => title), ['กิจกรรมที่กำลังดำเนินอยู่', 'ส่งวันนี้', 'ส่งรายงาน'])
  const cursor = await (await courseRequest(path + '?after=' + ongoing.eventId, { actor: student })).json()
  assert.deepEqual(cursor.events.map(({ title }) => title), ['ส่งวันนี้', 'ส่งรายงาน'])
  const all = await (await courseRequest(path + '?view=all', { actor: student })).json()
  assert.equal(all.events[0].title, 'กำหนดส่งที่ผ่านแล้ว')

  const target = path + '/' + deadline.eventId
  const body = { revision: 1, kind: 'deadline', title: 'เลื่อนกำหนดส่ง', startsOn: shift(4) }
  const edits = await Promise.all([
    courseRequest(target, { method: 'PUT', body }), courseRequest(target, { method: 'PUT', body }),
  ])
  assert.deepEqual(edits.map(({ status }) => status).sort(), [200, 409])
  const cancelled = await courseRequest(target + '/cancel', { method: 'POST', body: { revision: 2 } })
  assert.equal(cancelled.status, 200)
  assert.equal((await cancelled.json()).revision, 3)
  const reader = await (await courseRequest(path + '?view=all', { actor: student })).json()
  assert.ok(!reader.events.some((item) => item.eventId === deadline.eventId))
  const managerPage = await (await courseRequest(path + '?view=all')).json()
  assert.equal(managerPage.events.find((item) => item.eventId === deadline.eventId)?.cancelled, true)
  assert.equal((await courseRequest(target + '/cancel', { method: 'POST', body: { revision: 3 } })).status, 409)

  await database.exec('RESET ROLE')
  try {
    const history = await database.query(
      'SELECT snapshot FROM p32.course_schedule_revisions WHERE event_id = $1 ORDER BY revision',
      [deadline.eventId],
    )
    assert.deepEqual(history.rows.map(({ snapshot }) => [snapshot.revision, snapshot.title, snapshot.cancelled, snapshot.changed_by]), [
      [1, 'ส่งรายงาน', false, manager], [2, 'เลื่อนกำหนดส่ง', false, manager], [3, 'เลื่อนกำหนดส่ง', true, manager],
    ])
  } finally {
    await database.exec('SET ROLE p32_app')
  }
})

test('lists only project memberships of the current student and applies the cursor', async () => {
  const requestProjects = (actor, query = '') => fetch(`${baseUrl}/api/v1/projects${query}`, {
    headers: { ...sessionHeaders(actor) },
  })
  const response = await requestProjects(student)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  assert.deepEqual(await response.json(), {
    projects: [{
      projectId: groupA, groupLabel: 'A', courseCode: 'PROJECT', academicYear: 2569, termCode: '1',
    }],
    nextCursor: null,
  })
  const other = await requestProjects(otherStudent)
  assert.deepEqual((await other.json()).projects.map((project) => project.projectId), [groupB])
  const after = await requestProjects(student, `?after=${groupA}`)
  assert.deepEqual(await after.json(), { projects: [], nextCursor: null })
  const invalid = await requestProjects(student, '?after=bad')
  assert.equal(invalid.status, 400)
  assert.equal((await invalid.json()).code, 'INVALID_REPORT_CURSOR')
  const forbidden = await requestProjects(advisor)
  assert.equal(forbidden.status, 403)
  assert.equal((await forbidden.json()).code, 'FORBIDDEN')
})

test('requires origin, a student session and CSRF before accepting a report', async () => {
  await assertFailure({ headers: { Origin: 'http://example.test' } }, 403, 'ORIGIN_NOT_ALLOWED')
  await assertFailure({ actor: '' }, 401, 'AUTH_REQUIRED')
  await assertFailure({ actor: manager }, 403, 'FORBIDDEN')
  await assertFailure({ headers: { 'X-CSRF-Token': 'b'.repeat(43) } }, 403, 'CSRF_INVALID')
})

test('AC-CFR-03 validates the project identifier and bounded PDF body', async () => {
  await assertFailure({ project: 'bad-id' }, 400, 'INVALID_PROJECT_ID')
  await assertFailure({ headers: { 'Content-Type': 'text/plain' } }, 415, 'UNSUPPORTED_MEDIA_TYPE')
  await assertFailure({ body: Buffer.from('not a PDF') }, 400, 'INVALID_REPORT_PDF')
  await assertFailure({ body: Buffer.alloc(5 * 1024 * 1024 + 1) }, 413, 'PAYLOAD_TOO_LARGE')
})

test('rejects nonmembers and returns a conflict for a project without an eligible advisor', async () => {
  await assertFailure({ actor: otherStudent }, 403, 'FORBIDDEN')
  await assertFailure({ project: id(99) }, 403, 'FORBIDDEN')
  await assertFailure({ project: groupB, actor: otherStudent }, 409, 'REPORT_ADVISOR_UNAVAILABLE')
  await database.exec('RESET ROLE')
  try {
    assert.equal((await database.query('SELECT count(*)::int AS count FROM p32.report_rounds')).rows[0].count, 0)
  } finally {
    await database.exec('SET ROLE p32_app')
  }
})

test('creates one private version under concurrent requests and never returns the PDF or a review', async () => {
  const responses = await Promise.all([submit(), submit()])
  assert.deepEqual(responses.map(({ status }) => status).sort(), [201, 409])
  const success = responses.find(({ status }) => status === 201)
  assert.deepEqual(await success.json(), {
    projectId: groupA, roundNumber: 1, versionNumber: 1, status: 'awaiting_advisor',
  })
  assert.equal((await responses.find(({ status }) => status === 409).json()).code, 'REPORT_ALREADY_SUBMITTED')
  await assert.rejects(database.query('SELECT document_pdf FROM p32.report_versions'), { code: '42501' })
  await assert.rejects(database.exec('DELETE FROM p32.report_versions'), { code: '42501' })
  await database.exec('RESET ROLE')
  try {
    const { rows } = await database.query('SELECT submitted_by, document_pdf FROM p32.report_versions')
    assert.equal(rows.length, 1)
    assert.equal(rows[0].submitted_by, student)
    assert.deepEqual(Buffer.from(rows[0].document_pdf), pdf)
    assert.equal((await database.query('SELECT count(*)::int AS count FROM p32.report_reviews')).rows[0].count, 0)
    await assert.rejects(
      database.transaction((transaction) => executeMigration(dropReportWorkflow, transaction)),
      /Refusing to drop non-empty report workflow tables/,
    )
    assert.equal((await database.query('SELECT count(*)::int AS count FROM p32.report_versions')).rows[0].count, 1)
  } finally {
    await database.exec('SET ROLE p32_app')
  }
})

function advisorRequest(path = '', { actor = advisor, method = 'GET', body, headers = {} } = {}) {
  return fetch(`${baseUrl}/api/v1/advisor/reports${path}`, {
    method,
    headers: {
      Origin: webOrigin,
      ...sessionHeaders(actor),
      'Content-Type': 'application/json',
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

test('only the assigned advisor can see and download the latest pending report', async () => {
  const path = `/${groupA}/report-rounds/1/versions/1`
  const denied = await advisorRequest(`${path}/pdf`, { actor: manager })
  assert.equal(denied.status, 403)
  assert.equal((await denied.json()).code, 'FORBIDDEN')

  const outsideQueue = await advisorRequest('', { actor: otherAdvisor })
  assert.deepEqual(await outsideQueue.json(), { reports: [], nextCursor: null })
  const outsideDownload = await advisorRequest(`${path}/pdf`, { actor: otherAdvisor })
  assert.equal(outsideDownload.status, 404)
  assert.equal((await outsideDownload.json()).code, 'REPORT_NOT_FOUND')

  const queue = await advisorRequest()
  assert.equal(queue.status, 200)
  assert.equal(queue.headers.get('Cache-Control'), 'no-store')
  const { reports, nextCursor } = await queue.json()
  assert.equal(nextCursor, null)
  assert.equal(reports.length, 1)
  assert.ok(Number.isFinite(Date.parse(reports[0].submittedAt)))
  const { submittedAt, receipt, ...report } = reports[0]
  assert.equal(receipt.windowRound, 1)
  assert.deepEqual(report, { projectId: groupA, groupLabel: 'A', roundNumber: 1, versionNumber: 1 })

  const after = await advisorRequest(`?after=${groupA}`)
  assert.deepEqual(await after.json(), { reports: [], nextCursor: null })
  const malformed = await advisorRequest('?after=bad')
  assert.equal(malformed.status, 400)
  assert.equal((await malformed.json()).code, 'INVALID_REPORT_CURSOR')

  const file = await advisorRequest(`${path}/pdf`)
  assert.equal(file.status, 200)
  assert.equal(file.headers.get('Content-Type'), 'application/pdf')
  assert.match(file.headers.get('Content-Disposition'), /^attachment;/)
  assert.equal(file.headers.get('X-Content-Type-Options'), 'nosniff')
  assert.equal(file.headers.get('Cache-Control'), 'no-store, no-transform')
  assert.deepEqual(await readCheckedPrivateFile(file), pdf)
})

test('TC05 requests changes only once, stores feedback without a signature and removes the report from the queue', async () => {
  const path = `/${groupA}/report-rounds/1/versions/1`
  const beforeReturn = await studentReportRequest('/1/revisions', { body: pdf })
  assert.equal(beforeReturn.status, 409)
  assert.equal((await beforeReturn.json()).code, 'REPORT_NOT_REVISABLE')
  const options = { method: 'POST', body: { feedback: '  กรุณาแก้ไขบทสรุป  ' } }
  for (const [target, settings, status, code] of [
    [path, { ...options, actor: otherAdvisor }, 404, 'REPORT_NOT_FOUND'],
    [path, { ...options, headers: { 'X-CSRF-Token': '' } }, 403, 'CSRF_INVALID'],
    [path, { ...options, body: { feedback: ' ', decision: 'approved' } }, 400, 'INVALID_REPORT_FEEDBACK'],
    [`/${groupA}/report-rounds/1/versions/2`, options, 409, 'REPORT_NOT_PENDING'],
  ]) {
    const rejected = await advisorRequest(`${target}/request-changes`, settings)
    assert.equal(rejected.status, status)
    assert.equal((await rejected.json()).code, code)
  }

  const responses = await Promise.all([
    advisorRequest(`${path}/request-changes`, options),
    advisorRequest(`${path}/request-changes`, options),
  ])
  assert.deepEqual(responses.map(({ status }) => status).sort(), [204, 409])
  const conflict = responses.find(({ status }) => status === 409)
  assert.equal((await conflict.json()).code, 'REPORT_NOT_PENDING')
  assert.deepEqual(await (await advisorRequest()).json(), { reports: [], nextCursor: null })
  const oldLink = await advisorRequest(`${path}/pdf`)
  assert.equal(oldLink.status, 404)
  assert.equal((await oldLink.json()).code, 'REPORT_NOT_FOUND')
  await assert.rejects(database.query('SELECT * FROM p32.report_reviews'), { code: '42501' })
  await assert.rejects(database.query('SELECT * FROM p32.pending_advisor_reports($1, NULL, NULL)', [advisor]), { code: '42501' })

  await database.exec('RESET ROLE')
  try {
    const { rows } = await database.query(
      'SELECT reviewed_by, decision, feedback, signature_evidence_ref FROM p32.report_reviews',
    )
    assert.deepEqual(rows, [{
      reviewed_by: advisor,
      decision: 'changes_requested',
      feedback: 'กรุณาแก้ไขบทสรุป',
      signature_evidence_ref: null,
    }])
  } finally {
    await database.exec('SET ROLE p32_app')
  }
})


function studentReportRequest(path, { actor = student, project = groupA, round = 1, body, headers = {} } = {}) {
  return fetch(`${baseUrl}/api/v1/projects/${project}/report-rounds/${round}/versions${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      Origin: webOrigin,
      ...sessionHeaders(actor),
      ...(body instanceof FormData ? {} : { 'Content-Type': 'application/pdf' }),
      ...headers,
    },
    body,
  })
}

test('TC03 exposes latest feedback to student members without exposing files or review evidence', async () => {
  const denied = await studentReportRequest('/latest', { actor: otherStudent })
  assert.equal(denied.status, 404)
  assert.equal((await denied.json()).code, 'REPORT_NOT_FOUND')

  const response = await studentReportRequest('/latest')
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  const { submittedAt, ...report } = await response.json()
  assert.ok(Number.isFinite(Date.parse(submittedAt)))
  assert.deepEqual(report, {
    projectId: groupA, roundNumber: 1, versionNumber: 1,
    status: 'changes_requested', advisorFeedback: 'กรุณาแก้ไขบทสรุป',
  })
})

test('TC03 resubmits the returned version once, preserves history and queues the new unsigned version', async () => {
  const revisedPdf = Buffer.from('%PDF-1.7\nrevised fixture\n%%EOF\n')
  const options = { body: revisedPdf }
  for (const [path, settings, status, code] of [
    ['/1/revisions', { ...options, actor: otherStudent }, 404, 'REPORT_NOT_FOUND'],
    ['/1/revisions', { ...options, headers: { 'X-CSRF-Token': '' } }, 403, 'CSRF_INVALID'],
    ['/01/revisions', options, 400, 'INVALID_REPORT_TARGET'],
    ['/2/revisions', options, 409, 'REPORT_NOT_REVISABLE'],
  ]) {
    const response = await studentReportRequest(path, settings)
    assert.equal(response.status, status)
    assert.equal((await response.json()).code, code)
  }

  const responses = await Promise.all([
    studentReportRequest('/1/revisions', options),
    studentReportRequest('/1/revisions', options),
  ])
  assert.deepEqual(responses.map(({ status }) => status).sort(), [201, 409])
  assert.deepEqual(await responses.find(({ status }) => status === 201).json(), {
    projectId: groupA, roundNumber: 1, versionNumber: 2, status: 'awaiting_advisor',
  })
  assert.equal((await responses.find(({ status }) => status === 409).json()).code, 'REPORT_NOT_REVISABLE')

  const latest = await (await studentReportRequest('/latest')).json()
  assert.equal(latest.versionNumber, 2)
  assert.equal(latest.status, 'awaiting_advisor')
  assert.equal(latest.advisorFeedback, null)
  const queue = await (await advisorRequest()).json()
  assert.deepEqual(queue.reports.map((report) => report.versionNumber), [2])
  const oldPath = `/${groupA}/report-rounds/1/versions/1/pdf`
  const currentPath = `/${groupA}/report-rounds/1/versions/2/pdf`
  const oldFile = await advisorRequest(oldPath)
  assert.equal(oldFile.status, 404)
  await oldFile.json()
  const deniedFile = await advisorRequest(currentPath, { actor: manager })
  assert.equal(deniedFile.status, 403)
  await deniedFile.json()
  const currentFile = await advisorRequest(currentPath)
  assert.equal(currentFile.status, 200)
  assert.deepEqual(Buffer.from(await currentFile.arrayBuffer()), revisedPdf)

  await database.exec('RESET ROLE')
  try {
    const { rows } = await database.query(`
      SELECT v.version_number, v.document_pdf, r.decision, r.signature_evidence_ref
      FROM p32.report_versions AS v
      LEFT JOIN p32.report_reviews AS r USING (project_id, round_number, version_number)
      WHERE v.project_id = $1
      ORDER BY v.version_number
    `, [groupA])
    assert.deepEqual(rows.map((row) => ({ ...row, document_pdf: Buffer.from(row.document_pdf) })), [
      { version_number: 1, document_pdf: pdf, decision: 'changes_requested', signature_evidence_ref: null },
      { version_number: 2, document_pdf: revisedPdf, decision: null, signature_evidence_ref: null },
    ])
  } finally {
    await database.exec('SET ROLE p32_app')
  }
})


const signedPdf = Buffer.from('%PDF-1.7\nsigned-report fixture\n%%EOF\n')
const confirmedPdfHeaders = { 'Content-Type': 'application/pdf', 'X-P32-Signed-Pdf-Confirmed': 'true' }
const signedReportPath = `/${groupA}/report-rounds/1/versions/2`

function approveReport({ actor = advisor, body = signedPdf, headers = confirmedPdfHeaders, path = signedReportPath } = {}) {
  return fetch(`${baseUrl}/api/v1/advisor/reports${path}/signed-approval`, {
    method: 'POST',
    headers: {
      Origin: webOrigin,
      ...sessionHeaders(actor),
      ...headers,
    },
    body,
  })
}

function managerRequest(path = '', actor = manager) {
  return fetch(`${baseUrl}/api/v1/course-manager/reports${path}`, {
    headers: { ...sessionHeaders(actor) },
  })
}

test('TC05 AC-05-01 withholds the report even if an approval reference exists without a signed PDF', async () => {
  const path = `${signedReportPath}/pdf`
  assert.deepEqual(await (await managerRequest()).json(), { reports: [], nextCursor: null })
  const unsigned = await managerRequest(path)
  assert.equal(unsigned.status, 404)
  await unsigned.json()
  const unsignedReview = await managerReviewRequest()
  assert.equal(unsignedReview.status, 404)
  assert.equal((await unsignedReview.json()).code, 'REPORT_NOT_FOUND')

  await database.exec('RESET ROLE')
  await database.query(
    `INSERT INTO p32.report_reviews
       (project_id, round_number, version_number, review_stage, reviewed_by, decision, signature_evidence_ref)
     VALUES ($1, 1, 2, 'advisor', $2, 'approved', $3)`,
    [groupA, advisor, id(91)],
  )
  await database.exec('SET ROLE p32_app')
  try {
    assert.deepEqual(await (await managerRequest()).json(), { reports: [], nextCursor: null })
    assert.deepEqual(await reportNotifications(manager, groupA, 1), [])
    const missingFile = await managerRequest(path)
    assert.equal(missingFile.status, 404)
    await missingFile.json()
    const missingFileReview = await managerReviewRequest()
    assert.equal(missingFileReview.status, 404)
    assert.equal((await missingFileReview.json()).code, 'REPORT_NOT_FOUND')
  } finally {
    await database.exec('RESET ROLE')
    await database.query('DELETE FROM p32.report_reviews WHERE project_id = $1 AND version_number = 2', [groupA])
    await database.exec('SET ROLE p32_app')
  }
})

test('TC05 accepts one signed approval from the assigned advisor for the pending version', async () => {
  const revisedPdf = Buffer.from('%PDF-1.7\nrevised fixture\n%%EOF\n')
  for (const [options, status, code] of [
    [{ actor: otherAdvisor }, 404, 'REPORT_NOT_FOUND'],
    [{ headers: { ...confirmedPdfHeaders, 'X-CSRF-Token': '' } }, 403, 'CSRF_INVALID'],
    [{ headers: { 'Content-Type': 'application/pdf' } }, 400, 'SIGNED_REPORT_CONFIRMATION_REQUIRED'],
    [{ body: revisedPdf }, 400, 'SIGNED_REPORT_MATCHES_ORIGINAL'],
    [{ body: Buffer.from('invalid') }, 400, 'INVALID_REPORT_PDF'],
    [{ path: `/${groupA}/report-rounds/1/versions/1` }, 409, 'REPORT_NOT_PENDING'],
  ]) {
    const rejected = await approveReport(options)
    assert.equal(rejected.status, status)
    assert.equal((await rejected.json()).code, code)
  }
  assert.deepEqual(await (await managerRequest()).json(), { reports: [], nextCursor: null })

  const results = await Promise.all([approveReport(), approveReport()])
  assert.deepEqual(results.map(({ status }) => status).sort(), [204, 409])
  assert.equal((await results.find(({ status }) => status === 409).json()).code, 'REPORT_NOT_PENDING')
  assert.deepEqual(await (await advisorRequest()).json(), { reports: [], nextCursor: null })
  assert.equal((await (await studentReportRequest('/latest')).json()).status, 'advisor_approved')
  await assert.rejects(database.query('SELECT signed_pdf FROM p32.report_approval_documents'), { code: '42501' })

  await database.exec('RESET ROLE')
  try {
    const { rows } = await database.query(`
      SELECT a.evidence_id::text = r.signature_evidence_ref AS linked,
        r.reviewed_by,
        a.original_pdf_sha256 = sha256(v.document_pdf) AS original_matches,
        a.signed_pdf_sha256 = sha256(a.signed_pdf) AS signed_matches
      FROM p32.report_approval_documents AS a
      JOIN p32.report_reviews AS r USING (project_id, round_number, version_number, review_stage)
      JOIN p32.report_versions AS v USING (project_id, round_number, version_number)
    `)
    assert.deepEqual(rows, [{ linked: true, reviewed_by: advisor, original_matches: true, signed_matches: true }])
  } finally {
    await database.exec('SET ROLE p32_app')
  }
})

test('serves only the signed PDF of the approved version within the manager course and term', async () => {
  const queue = await managerRequest()
  assert.equal(queue.status, 200)
  assert.equal(queue.headers.get('Cache-Control'), 'no-store')
  const { reports, nextCursor } = await queue.json()
  assert.equal(nextCursor, null)
  assert.equal(reports.length, 1)
  const { approvedAt, receipt, ...report } = reports[0]
  assert.equal(receipt.windowRound, 1)
  assert.ok(Number.isFinite(Date.parse(approvedAt)))
  assert.deepEqual(report, {
    projectId: groupA, groupLabel: 'A', roundNumber: 1, versionNumber: 2,
    reviewedAt: null, reviewFeedback: null,
  })
  assert.deepEqual(await (await managerRequest('', otherManager)).json(), { reports: [], nextCursor: null })

  for (const [path, actor, status] of [
    [`${signedReportPath}/pdf`, otherManager, 404],
    [`/${groupA}/report-rounds/1/versions/1/pdf`, manager, 404],
    [`${signedReportPath}/pdf`, student, 403],
  ]) {
    const denied = await managerRequest(path, actor)
    assert.equal(denied.status, status)
    assert.equal(denied.headers.get('Repr-Digest'), null)
    await denied.json()
  }

  const download = await managerRequest(`${signedReportPath}/pdf`)
  assert.equal(download.status, 200)
  assert.match(download.headers.get('Content-Disposition'), /^attachment;.*signed-report\.pdf/)
  assert.equal(download.headers.get('Cache-Control'), 'no-store, no-transform')
  assert.equal(download.headers.get('X-Content-Type-Options'), 'nosniff')
  assert.deepEqual(await readCheckedPrivateFile(download), signedPdf)
})


function managerReviewRequest({
  path = signedReportPath, actor = manager, body = {}, headers = {},
} = {}) {
  return fetch(`${baseUrl}/api/v1/course-manager/reports${path}/review`, {
    method: 'POST',
    headers: {
      Origin: webOrigin,
      ...sessionHeaders(actor),
      'Content-Type': 'application/json',
      ...headers,
    },
    body: JSON.stringify(body),
  })
}

test('requires course assignment, the signed version, Origin, CSRF and valid review input', async () => {
  const cases = [
    [{ actor: student }, 403, 'FORBIDDEN'],
    [{ actor: otherManager }, 404, 'REPORT_NOT_FOUND'],
    [{ path: `/${groupA}/report-rounds/1/versions/1` }, 404, 'REPORT_NOT_FOUND'],
    [{ headers: { Origin: '' } }, 403, 'ORIGIN_NOT_ALLOWED'],
    [{ headers: { 'X-CSRF-Token': '' } }, 403, 'CSRF_INVALID'],
    [{ body: { decision: 'approved' } }, 400, 'INVALID_REPORT_FEEDBACK'],
    [{ body: { feedback: '   ' } }, 400, 'INVALID_REPORT_FEEDBACK'],
    [{ body: { feedback: 'a'.repeat(2001) } }, 400, 'INVALID_REPORT_FEEDBACK'],
  ]
  for (const [options, status, code] of cases) {
    const result = await managerReviewRequest(options)
    assert.equal(result.status, status)
    assert.equal((await result.json()).code, code)
  }
  const { reports } = await (await managerRequest()).json()
  assert.equal(reports[0].reviewedAt, null)
})

test('TC05 records one review and keeps the advisor approval and signed PDF intact', async () => {
  const feedback = 'ตรวจรายละเอียดครบแล้ว'
  const results = await Promise.all([
    managerReviewRequest({ body: { feedback: `  ${feedback}  ` } }),
    managerReviewRequest({ body: { feedback } }),
  ])
  assert.deepEqual(results.map(({ status }) => status).sort(), [204, 409])
  assert.equal((await results.find(({ status }) => status === 409).json()).code, 'REPORT_ALREADY_REVIEWED')

  const { reports } = await (await managerRequest()).json()
  assert.equal(reports.length, 1)
  assert.ok(Number.isFinite(Date.parse(reports[0].reviewedAt)))
  assert.equal(reports[0].reviewFeedback, feedback)
  assert.equal((await (await studentReportRequest('/latest')).json()).status, 'advisor_approved')
  const download = await managerRequest(`${signedReportPath}/pdf`)
  assert.deepEqual(Buffer.from(await download.arrayBuffer()), signedPdf)

  await database.exec('RESET ROLE')
  try {
    const { rows } = await database.query(
      `SELECT review_stage, decision, reviewed_by, feedback, signature_evidence_ref IS NOT NULL AS has_signature
       FROM p32.report_reviews WHERE project_id = $1 AND version_number = 2 ORDER BY review_stage`,
      [groupA],
    )
    assert.deepEqual(rows, [
      { review_stage: 'advisor', decision: 'approved', reviewed_by: advisor, feedback: null, has_signature: true },
      { review_stage: 'course_manager', decision: 'reviewed', reviewed_by: manager, feedback, has_signature: false },
    ])
  } finally {
    await database.exec('SET ROLE p32_app')
  }
})

test('an earlier signed approval does not unlock a newer unsigned version', async () => {
  await database.exec('RESET ROLE')
  try {
    await database.query(
      `INSERT INTO p32.report_versions
         (project_id, round_number, version_number, submitted_by, document_pdf)
       VALUES ($1, 1, 3, $2, $3)`,
      [groupA, student, Buffer.from('%PDF-1.7\nnewer unsigned fixture')],
    )
  } finally {
    await database.exec('SET ROLE p32_app')
  }

  assert.deepEqual(await (await managerRequest()).json(), { reports: [], nextCursor: null })
  const newer = `/${groupA}/report-rounds/1/versions/3`
  const oldDownload = await managerRequest(`${signedReportPath}/pdf`)
  const newDownload = await managerRequest(`${newer}/pdf`)
  const newReview = await managerReviewRequest({ path: newer })
  for (const response of [oldDownload, newDownload, newReview]) {
    assert.equal(response.status, 404)
    assert.equal((await response.json()).code, 'REPORT_NOT_FOUND')
  }
})

function documentForm(title, { category = 'guide', content = pdf, revision } = {}) {
  const form = new FormData()
  form.set('title', title)
  form.set('category', category)
  form.set('pdf', new Blob([content], { type: 'application/pdf' }), 'course.pdf')
  if (revision !== undefined) form.set('revision', String(revision))
  return form
}

function documentRequest(path = '', { actor = manager, offering = id(11), method = 'GET', body, headers = {} } = {}) {
  return fetch(baseUrl + '/api/v1/courses/' + offering + '/documents' + path, {
    method, body, headers: {
      Origin: webOrigin,
      ...sessionHeaders(actor),
      ...headers,
    },
  })
}

test('serves editable ENGSE212 forms only with course access for semester 2/2569', async () => {
  const requestForm = (code, actor) => fetch(
    baseUrl + '/api/v1/courses/templates/engse212-2569-2/' + code,
    { headers: sessionHeaders(actor) },
  )

  await database.exec('SET ROLE p32_migrator')
  try {
    await database.query(
      "INSERT INTO p32.course_offerings VALUES ($1, 'ENGSE212', 2569, '2'), ($2, 'ENGSE212', 2569, '1')",
      [id(91), id(92)],
    )
    await database.query('INSERT INTO p32.course_manager_assignments VALUES ($1, $2), ($3, $4)', [id(91), manager, id(92), otherManager])
    await database.query("INSERT INTO p32.projects VALUES ($1, $2, 'Word forms')", [id(93), id(91)])
    await database.query(
      "INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'advisor')",
      [id(93), student, advisor],
    )
  } finally {
    await database.exec('SET ROLE p32_app')
  }

  try {
    assert.equal((await requestForm('ENG.P.01', null)).status, 401)
    for (const actor of [otherManager, otherStudent, otherAdvisor]) {
      assert.equal((await requestForm('ENG.P.01', actor)).status, 404)
    }
    assert.equal((await requestForm('ENG.P.04', student)).status, 404)

    for (const [code, actor] of [['ENG.P.01', student], ['ENG.P.02', advisor], ['ENG.P.03', manager]]) {
      const response = await requestForm(code, actor)
      const filename = code + '.docx'
      assert.equal(response.status, 200)
      const disposition = response.headers.get('content-disposition')
      assert.ok([
        'attachment; filename=' + filename,
        'attachment; filename="' + filename + '"',
      ].includes(disposition))
      assert.equal(response.headers.get('content-type'), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
      const source = await readFile(new URL('../../../assets/engse212-2569-2/' + filename, import.meta.url))
      assert.deepEqual(await readCheckedPrivateFile(response), source)
    }
  } finally {
    await database.exec('SET ROLE p32_migrator')
    try {
      await database.query('DELETE FROM p32.project_participants WHERE project_id = $1', [id(93)])
      await database.query('DELETE FROM p32.projects WHERE project_id = $1', [id(93)])
      await database.query('DELETE FROM p32.course_manager_assignments WHERE course_offering_id IN ($1, $2)', [id(91), id(92)])
      await database.query('DELETE FROM p32.course_offerings WHERE course_offering_id IN ($1, $2)', [id(91), id(92)])
    } finally {
      await database.exec('SET ROLE p32_app')
    }
  }
})

test('course document writes require a scoped manager, CSRF and a bounded PDF upload', async () => {
  const publish = (options) => documentRequest('', { method: 'POST', body: documentForm('คู่มือรายวิชา'), ...options })
  assert.equal((await publish({ actor: null })).status, 401)
  assert.equal((await publish({ headers: { Origin: 'http://localhost:4000' } })).status, 403)
  assert.equal((await publish({ headers: { 'X-CSRF-Token': 'wrong' } })).status, 403)
  assert.equal((await publish({ actor: student })).status, 403)
  assert.equal((await publish({ actor: otherManager })).status, 404)
  assert.equal((await documentRequest('', { actor: otherManager })).status, 404)

  const duplicate = documentForm('คู่มือรายวิชา')
  duplicate.append('category', 'form')
  for (const body of [
    duplicate,
    documentForm('คู่มือรายวิชา', { category: 'other' }),
    documentForm('คู่มือรายวิชา', { content: Buffer.from('not a PDF') }),
  ]) {
    const response = await publish({ body })
    assert.equal(response.status, 400)
    assert.equal((await response.json()).code, 'INVALID_COURSE_DOCUMENT')
  }
  assert.equal((await publish({ body: documentForm('คู่มือรายวิชา', {
    content: Buffer.concat([pdf, Buffer.alloc(5 * 1024 * 1024)]),
  }) })).status, 413)
  assert.deepEqual(await (await documentRequest()).json(), { canManage: true, documents: [], nextCursor: null })
  await assert.rejects(database.query('SELECT pdf FROM p32.course_document_revisions'), { code: '42501' })
})

test('course documents keep old versions private and revoke download access after archiving', async () => {
  const created = await documentRequest('', { method: 'POST', body: documentForm('คู่มือฉบับแรก') })
  assert.equal(created.status, 201)
  const { documentId, revision } = await created.json()
  assert.equal(revision, 1)
  const path = '/' + documentId
  const firstPdf = path + '/pdf/1'

  const readerPage = await (await documentRequest('', { actor: student })).json()
  assert.equal(readerPage.canManage, false)
  assert.deepEqual(readerPage.documents.map(({ title, category }) => ({ title, category })), [
    { title: 'คู่มือฉบับแรก', category: 'guide' },
  ])
  assert.equal(Object.hasOwn(readerPage.documents[0], 'pdf'), false)
  const download = await documentRequest(firstPdf, { actor: advisor })
  assert.equal(download.status, 200)
  assert.equal(download.headers.get('content-type'), 'application/pdf')
  assert.match(download.headers.get('content-disposition'), /^attachment;/i)
  assert.equal(download.headers.get('x-content-type-options'), 'nosniff')
  assert.ok((await readCheckedPrivateFile(download.clone())).length > 0)
  assert.deepEqual(Buffer.from(await download.arrayBuffer()), pdf)
  assert.equal((await documentRequest(firstPdf, { actor: otherManager })).status, 404)
  assert.equal((await documentRequest(firstPdf, { actor: otherManager, offering: id(12) })).status, 404)

  const newPdf = Buffer.from('%PDF-1.7\nupdated fixture\n%%EOF\n')
  const update = () => documentRequest(path, {
    method: 'PUT', body: documentForm('ระเบียบฉบับใหม่', { category: 'regulation', content: newPdf, revision: 1 }),
  })
  const results = await Promise.all([update(), update()])
  assert.deepEqual(results.map(({ status }) => status).sort(), [200, 409])
  assert.equal((await documentRequest(firstPdf, { actor: student })).status, 404)
  const currentPdf = path + '/pdf/2'
  assert.deepEqual(Buffer.from(await (await documentRequest(currentPdf, { actor: student })).arrayBuffer()), newPdf)

  const archive = (revision) => documentRequest(path + '/archive', {
    method: 'POST', body: JSON.stringify({ revision }), headers: { 'Content-Type': 'application/json' },
  })
  assert.equal((await archive(1)).status, 409)
  assert.equal((await archive(2)).status, 200)
  assert.equal((await archive(2)).status, 409)
  assert.equal((await documentRequest(currentPdf, { actor: student })).status, 404)
  assert.equal((await documentRequest(currentPdf)).status, 404)
  assert.deepEqual((await (await documentRequest('', { actor: student })).json()).documents, [])
  const history = await (await documentRequest()).json()
  assert.deepEqual(history.documents.map(({ archived, revision, category }) => ({ archived, revision, category })), [
    { archived: true, revision: 2, category: 'regulation' },
  ])

  await database.exec('RESET ROLE')
  try {
    const { rows } = await database.query(
      'SELECT revision, actor_user_id FROM p32.course_document_revisions WHERE document_id = $1 ORDER BY revision', [documentId],
    )
    assert.deepEqual(rows, [1, 2].map((revision) => ({ revision, actor_user_id: manager })))
    const audit = await database.query('SELECT archived_by FROM p32.course_documents WHERE document_id = $1', [documentId])
    assert.equal(audit.rows[0].archived_by, manager)
  } finally {
    await database.exec('SET ROLE p32_app')
  }
})

test('keeps progress with each PDF version and exposes it only to the scoped readers', async () => {
  await database.exec('RESET ROLE')
  try {
    await database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'advisor')", [groupB, otherAdvisor])
  } finally {
    await database.exec('SET ROLE p32_app')
  }

  const original = { progressSummary: 'พัฒนา API แล้ว', nextSteps: 'ทดสอบการเชื่อมต่อ' }
  const revised = { progressSummary: 'ทดสอบการเชื่อมต่อแล้ว', nextSteps: 'จัดทำคู่มือ <ฉบับทดสอบ>' }
  const makeForm = (progress, bytes = pdf) => {
    const form = new FormData()
    form.set('pdf', new Blob([bytes], { type: 'application/pdf' }), 'report.pdf')
    for (const [key, value] of Object.entries(progress)) form.set(key, value)
    return form
  }
  const request = (path, body) => studentReportRequest(path, { actor: otherStudent, project: groupB, body })
  const invalidForms = [
    makeForm({ progressSummary: original.progressSummary }),
    makeForm({ ...original, nextSteps: ' '.repeat(10) }),
    makeForm({ ...original, nextSteps: '📚'.repeat(2001) }),
  ]
  const duplicate = makeForm(original)
  duplicate.append('nextSteps', original.nextSteps)
  invalidForms.push(duplicate)
  for (const form of invalidForms) {
    const response = await request('', form)
    assert.equal(response.status, 400)
    assert.equal((await response.json()).code, 'INVALID_REPORT_PROGRESS')
  }
  const oversizedPdf = Buffer.concat([pdf, Buffer.alloc(5 * 1024 * 1024)])
  const oversized = await request('', makeForm(original, oversizedPdf))
  assert.equal(oversized.status, 413)
  assert.equal((await request('/latest')).status, 404)

  const first = await request('', makeForm({ ...original, progressSummary: ` ${original.progressSummary} ` }))
  assert.equal(first.status, 201)
  assert.deepEqual((await (await request('/latest')).json()).progress, original)
  const pending = await (await advisorRequest('', { actor: otherAdvisor })).json()
  assert.deepEqual(pending.reports.find((report) => report.projectId === groupB)?.progress, original)
  assert.ok(!(await (await advisorRequest()).json()).reports.some((report) => report.projectId === groupB))
  assert.ok(!(await (await managerRequest()).json()).reports.some((report) => report.projectId === groupB))

  const path = `/${groupB}/report-rounds/1/versions`
  const returned = await advisorRequest(`${path}/1/request-changes`, {
    actor: otherAdvisor, method: 'POST', body: { feedback: 'เพิ่มผลการทดสอบ' },
  })
  assert.equal(returned.status, 204)
  assert.equal((await request('/1/revisions', makeForm(revised))).status, 201)
  assert.deepEqual((await (await request('/latest')).json()).progress, revised)
  assert.ok(!(await (await managerRequest()).json()).reports.some((report) => report.projectId === groupB))

  assert.equal((await approveReport({ actor: otherAdvisor, path: `${path}/2` })).status, 204)
  const signed = await (await managerRequest()).json()
  assert.deepEqual(signed.reports.find((report) => report.projectId === groupB)?.progress, revised)
  assert.ok(!(await (await managerRequest('', otherManager)).json()).reports.some((report) => report.projectId === groupB))

  await assert.rejects(database.query('SELECT progress_summary FROM p32.report_versions'), { code: '42501' })
  await database.exec('RESET ROLE')
  try {
    const { rows } = await database.query(
      'SELECT progress_summary, next_steps FROM p32.report_versions WHERE project_id = $1 ORDER BY version_number',
      [groupB],
    )
    assert.deepEqual(rows, [original, revised].map(({ progressSummary, nextSteps }) => ({
      progress_summary: progressSummary, next_steps: nextSteps,
    })))
  } finally {
    await database.exec('SET ROLE p32_app')
  }
})

function notificationRequest(actor, path = '', options = {}) {
  return fetch(baseUrl + '/api/v1/report-notifications' + path, {
    ...options,
    headers: { Origin: webOrigin, ...sessionHeaders(actor), ...options.headers },
  })
}

async function reportNotifications(actor, project, round) {
  const response = await notificationRequest(actor)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  const { notifications } = await response.json()
  return notifications.filter((entry) => entry.projectId === project && entry.roundNumber === round)
}

test('keeps submissions, corrections, signed PDFs and reviews isolated in rounds 1–3', async () => {
  const request = (round, path, options = {}) =>
    studentReportRequest(path, { actor: otherStudent, project: groupB, round, ...options })
  const versionPath = (round, version) => '/' + groupB + '/report-rounds/' + round + '/versions/' + version
  const fixture = (label) => Buffer.from('%PDF-1.7\n' + label + '\n%%EOF\n')
  const readHistory = async (round, path = '/history') => {
    const response = await request(round, path)
    assert.equal(response.status, 200)
    return response.json()
  }

  const roundOneBefore = await readHistory(1)
  assert.deepEqual(roundOneBefore.versions.map(({ versionNumber }) => versionNumber), [2, 1])
  assert.equal(roundOneBefore.versions[0].status, 'advisor_approved')
  const { receiving: emptyReceiving, ...emptyRound } = await readHistory(2)
  assert.deepEqual([emptyReceiving.next.decision, emptyReceiving.next.windowRound, emptyReceiving.next.baseVersion], ['window', 2, 0])
  assert.deepEqual(emptyRound, { projectId: groupB, roundNumber: 2, dueOn: null, versions: [], nextCursor: null })
  assert.equal((await request(2, '/history', { actor: student })).status, 404)
  assert.equal((await request(4, '/history')).status, 400)
  assert.equal((await request(2, '/history?before=01')).status, 400)
  assert.equal((await advisorRequest('?round=2&round=3', { actor: otherAdvisor })).status, 400)
  assert.equal((await managerRequest('?round=0')).status, 400)

  const notificationKinds = async (actor, round) => (await reportNotifications(actor, groupB, round))
    .map(({ kind, versionNumber }) => [kind, versionNumber])
  assert.equal((await notificationRequest(null)).status, 401)
  const roundTwo = await request(2, '', { body: fixture('initial round 2') })
  await database.exec('SET ROLE p32_migrator')
  try {
    await database.exec('REVOKE EXECUTE ON FUNCTION p32.list_unread_report_notifications(UUID) FROM p32_app')
  } finally {
    await database.exec('SET ROLE p32_app')
  }
  let roundThree
  try {
    assert.equal((await notificationRequest(otherAdvisor)).status, 500)
    roundThree = await request(3, '', { body: fixture('initial round 3') })
  } finally {
    await database.exec('SET ROLE p32_migrator')
    try {
      await database.exec('GRANT EXECUTE ON FUNCTION p32.list_unread_report_notifications(UUID) TO p32_app')
    } finally {
      await database.exec('SET ROLE p32_app')
    }
  }
  const first = [roundTwo, roundThree]
  for (const [index, response] of first.entries()) {
    const roundNumber = index + 2
    assert.equal(response.status, 201)
    assert.deepEqual(await response.json(), { projectId: groupB, roundNumber, versionNumber: 1, status: 'awaiting_advisor' })
  }
  assert.equal((await request(2, '', { body: fixture('duplicate') })).status, 409)
  for (const round of [2, 3]) {
    assert.deepEqual(await notificationKinds(otherAdvisor, round), [['submitted', 1]])
    assert.deepEqual(await notificationKinds(advisor, round), [])
    assert.deepEqual(await notificationKinds(manager, round), [])
  }

  const readPath = '/' + groupB + '/2/1/submitted/read'
  assert.equal((await notificationRequest(otherAdvisor, readPath, { method: 'POST', headers: { Origin: 'http://wrong.test' } })).status, 403)
  assert.equal((await notificationRequest(otherAdvisor, readPath, { method: 'POST', headers: { 'X-CSRF-Token': 'wrong' } })).status, 403)
  assert.equal((await notificationRequest(advisor, readPath, { method: 'POST' })).status, 404)
  assert.equal((await notificationRequest(otherAdvisor, readPath.replace('/2/', '/4/'), { method: 'POST' })).status, 400)
  for (const result of await Promise.all([1, 2].map(() => notificationRequest(otherAdvisor, readPath, { method: 'POST' })))) {
    assert.equal(result.status, 204)
  }
  assert.deepEqual(await notificationKinds(otherAdvisor, 2), [])
  assert.deepEqual(await notificationKinds(otherAdvisor, 3), [['submitted', 1]])
  await assert.rejects(database.query('SELECT user_id FROM p32.report_notification_reads'), { code: '42501' })
  await assert.rejects(database.query('SELECT * FROM p32.active_report_notifications($1::uuid, NULL)', [otherAdvisor]), { code: '42501' })

  for (const round of [2, 3]) {
    const oldPath = versionPath(round, 1)
    const newPath = versionPath(round, 2)
    const queue = await advisorRequest('?round=' + round, { actor: otherAdvisor })
    assert.equal(queue.status, 200)
    assert.deepEqual((await queue.json()).reports.map(({ projectId, roundNumber }) => [projectId, roundNumber]), [[groupB, round]])
    assert.equal((await managerRequest(oldPath + '/pdf')).status, 404)
    assert.deepEqual((await (await managerRequest('?round=' + round)).json()).reports, [])
    assert.equal((await advisorRequest(oldPath + '/pdf', { actor: advisor })).status, 404)
    const original = await advisorRequest(oldPath + '/pdf', { actor: otherAdvisor })
    assert.deepEqual(Buffer.from(await original.arrayBuffer()), fixture('initial round ' + round))

    const returned = await advisorRequest(oldPath + '/request-changes', {
      actor: otherAdvisor, method: 'POST', body: { feedback: 'แก้ไขเฉพาะรอบ ' + round },
    })
    assert.equal(returned.status, 204)
    assert.deepEqual(await notificationKinds(otherAdvisor, round), [])
    assert.deepEqual(await notificationKinds(otherStudent, round), [['changes_requested', 1]])
    assert.deepEqual(await notificationKinds(student, round), [])
    const [notification] = await reportNotifications(otherStudent, groupB, round)
    assert.deepEqual(Object.keys(notification).sort(), ['groupLabel', 'kind', 'occurredAt', 'projectId', 'roundNumber', 'versionNumber'])
    const revised = await request(round, '/1/revisions', { body: fixture('revised round ' + round) })
    assert.equal(revised.status, 201)
    assert.equal((await revised.json()).versionNumber, 2)
    assert.deepEqual(await notificationKinds(otherStudent, round), [])
    assert.deepEqual(await notificationKinds(otherAdvisor, round), [['submitted', 2]])
    assert.equal((await approveReport({ actor: otherAdvisor, path: oldPath, body: fixture('stale approval') })).status, 409)
    assert.equal((await managerReviewRequest({ path: newPath })).status, 404)

    const reused = await approveReport({ actor: otherAdvisor, path: newPath, body: signedPdf })
    assert.equal(reused.status, 409)
    assert.equal((await reused.json()).code, 'SIGNED_REPORT_ALREADY_USED')
    const signed = fixture('signed revision two of round ' + round)
    assert.equal((await approveReport({ actor: otherAdvisor, path: newPath, body: signed })).status, 204)
    assert.deepEqual(await notificationKinds(manager, round), [['advisor_approved', 2]])
    assert.deepEqual(await notificationKinds(otherManager, round), [])
    assert.deepEqual(await notificationKinds(otherAdvisor, round), [])
    assert.equal((await managerRequest(oldPath + '/pdf')).status, 404)
    assert.equal((await managerRequest(newPath + '/pdf', otherManager)).status, 404)
    assert.deepEqual(Buffer.from(await (await managerRequest(newPath + '/pdf')).arrayBuffer()), signed)
    assert.equal((await managerReviewRequest({ path: newPath, body: { feedback: 'ตรวจรอบ ' + round } })).status, 204)
    assert.deepEqual(await notificationKinds(manager, round), [])
    const reviewed = (await (await managerRequest('?round=' + round)).json()).reports
    assert.deepEqual(reviewed.map(({ roundNumber, versionNumber, reviewFeedback }) => [roundNumber, versionNumber, reviewFeedback]),
      [[round, 2, 'ตรวจรอบ ' + round]])
    const history = await readHistory(round)
    assert.deepEqual(history.versions.map(({ versionNumber, status, advisorFeedback }) => [versionNumber, status, advisorFeedback]), [
      [2, 'advisor_approved', null], [1, 'changes_requested', 'แก้ไขเฉพาะรอบ ' + round],
    ])
    assert.deepEqual((await readHistory(round, '/history?before=2')).versions.map(({ versionNumber }) => versionNumber), [1])
  }
  assert.deepEqual(await readHistory(1), roundOneBefore)
})

test('AC-CFR-01 downloads Thai XLSX status only for the assigned offering and selected round', async () => {
  const pathname = '/submission-status.xlsx?offeringId='
  const path = pathname + id(11) + '&round=2'
  assert.equal((await managerRequest(path, null)).status, 401)
  assert.equal((await managerRequest(path, student)).status, 403)
  assert.equal((await managerRequest(path, advisor)).status, 403)
  assert.equal((await managerRequest(path, otherManager)).status, 404)
  assert.equal((await managerRequest(pathname + id(99) + '&round=2')).status, 404)
  assert.equal((await managerRequest(pathname + id(11) + '&round=4')).status, 400)
  assert.equal((await managerRequest(path + '&round=2')).status, 400)

  const exported = await managerRequest(path)
  assert.equal(exported.status, 200)
  assert.equal(exported.headers.get('content-type'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  assert.match(exported.headers.get('content-disposition'), /^attachment;.*report-submission-status-round-2\.xlsx/)
  assert.equal((await readCheckedPrivateFile(exported)).subarray(0, 4).toString('hex'), '504b0304')

  const repository = createCourseManagerReportRepository(database)
  const report = await repository.readSubmissionStatus({ userId: manager, offeringId: id(11), roundNumber: 2 })
  assert.deepEqual([report.courseCode, report.academicYear, report.termCode], ['PROJECT', 2569, '1'])
  assert.deepEqual(report.projects.map(({ groupLabel, versionNumber }) => [groupLabel, versionNumber]), [['A', null], ['B', 2], ['TC09', null]])
  assert.deepEqual(report.projects[0], { groupLabel: 'A', versionNumber: null, approvedAt: null, reviewedAt: null })
  assert.ok(report.projects[1].approvedAt && report.projects[1].reviewedAt)
  const roundThree = await repository.readSubmissionStatus({ userId: manager, offeringId: id(11), roundNumber: 3 })
  assert.notEqual(roundThree.projects[1].approvedAt, report.projects[1].approvedAt)
  const empty = await repository.readSubmissionStatus({ userId: otherManager, offeringId: id(12), roundNumber: 2 })
  assert.deepEqual(empty.projects, [])
  assert.equal((await managerRequest(pathname + id(12) + '&round=2', otherManager)).status, 200)
})

test('prints only the latest certified progress for the assigned offering and selected round', async () => {
  const path = '/progress-summary/print?offeringId=' + id(11) + '&round=2'
  const pdfPath = path.replace('/progress-summary/print', '/progress-summary.pdf')
  for (const target of [path, pdfPath]) {
    assert.equal((await managerRequest(target, null)).status, 401)
    assert.equal((await managerRequest(target, student)).status, 403)
    assert.equal((await managerRequest(target, advisor)).status, 403)
    assert.equal((await managerRequest(target, otherManager)).status, 404)
    assert.equal((await managerRequest(target.replace('&round=2', '&round=4'))).status, 400)
  }

  const response = await managerRequest(path)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.match(response.headers.get('content-type'), /^text\/html/)
  assert.match(response.headers.get('content-security-policy'), /frame-ancestors 'none'/)
  const html = await response.text()
  assert.match(html, /PROJECT · เทอม 1\/2569 · รอบที่ 2/)
  assert.match(html, /<h2>B<\/h2>/)
  assert.match(html, /ไม่มีข้อมูลในฉบับนี้/)
  assert.doesNotMatch(html, /<h2>(A|TC09)<\/h2>/)
  assert.doesNotMatch(html, /ตรวจรอบ 2/)

  const repository = createCourseManagerReportRepository(database)
  const roundTwo = await repository.readProgressSummary({ userId: manager, offeringId: id(11), roundNumber: 2 })
  const roundThree = await repository.readProgressSummary({ userId: manager, offeringId: id(11), roundNumber: 3 })
  assert.deepEqual(roundTwo.projects.map(({ groupLabel, versionNumber }) => [groupLabel, versionNumber]), [['B', 2]])
  assert.notEqual(roundThree.projects[0].approvedAt, roundTwo.projects[0].approvedAt)
  const withProgress = await managerRequest(path.replace('&round=2', '&round=1'))
  assert.equal(withProgress.status, 200)
  const currentProgress = await withProgress.text()
  assert.match(currentProgress, /ทดสอบการเชื่อมต่อแล้ว/)
  assert.match(currentProgress, /จัดทำคู่มือ &lt;ฉบับทดสอบ&gt;/)
  assert.doesNotMatch(currentProgress, /พัฒนา API แล้ว|จัดทำคู่มือ <ฉบับทดสอบ>/)

  const empty = await managerRequest(path.replace(id(11), id(12)), otherManager)
  assert.equal(empty.status, 200)
  assert.match(await empty.text(), /ยังไม่มีรายงานที่รับรองในรอบนี้/)
})

test('uses a single active calendar deadline per offering and report round', async () => {
  const path = '/' + id(11) + '/schedule'
  const firstDate = '2099-06-08'
  const secondDate = '2099-06-10'
  const deadline = { kind: 'deadline', title: 'ส่งรายงานรอบสอง', startsOn: firstDate, reportRound: 2 }
  const create = (body, actor = manager) => courseRequest(path, { method: 'POST', actor, body })
  const history = async (round) => (await (await studentReportRequest('/history', { round })).json()).dueOn
  assert.equal((await create({ ...deadline, kind: 'event' })).status, 400)
  assert.equal((await create({ ...deadline, reportRound: 4 })).status, 400)
  assert.equal((await create(deadline, otherManager)).status, 404)
  const result = await create(deadline)
  assert.equal(result.status, 201)
  const { eventId } = await result.json()
  const duplicate = await create(deadline)
  assert.equal(duplicate.status, 409)
  assert.equal((await duplicate.json()).code, 'COURSE_REPORT_DEADLINE_EXISTS')
  assert.equal(await history(1), null)
  assert.equal(await history(2), firstDate)
  assert.equal(await history(3), null)

  const edited = await courseRequest(path + '/' + eventId, {
    method: 'PUT', body: { kind: 'deadline', title: deadline.title, startsOn: secondDate, revision: 1 },
  })
  assert.equal(edited.status, 200)
  assert.equal(await history(2), secondDate)
  const list = (await (await courseRequest(path + '?view=all')).json()).events
  assert.equal(list.find((event) => event.eventId === eventId)?.reportRound, 2)

  const cancelled = await courseRequest(path + '/' + eventId + '/cancel', { method: 'POST', body: { revision: 2 } })
  assert.equal(cancelled.status, 200)
  assert.equal(await history(2), null)
  assert.equal((await create({ ...deadline, startsOn: secondDate })).status, 201)
  assert.equal(await history(2), secondDate)
  await assert.rejects(database.query('UPDATE p32.course_schedule_events SET report_round_number = 1'), { code: '42501' })
})

async function asDatabaseOwner(operation) {
  await database.exec('RESET ROLE')
  try {
    return await operation()
  } finally {
    await database.exec('SET ROLE p32_app')
  }
}

async function asMigrator(operation) {
  await database.exec('SET ROLE p32_migrator')
  try {
    return await operation()
  } finally {
    await database.exec('SET ROLE p32_app')
  }
}

test('TC03 TC18 AC-03-01 AC-03-02 HIST-03 serves every original and signed report version of the member group in rounds 1–3', async () => {
  const fileRequest = (project, round, version, kind, actor) => studentReportRequest(
    '/' + version + '/' + kind, { actor, project, round },
  )
  const readStored = (project, round) => asDatabaseOwner(async () => (await database.query(`
    SELECT v.version_number, v.document_pdf, e.signed_pdf
    FROM p32.report_versions AS v
    LEFT JOIN p32.report_approval_documents AS e USING (project_id, round_number, version_number)
    WHERE v.project_id = $1 AND v.round_number = $2
    ORDER BY v.version_number DESC
  `, [project, round])).rows)
  const expectNotFound = async (response) => {
    assert.equal(response.status, 404)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.equal(response.headers.get('repr-digest'), null)
    assert.equal((await response.json()).code, 'REPORT_NOT_FOUND')
  }

  // ชุดทดสอบโหลด migration ใหม่จริง พร้อมรูปแบบความปลอดภัยเดิม
  const [definition] = await asDatabaseOwner(async () => (await database.query(`
    SELECT p.prosecdef, p.proconfig, pg_get_userbyid(p.proowner) AS owner,
      has_function_privilege('p32_app', p.oid, 'EXECUTE') AS app_can_execute,
      EXISTS (SELECT 1 FROM aclexplode(p.proacl) AS acl WHERE acl.grantee = 0) AS public_can_execute
    FROM pg_proc AS p
    WHERE p.oid = 'p32.get_student_report_pdf(uuid, uuid, smallint, integer, text)'::regprocedure
  `)).rows)
  assert.deepEqual(definition, {
    prosecdef: true, proconfig: ['search_path=pg_catalog, pg_temp'], owner: 'p32_migrator',
    app_can_execute: true, public_can_execute: false,
  })
  await assert.rejects(database.query('SELECT document_pdf FROM p32.report_versions'), { code: '42501' })
  await assert.rejects(database.query('SELECT signed_pdf FROM p32.report_approval_documents'), { code: '42501' })

  // ปิดรอบ 3 ด้วยกำหนดส่งในอดีต แล้วยังต้องเปิดฉบับเดิมได้
  const schedulePath = '/' + id(11) + '/schedule'
  const closedDeadline = await courseRequest(schedulePath, {
    method: 'POST', body: { kind: 'deadline', title: 'ปิดรับรายงานรอบสาม', startsOn: '2020-01-10', reportRound: 3 },
  })
  assert.equal(closedDeadline.status, 201)
  const { eventId } = await closedDeadline.json()

  let signedFiles = 0
  let unsignedVersions = 0
  for (const [project, actor, rounds] of [[groupB, otherStudent, [1, 2, 3]], [groupA, student, [1]]]) {
    for (const round of rounds) {
      const response = await studentReportRequest('/history', { actor, project, round })
      assert.equal(response.status, 200)
      const history = await response.json()
      if (project === groupB && round === 3) assert.equal(history.dueOn, '2020-01-10')
      const stored = await readStored(project, round)
      assert.deepEqual(history.versions.map(({ versionNumber }) => versionNumber), stored.map((row) => row.version_number))
      assert.ok(stored.length >= 2, 'Each checked round has several versions')

      for (const [index, version] of history.versions.entries()) {
        const original = Buffer.from(stored[index].document_pdf)
        const signed = stored[index].signed_pdf === null ? null : Buffer.from(stored[index].signed_pdf)
        assert.equal(version.pdfBytes, original.length)
        assert.equal(version.hasSignedPdf, signed !== null)
        assert.equal(version.signedPdfBytes, signed?.length ?? null)

        const originalFile = await fileRequest(project, round, version.versionNumber, 'pdf', actor)
        assert.equal(originalFile.headers.get('content-type'), 'application/pdf')
        assert.equal(originalFile.headers.get('content-disposition'),
          `attachment; filename=report-${project}-round-${round}-v${version.versionNumber}-original.pdf`)
        assert.deepEqual(await readCheckedPrivateFile(originalFile), original)

        const signedFile = await fileRequest(project, round, version.versionNumber, 'signed-pdf', actor)
        if (signed === null) {
          unsignedVersions += 1
          await expectNotFound(signedFile)
        } else {
          signedFiles += 1
          assert.equal(signedFile.headers.get('content-disposition'),
            `attachment; filename=report-${project}-round-${round}-v${version.versionNumber}-signed.pdf`)
          assert.deepEqual(await readCheckedPrivateFile(signedFile), signed)
          assert.notDeepEqual(signed, original)
        }
      }
    }
  }
  assert.ok(signedFiles >= 4 && unsignedVersions >= 4, 'Covers signed and unsigned versions')
  const cancelled = await courseRequest(schedulePath + '/' + eventId + '/cancel', { method: 'POST', body: { revision: 1 } })
  assert.equal(cancelled.status, 200)

  // รุ่นที่ไม่มีอยู่ ข้ามกลุ่ม และโครงงานที่ไม่มีอยู่ คืน 404 แบบเดียวกัน
  await expectNotFound(await fileRequest(groupB, 2, 99, 'pdf', otherStudent))
  await expectNotFound(await fileRequest(groupB, 2, 2, 'pdf', student))
  await expectNotFound(await fileRequest(groupB, 2, 2, 'signed-pdf', student))
  await expectNotFound(await fileRequest(groupA, 1, 1, 'pdf', otherStudent))
  await expectNotFound(await fileRequest(id(99), 1, 1, 'pdf', student))

  // รูปแบบเป้าหมายและชนิดไฟล์ไม่ถูกต้อง
  for (const path of [
    '/projects/not-a-project/report-rounds/1/versions/1/pdf',
    `/projects/${groupB}/report-rounds/4/versions/1/pdf`,
    `/projects/${groupB}/report-rounds/0/versions/1/signed-pdf`,
    `/projects/${groupB}/report-rounds/1/versions/0/pdf`,
    `/projects/${groupB}/report-rounds/1/versions/01/pdf`,
    `/projects/${groupB}/report-rounds/1/versions/2147483648/pdf`,
  ]) {
    const response = await fetch(baseUrl + '/api/v1' + path, { headers: sessionHeaders(otherStudent) })
    assert.equal(response.status, 400, path)
    assert.equal((await response.json()).code, 'INVALID_REPORT_TARGET')
  }
  const unknownKind = await fileRequest(groupB, 1, 1, 'evaluation-pdf', otherStudent)
  assert.equal(unknownKind.status, 404)
  assert.equal((await unknownKind.json()).code, 'NOT_FOUND')
  assert.equal((await database.query(
    'SELECT p32.get_student_report_pdf($1::uuid, $2::uuid, 1::smallint, 1, $3::text) AS pdf',
    [otherStudent, groupB, 'evaluation'],
  )).rows[0].pdf, null)

  // บทบาทอื่น ไม่มี session และ cookie ปลอม
  for (const actor of [otherAdvisor, manager]) {
    const response = await fileRequest(groupB, 2, 2, 'signed-pdf', actor)
    assert.equal(response.status, 403)
    assert.equal((await response.json()).code, 'FORBIDDEN')
  }
  const forgedCookie = sessionHeaders(otherStudent).Cookie.replace(/=.*/, '=invalid')
  for (const headers of [{}, { Cookie: forgedCookie }]) {
    const response = await fetch(`${baseUrl}/api/v1/projects/${groupB}/report-rounds/2/versions/2/pdf`, { headers })
    assert.equal(response.status, 401)
    assert.equal(response.headers.get('repr-digest'), null)
    await response.json()
  }
  const anonymousInvalid = await fetch(`${baseUrl}/api/v1/projects/not-a-project/report-rounds/9/versions/0/pdf`)
  assert.equal(anonymousInvalid.status, 401)
  await anonymousInvalid.json()

  // ถอนสมาชิก ยกเลิกการยืนยันอีเมล ปิดบัญชี ถอนบทบาท และ session หมดอายุ แล้วคืนค่าเดิม
  const assertDenied = async (status) => {
    const response = await fileRequest(groupB, 2, 1, 'pdf', otherStudent)
    assert.equal(response.status, status)
    assert.equal(response.headers.get('repr-digest'), null)
    await response.json()
  }
  await asDatabaseOwner(() => database.query(
    "DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2 AND relationship = 'student'",
    [groupB, otherStudent],
  ))
  try {
    await assertDenied(404)
    const history = await studentReportRequest('/history', { actor: otherStudent, project: groupB, round: 2 })
    assert.equal(history.status, 404)
    await history.json()
  } finally {
    await asDatabaseOwner(() => database.query(
      "INSERT INTO p32.project_participants VALUES ($1, $2, 'student')", [groupB, otherStudent],
    ))
  }
  // บัญชี active ที่ยังไม่ยืนยันอีเมลสร้างไม่ได้ตาม users_active_requires_verified_email
  await assert.rejects(asDatabaseOwner(() => database.query(
    'UPDATE p32.users SET email_verified_at = NULL WHERE user_id = $1', [otherStudent],
  )), { code: '23514' })
  for (const [change, restore, status] of [
    ['UPDATE p32.users SET is_active = FALSE WHERE user_id = $1',
      'UPDATE p32.users SET is_active = TRUE WHERE user_id = $1', 401],
    ["DELETE FROM p32.user_roles WHERE user_id = $1 AND role_code = 'student'",
      "INSERT INTO p32.user_roles (user_id, role_code, assigned_by) VALUES ($1, 'student', $1)", 403],
  ]) {
    await asDatabaseOwner(() => database.query(change, [otherStudent]))
    try {
      await assertDenied(status)
    } finally {
      await asDatabaseOwner(() => database.query(restore, [otherStudent]))
    }
  }
  const sessionsBefore = await asDatabaseOwner(async () => (await database.query(
    'SELECT session_id, expires_at FROM p32.auth_sessions WHERE user_id = $1 AND revoked_at IS NULL', [otherStudent],
  )).rows)
  assert.ok(sessionsBefore.length > 0)
  await asDatabaseOwner(() => database.query(
    "UPDATE p32.auth_sessions SET expires_at = created_at + interval '1 millisecond' WHERE user_id = $1", [otherStudent],
  ))
  try {
    await assertDenied(401)
  } finally {
    for (const { session_id: sessionId, expires_at: expiresAt } of sessionsBefore) {
      await asDatabaseOwner(() => database.query(
        'UPDATE p32.auth_sessions SET expires_at = $2 WHERE session_id = $1', [sessionId, expiresAt],
      ))
    }
  }
  const restored = await fileRequest(groupB, 2, 1, 'pdf', otherStudent)
  assert.equal(restored.status, 200)
  await restored.arrayBuffer()

  // down คืนประวัติรูปแบบเดิมและลบฟังก์ชันอ่านไฟล์ แล้ว up ใช้งานได้อีกครั้ง
  await asMigrator(() => executeMigration(dropStudentReportVersionFiles))
  try {
    const legacy = await (await studentReportRequest('/history', { actor: otherStudent, project: groupB, round: 2 })).json()
    // receipt อ่านแยกจากฟังก์ชันประวัติ จึงยังอยู่เมื่อย้อน migration ประวัติ
    assert.deepEqual(Object.keys(legacy.versions[0]).sort(),
      ['advisorFeedback', 'progress', 'receipt', 'status', 'submittedAt', 'versionNumber'])
    const missingFunction = await fileRequest(groupB, 2, 2, 'pdf', otherStudent)
    assert.equal(missingFunction.status, 500)
    await missingFunction.json()
  } finally {
    await asMigrator(() => executeMigration(addStudentReportVersionFiles))
  }
  const reinstalled = await fileRequest(groupB, 2, 2, 'signed-pdf', otherStudent)
  assert.equal(reinstalled.status, 200)
  await reinstalled.arrayBuffer()
})

test('TC18 HIST-01/04 serves every continuation form and decision evidence version of the member group', async () => {
  const fixture = (label) => Buffer.from('%PDF-1.7\n' + label + '\n%%EOF\n')
  const path = `/projects/${groupB}`
  const submitVersion = (label, previousRequestId) => continuationRequest('student', path, {
    actor: otherStudent,
    fields: { title: 'ขอทำโครงงานต่อกลุ่ม B', pdf: fixture(label), ...(previousRequestId && { previousRequestId }) },
  })
  const decide = (requestId, outcome, label) => continuationRequest('course-manager', `/${requestId}/decision`, {
    actor: manager, fields: { outcome, note: 'ผลพิจารณาสมมติ ' + label, pdf: fixture(label) },
  })
  const readHistory = async (actor = otherStudent) => {
    const response = await continuationRequest('student', path, { actor })
    assert.equal(response.status, 200)
    return (await response.json()).requests
  }
  const expectNotFound = async (response) => {
    assert.equal(response.status, 404)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.equal(response.headers.get('repr-digest'), null)
    assert.equal((await response.json()).code, 'CONTINUATION_NOT_FOUND')
  }

  // ชุดทดสอบโหลด migration ใหม่จริง พร้อมรูปแบบความปลอดภัยเดิม
  const [definition] = await asDatabaseOwner(async () => (await database.query(`
    SELECT p.prosecdef, p.proconfig, pg_get_userbyid(p.proowner) AS owner,
      has_function_privilege('p32_app', p.oid, 'EXECUTE') AS app_can_execute,
      EXISTS (SELECT 1 FROM aclexplode(p.proacl) AS acl WHERE acl.grantee = 0) AS public_can_execute
    FROM pg_proc AS p
    WHERE p.oid = 'p32.get_continuation_file(uuid, text, uuid, text)'::regprocedure
  `)).rows)
  assert.deepEqual(definition, {
    prosecdef: true, proconfig: ['search_path=pg_catalog, pg_temp'], owner: 'p32_migrator',
    app_can_execute: true, public_can_execute: false,
  })

  // ฉบับ 1 ส่งด้วยฟังก์ชันชุดก่อน migration แล้วต้องอ่านได้หลังติดตั้ง migration ใหม่
  // ฟังก์ชันที่ PLAN-14 ต่อเติมต้องถอดก่อนสลับ migration เก่า แล้วติดตั้งคืนตามลำดับ
  await asMigrator(() => executeMigration(dropEmailExtension))
  await asMigrator(() => executeMigration(dropPlan10))
  await asMigrator(() => executeMigration(dropPlan14))
  await asMigrator(() => executeMigration(dropContinuationFileHistory))
  let first
  try {
    const legacySubmit = await submitVersion('continuation v1 form')
    assert.equal(legacySubmit.status, 201)
    first = await legacySubmit.json()
    assert.deepEqual(Object.keys((await readHistory())[0]).sort(), [
      'academicYear', 'courseCode', 'groupLabel', 'note', 'projectId', 'recordedAt', 'requestId', 'status',
      'submittedAt', 'termCode', 'title', 'versionNumber',
    ])
  } finally {
    await asMigrator(() => executeMigration(addContinuationFileHistory))
    await asMigrator(() => executeMigration(addPlan14))
    await asMigrator(() => executeMigration(addPlan10))
    await asMigrator(() => executeMigration(extendEmailNotifications))
  }

  // ฉบับ 1 และ 2 ถูกส่งกลับพร้อมหลักฐาน ฉบับ 3 ยังรอผล
  assert.equal((await decide(first.requestId, 'changes_requested', 'continuation v1 evidence')).status, 204)
  assert.equal((await decide(first.requestId, 'approved', 'duplicate decision')).status, 409)
  const secondResponse = await submitVersion('continuation v2 form', first.requestId)
  assert.equal(secondResponse.status, 201)
  const second = await secondResponse.json()
  assert.equal((await decide(second.requestId, 'changes_requested', 'continuation v2 evidence')).status, 204)
  assert.equal((await submitVersion('stale revision', first.requestId)).status, 409)
  const thirdResponse = await submitVersion('continuation v3 form', second.requestId)
  assert.equal(thirdResponse.status, 201)
  const third = await thirdResponse.json()
  assert.deepEqual([first, second, third].map(({ versionNumber }) => versionNumber), [1, 2, 3])

  const expected = [
    { request: third, status: 'submitted', form: fixture('continuation v3 form'), evidence: null },
    { request: second, status: 'changes_requested', form: fixture('continuation v2 form'), evidence: fixture('continuation v2 evidence') },
    { request: first, status: 'changes_requested', form: fixture('continuation v1 form'), evidence: fixture('continuation v1 evidence') },
  ]
  const history = await readHistory()
  assert.deepEqual(history.map(({ requestId }) => requestId), expected.map(({ request }) => request.requestId))
  for (const [index, item] of history.entries()) {
    const { form, evidence, status } = expected[index]
    assert.equal(item.status, status)
    assert.equal(item.submittedByName, otherStudent)
    assert.equal(item.formPdfBytes, form.length)
    assert.equal(item.hasEvidencePdf, evidence !== null)
    assert.equal(item.evidencePdfBytes, evidence?.length ?? null)

    for (const [area, actor] of [['student', otherStudent], ['course-manager', manager]]) {
      const formFile = await continuationRequest(area, `/${item.requestId}/form`, { actor })
      assert.equal(formFile.headers.get('content-disposition'),
        `attachment; filename=continuation-${groupB}-v${item.versionNumber}-form.pdf`)
      assert.deepEqual(await readCheckedPrivateFile(formFile), form)
      const evidenceFile = await continuationRequest(area, `/${item.requestId}/evidence`, { actor })
      if (evidence === null) {
        await expectNotFound(evidenceFile)
      } else {
        assert.equal(evidenceFile.headers.get('content-disposition'),
          `attachment; filename=continuation-${groupB}-v${item.versionNumber}-evidence.pdf`)
        assert.deepEqual(await readCheckedPrivateFile(evidenceFile), evidence)
      }
    }
  }
  const managerItem = (await (await continuationRequest('course-manager', '/', { actor: manager })).json()).requests
    .find(({ requestId }) => requestId === first.requestId)
  assert.equal(managerItem.hasEvidencePdf, true)

  // ข้ามกลุ่ม ผู้ดูแลอีกเทอม บทบาทอื่น เป้าหมายผิด และไม่มี session
  await expectNotFound(await continuationRequest('student', `/${first.requestId}/form`, { actor: student }))
  await expectNotFound(await continuationRequest('student', `/${first.requestId}/evidence`, { actor: student }))
  await expectNotFound(await continuationRequest('course-manager', `/${first.requestId}/evidence`, { actor: otherManager }))
  await expectNotFound(await continuationRequest('student', `/${id(98)}/form`, { actor: otherStudent }))
  assert.equal((await continuationRequest('student', path, { actor: student })).status, 404)
  for (const target of [`/not-a-request/form`, `/${first.requestId}/internal`]) {
    const response = await continuationRequest('student', target, { actor: otherStudent })
    assert.equal(response.status, 400)
    assert.equal((await response.json()).code, 'INVALID_CONTINUATION_REQUEST')
  }
  for (const actor of [otherAdvisor, manager]) {
    const response = await continuationRequest('student', `/${first.requestId}/form`, { actor })
    assert.equal(response.status, 403)
    await response.json()
  }
  const forgedCookie = sessionHeaders(otherStudent).Cookie.replace(/=.*/, '=invalid')
  for (const headers of [{}, { Cookie: forgedCookie }]) {
    const response = await fetch(`${baseUrl}/api/v1/student/continuation/${first.requestId}/form`, { headers })
    assert.equal(response.status, 401)
    assert.equal(response.headers.get('repr-digest'), null)
    await response.json()
  }
  assert.equal((await database.query(
    'SELECT count(*)::int AS count FROM p32.get_continuation_file($1::uuid, $2::text, $3::uuid, $4::text)',
    [otherStudent, 'student', first.requestId, 'internal'],
  )).rows[0].count, 0)
  await assert.rejects(database.query('SELECT evidence_pdf FROM p32.continuation_decisions'), { code: '42501' })

  // ถอนสมาชิก ถอนบทบาท ปิดบัญชี และ session หมดอายุ แล้วคืนค่าเดิม
  const assertDenied = async (status) => {
    const response = await continuationRequest('student', `/${first.requestId}/evidence`, { actor: otherStudent })
    assert.equal(response.status, status)
    assert.equal(response.headers.get('repr-digest'), null)
    await response.json()
  }
  await asDatabaseOwner(() => database.query(
    "DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2 AND relationship = 'student'",
    [groupB, otherStudent],
  ))
  try {
    await assertDenied(404)
    assert.equal((await continuationRequest('student', path, { actor: otherStudent })).status, 404)
  } finally {
    await asDatabaseOwner(() => database.query(
      "INSERT INTO p32.project_participants VALUES ($1, $2, 'student')", [groupB, otherStudent],
    ))
  }
  for (const [change, restore, status] of [
    ["DELETE FROM p32.user_roles WHERE user_id = $1 AND role_code = 'student'",
      "INSERT INTO p32.user_roles (user_id, role_code, assigned_by) VALUES ($1, 'student', $1)", 403],
    ['UPDATE p32.users SET is_active = FALSE WHERE user_id = $1',
      'UPDATE p32.users SET is_active = TRUE WHERE user_id = $1', 401],
  ]) {
    await asDatabaseOwner(() => database.query(change, [otherStudent]))
    try {
      await assertDenied(status)
    } finally {
      await asDatabaseOwner(() => database.query(restore, [otherStudent]))
    }
  }
  const sessionsBefore = await asDatabaseOwner(async () => (await database.query(
    'SELECT session_id, expires_at FROM p32.auth_sessions WHERE user_id = $1 AND revoked_at IS NULL', [otherStudent],
  )).rows)
  await asDatabaseOwner(() => database.query(
    "UPDATE p32.auth_sessions SET expires_at = created_at + interval '1 millisecond' WHERE user_id = $1", [otherStudent],
  ))
  try {
    await assertDenied(401)
  } finally {
    for (const { session_id: sessionId, expires_at: expiresAt } of sessionsBefore) {
      await asDatabaseOwner(() => database.query(
        'UPDATE p32.auth_sessions SET expires_at = $2 WHERE session_id = $1', [sessionId, expiresAt],
      ))
    }
  }
  const restored = await continuationRequest('student', `/${first.requestId}/evidence`, { actor: otherStudent })
  assert.deepEqual(await readCheckedPrivateFile(restored), fixture('continuation v1 evidence'))
})

test('TC18 AC-18-01 HIST-01/04 serves every exam request file and eligibility evidence version of the member group', async () => {
  const fixture = (label) => Buffer.from('%PDF-1.7\n' + label + '\n%%EOF\n')
  const kinds = ['form', 'manuscript', 'supporting']
  // โครงงานใหม่ของ otherStudent ในรายวิชาเดียวกับ manager เพื่อไม่พึ่งคำขอสอบจาก test ก่อนหน้า
  const examProject = id(42)
  await asDatabaseOwner(async () => {
    await database.query("INSERT INTO p32.projects VALUES ($1, $2, 'EXAM-HIST')", [examProject, id(11)])
    await database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'advisor')",
      [examProject, otherStudent, advisor])
  })
  const projectPath = `/api/v1/student/exam-requests/projects/${examProject}`
  const call = (path, actor, { fields, json, headers = {} } = {}) => {
    let body
    if (fields) {
      body = new FormData()
      for (const [name, value] of Object.entries(fields)) {
        body.append(name, Buffer.isBuffer(value) ? new Blob([value], { type: 'application/pdf' }) : value)
      }
    }
    return fetch(baseUrl + path, {
      method: fields || json ? 'POST' : 'GET',
      headers: {
        Origin: webOrigin, ...sessionHeaders(actor), ...(json && { 'Content-Type': 'application/json' }), ...headers,
      },
      body: json ? JSON.stringify(json) : body,
    })
  }
  const versionFiles = (version) => Object.fromEntries(kinds.map((kind) => [kind, fixture(`exam v${version} ${kind}`)]))
  const submitVersion = (version, previousRequestId) => call(
    projectPath + (previousRequestId ? `/revisions/${previousRequestId}` : ''), otherStudent,
    { fields: { title: 'ขอสอบโครงงานกลุ่ม B', ...versionFiles(version) } },
  )
  const review = (requestId, outcome) => call(`/api/v1/course-manager/exam-requests/${requestId}/document-review`, manager, {
    json: { outcome, note: 'ผลตรวจเอกสารสมมติ ' + outcome },
  })
  const fileRequest = (area, requestId, kind, actor) => call(`/api/v1/${area}/exam-requests/${requestId}/${kind}`, actor)
  const readHistory = async (actor = otherStudent, query = '') => {
    const response = await call(projectPath + query, actor)
    assert.equal(response.status, 200)
    return response.json()
  }
  const expectNotFound = async (response) => {
    assert.equal(response.status, 404)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.equal(response.headers.get('repr-digest'), null)
    assert.equal((await response.json()).code, 'EXAM_REQUEST_NOT_FOUND')
  }

  // ชุดทดสอบโหลด migration ใหม่จริง พร้อมรูปแบบความปลอดภัยเดิม
  const [definition] = await asDatabaseOwner(async () => (await database.query(`
    SELECT p.prosecdef, p.proconfig, pg_get_userbyid(p.proowner) AS owner,
      has_function_privilege('p32_app', p.oid, 'EXECUTE') AS app_can_execute,
      EXISTS (SELECT 1 FROM aclexplode(p.proacl) AS acl WHERE acl.grantee = 0) AS public_can_execute
    FROM pg_proc AS p
    WHERE p.oid = 'p32.get_exam_request_file(uuid, text, uuid, text)'::regprocedure
  `)).rows)
  assert.deepEqual(definition, {
    prosecdef: true, proconfig: ['search_path=pg_catalog, pg_temp'], owner: 'p32_migrator',
    app_can_execute: true, public_can_execute: false,
  })

  // ฉบับ 1 ส่งด้วยฟังก์ชันชุดก่อน migration แล้วต้องอ่านได้หลังติดตั้ง migration ใหม่
  // down/up ของ migration เก่าเขียนทับฟังก์ชันของ PLAN-13 จึงเก็บนิยามปัจจุบันไว้คืนหลังทดสอบ
  const currentDefinitions = await asDatabaseOwner(async () => (await database.query(`SELECT pg_get_functiondef(target) AS body FROM unnest(ARRAY[
    'p32.list_exam_requests(uuid,text,uuid,uuid)'::regprocedure, 'p32.get_exam_request_file(uuid,text,uuid,text)'::regprocedure]) AS target`)).rows)
  await asMigrator(() => executeMigration(dropExamRequestFileHistory))
  let first
  try {
    const legacySubmit = await submitVersion(1)
    assert.equal(legacySubmit.status, 201)
    first = await legacySubmit.json()
    const [legacy] = (await readHistory()).requests
    assert.equal(Object.hasOwn(legacy, 'fileBytes'), false)
    assert.equal(Object.hasOwn(legacy, 'submittedByName'), false)
  } finally {
    await asMigrator(() => executeMigration(addExamRequestFileHistory))
    await asMigrator(async () => { for (const { body } of currentDefinitions) await database.exec(body) })
  }

  // ฉบับ 1–2 ถูกส่งกลับ ฉบับ 3 รอตรวจ แล้วเอกสารครบ และมีสิทธิ์สอบพร้อมหลักฐาน
  assert.equal((await certifyExam(first.requestId)).status, 204)
  assert.equal((await review(first.requestId, 'changes_requested')).status, 204)
  const secondResponse = await submitVersion(2, first.requestId)
  assert.equal(secondResponse.status, 201)
  const second = await secondResponse.json()
  assert.equal((await certifyExam(second.requestId)).status, 204)
  assert.equal((await review(second.requestId, 'changes_requested')).status, 204)
  assert.equal((await submitVersion(9, first.requestId)).status, 409)
  const thirdResponse = await submitVersion(3, second.requestId)
  assert.equal(thirdResponse.status, 201)
  const third = await thirdResponse.json()
  assert.deepEqual([first, second, third].map(({ versionNumber }) => versionNumber), [1, 2, 3])

  const latestState = async () => (await readHistory()).requests[0]
  assert.equal((await latestState()).status, 'submitted')
  await expectNotFound(await fileRequest('student', third.requestId, 'evidence', otherStudent))
  await expectNotFound(await fileRequest('student', third.requestId, 'certification', otherStudent))
  assert.equal((await certifyExam(third.requestId)).status, 204)
  assert.equal((await review(third.requestId, 'documents_complete')).status, 204)
  assert.equal((await latestState()).status, 'documents_complete')
  assert.equal((await latestState()).fileBytes.evidence, null)
  await expectNotFound(await fileRequest('student', third.requestId, 'evidence', otherStudent))
  assert.equal((await recordExamSimilarity(third.requestId)).status, 204)
  const evidence = fixture('exam v3 eligibility evidence')
  const decided = await call(`/api/v1/course-manager/exam-requests/${third.requestId}/eligibility`, manager, {
    fields: { outcome: 'eligible', note: 'มีสิทธิ์สอบตามหลักฐานสมมติ', authority: 'ประธานหลักสูตรสมมติ', evidence },
  })
  assert.equal(decided.status, 204)

  const expected = [
    { request: third, status: 'eligible', evidence },
    { request: second, status: 'changes_requested', evidence: null },
    { request: first, status: 'changes_requested', evidence: null },
  ]
  const history = (await readHistory()).requests
  assert.deepEqual(history.map(({ requestId }) => requestId), expected.map(({ request }) => request.requestId))
  for (const [index, item] of history.entries()) {
    const { status, evidence: evidencePdf, request } = expected[index]
    const files = versionFiles(request.versionNumber)
    assert.equal(item.status, status)
    assert.equal(item.submittedByName, otherStudent)
    assert.deepEqual(item.fileBytes, {
      form: files.form.length, manuscript: files.manuscript.length, supporting: files.supporting.length,
      certification: signedExamPdf(request.requestId).length, evidence: evidencePdf?.length ?? null,
    })
    for (const [area, actor] of [['student', otherStudent], ['course-manager', manager]]) {
      for (const kind of kinds) {
        const response = await fileRequest(area, item.requestId, kind, actor)
        assert.equal(response.headers.get('content-disposition'),
          `attachment; filename=exam-request-${examProject}-v${item.versionNumber}-${kind}.pdf`)
        assert.deepEqual(await readCheckedPrivateFile(response), files[kind])
      }
      assert.deepEqual(await readCheckedPrivateFile(await fileRequest(area, item.requestId, 'certification', actor)),
        signedExamPdf(item.requestId))
      const evidenceFile = await fileRequest(area, item.requestId, 'evidence', actor)
      if (evidencePdf === null) {
        await expectNotFound(evidenceFile)
      } else {
        assert.equal(evidenceFile.headers.get('content-disposition'),
          `attachment; filename=exam-request-${examProject}-v${item.versionNumber}-evidence.pdf`)
        assert.deepEqual(await readCheckedPrivateFile(evidenceFile), evidencePdf)
      }
    }
  }
  const managerItem = (await (await call('/api/v1/course-manager/exam-requests', manager)).json()).requests
    .find(({ requestId }) => requestId === third.requestId)
  assert.equal(managerItem.fileBytes.evidence, evidence.length)

  // ข้ามกลุ่ม ผู้ดูแลต่างรายวิชา/ภาคเรียน บทบาทอื่น เป้าหมายผิด เอกสารประเมินภายใน และไม่มี session
  for (const kind of [...kinds, 'certification', 'evidence']) {
    await expectNotFound(await fileRequest('student', third.requestId, kind, student))
    await expectNotFound(await fileRequest('course-manager', third.requestId, kind, otherManager))
  }
  await expectNotFound(await fileRequest('student', id(97), 'form', otherStudent))
  assert.equal((await call(projectPath, student)).status, 404)
  for (const path of [`/not-a-request/form`, `/${third.requestId}/assessment`, `/${third.requestId}/appointment`]) {
    const response = await call('/api/v1/student/exam-requests' + path, otherStudent)
    assert.equal(response.status, 400, path)
    assert.equal((await response.json()).code, 'INVALID_EXAM_REQUEST')
  }
  assert.equal((await database.query(
    'SELECT count(*)::int AS count FROM p32.get_exam_request_file($1::uuid, $2::text, $3::uuid, $4::text)',
    [otherStudent, 'student', third.requestId, 'assessment'],
  )).rows[0].count, 0)
  for (const actor of [otherAdvisor, manager]) {
    const response = await fileRequest('student', third.requestId, 'form', actor)
    assert.equal(response.status, 403)
    await response.json()
  }
  const forgedCookie = sessionHeaders(otherStudent).Cookie.replace(/=.*/, '=invalid')
  for (const headers of [{}, { Cookie: forgedCookie }]) {
    const response = await fetch(`${baseUrl}/api/v1/student/exam-requests/${third.requestId}/evidence`, { headers })
    assert.equal(response.status, 401)
    assert.equal(response.headers.get('repr-digest'), null)
    await response.json()
  }
  await assert.rejects(database.query('SELECT evidence_pdf FROM p32.exam_eligibility_decisions'), { code: '42501' })
  await assert.rejects(database.query('SELECT manuscript_pdf FROM p32.exam_requests'), { code: '42501' })

  // ถอนสมาชิก ถอนบทบาท ปิดบัญชี และ session หมดอายุ แล้วคืนค่าเดิม
  const assertDenied = async (status) => {
    const response = await fileRequest('student', first.requestId, 'manuscript', otherStudent)
    assert.equal(response.status, status)
    assert.equal(response.headers.get('repr-digest'), null)
    await response.json()
  }
  await asDatabaseOwner(() => database.query(
    "DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2 AND relationship = 'student'",
    [examProject, otherStudent],
  ))
  try {
    await assertDenied(404)
    assert.equal((await call(projectPath, otherStudent)).status, 404)
  } finally {
    await asDatabaseOwner(() => database.query(
      "INSERT INTO p32.project_participants VALUES ($1, $2, 'student')", [examProject, otherStudent],
    ))
  }
  for (const [change, restore, status] of [
    ["DELETE FROM p32.user_roles WHERE user_id = $1 AND role_code = 'student'",
      "INSERT INTO p32.user_roles (user_id, role_code, assigned_by) VALUES ($1, 'student', $1)", 403],
    ['UPDATE p32.users SET is_active = FALSE WHERE user_id = $1',
      'UPDATE p32.users SET is_active = TRUE WHERE user_id = $1', 401],
  ]) {
    await asDatabaseOwner(() => database.query(change, [otherStudent]))
    try {
      await assertDenied(status)
    } finally {
      await asDatabaseOwner(() => database.query(restore, [otherStudent]))
    }
  }
  const sessionsBefore = await asDatabaseOwner(async () => (await database.query(
    'SELECT session_id, expires_at FROM p32.auth_sessions WHERE user_id = $1 AND revoked_at IS NULL', [otherStudent],
  )).rows)
  await asDatabaseOwner(() => database.query(
    "UPDATE p32.auth_sessions SET expires_at = created_at + interval '1 millisecond' WHERE user_id = $1", [otherStudent],
  ))
  try {
    await assertDenied(401)
  } finally {
    for (const { session_id: sessionId, expires_at: expiresAt } of sessionsBefore) {
      await asDatabaseOwner(() => database.query(
        'UPDATE p32.auth_sessions SET expires_at = $2 WHERE session_id = $1', [sessionId, expiresAt],
      ))
    }
  }
  assert.deepEqual(await readCheckedPrivateFile(await fileRequest('student', first.requestId, 'manuscript', otherStudent)),
    versionFiles(1).manuscript)

  // แบ่งหน้า 23 ฉบับของโครงงานใหม่: หน้าแรก 20 ฉบับ หน้าถัดไป 3 ฉบับ ไม่ซ้ำและไม่ปนกลุ่มอื่น
  const pagedProject = id(41)
  await asDatabaseOwner(async () => {
    await database.query("INSERT INTO p32.projects VALUES ($1, $2, 'PAGED')", [pagedProject, id(11)])
    await database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'student')", [pagedProject, otherStudent])
    await database.query(`
      INSERT INTO p32.exam_requests (project_id, version_number, title, submitted_by, submitted_at, form_pdf, manuscript_pdf, supporting_pdf)
      SELECT $1, n, 'แบ่งหน้า', $2, timestamptz '2026-11-01 08:00+07' + n * interval '1 minute', $3, $3, $3
      FROM generate_series(1, 23) AS n
    `, [pagedProject, otherStudent, fixture('paged')])
  })
  const pagedPath = `/api/v1/student/exam-requests/projects/${pagedProject}`
  const firstPage = await (await call(pagedPath, otherStudent)).json()
  assert.equal(firstPage.requests.length, 20)
  assert.equal(firstPage.nextCursor, firstPage.requests.at(-1).requestId)
  const secondPage = await (await call(`${pagedPath}?after=${firstPage.nextCursor}`, otherStudent)).json()
  assert.deepEqual([...firstPage.requests, ...secondPage.requests].map(({ versionNumber }) => versionNumber),
    Array.from({ length: 23 }, (_, index) => 23 - index))
  assert.equal(secondPage.nextCursor, null)
  assert.ok([...firstPage.requests, ...secondPage.requests].every(({ projectId }) => projectId === pagedProject))
})

// สร้างผลสอบ "ผ่านแบบต้องแก้ไข" ของโครงงานใหม่ด้วยข้อมูลสมมติ ให้ examiner อยู่ในกรรมการ และ advisor เป็นที่ปรึกษา
async function createPassedWithRevisions(project, label) {
  const filePdf = Buffer.from('%PDF-1.7\n' + label + ' exam fixture\n%%EOF\n')
  return asDatabaseOwner(async () => {
    await database.query('INSERT INTO p32.projects VALUES ($1, $2, $3)', [project, id(11), label])
    await database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'advisor')",
      [project, otherStudent, advisor])
    const { rows: [{ request_id: requestId }] } = await database.query(`
      INSERT INTO p32.exam_requests (project_id, title, submitted_by, form_pdf, manuscript_pdf, supporting_pdf)
      VALUES ($1, 'คำขอสอบสมมติ', $2, $3, $3, $3) RETURNING request_id`, [project, otherStudent, filePdf])
    await database.query(`INSERT INTO p32.exam_document_reviews (request_id, outcome, note, recorded_by)
      VALUES ($1, 'documents_complete', 'เอกสารครบสมมติ', $2)`, [requestId, manager])
    await database.query(`INSERT INTO p32.exam_eligibility_decisions (request_id, outcome, authority, note, recorded_by, evidence_pdf)
      VALUES ($1, 'eligible', 'ผู้มีอำนาจสมมติ', 'มีสิทธิ์สอบ', $2, $3)`, [requestId, manager, filePdf])
    await database.query(`INSERT INTO p32.exam_schedule_revisions (request_id, revision, exam_date, start_time, room, recorded_by, appointment_pdf)
      VALUES ($1, 1, DATE '2026-11-20', TIME '09:00', 'ห้องสอบสมมติ', $2, $3)`, [requestId, manager, filePdf])
    await database.query(`INSERT INTO p32.exam_schedule_members (request_id, revision, position, member_role, display_name, user_id)
      VALUES ($1, 1, 1, 'chair', 'ประธานสมมติ', $2), ($1, 1, 2, 'advisor', 'ที่ปรึกษาสมมติ', $3)`, [requestId, examiner, advisor])
    await database.query(`INSERT INTO p32.exam_results (request_id, schedule_revision, outcome, note, recorded_by, assessment_pdf)
      VALUES ($1, 1, 'passed_with_revisions', 'แก้ไขตามรายการ', $2, $3)`, [requestId, manager, filePdf])
    return requestId
  })
}

test('TC18 HIST-01/04 serves every exam correction version with item reviews to the scoped roles', async () => {
  const fixture = (label) => Buffer.from('%PDF-1.7\n' + label + '\n%%EOF\n')
  const project = id(43)
  const requestId = await createPassedWithRevisions(project, 'CORR-HIST')
  const path = (area, suffix = '') => `/api/v1/${area}/exam-corrections/${requestId}${suffix}`
  const call = (target, actor, { fields, json, headers = {} } = {}) => {
    let body
    if (fields) {
      body = new FormData()
      for (const [name, value] of Object.entries(fields)) {
        body.append(name, Buffer.isBuffer(value) ? new Blob([value], { type: 'application/pdf' }) : value)
      }
    }
    return fetch(baseUrl + target, {
      method: fields || json ? 'POST' : 'GET',
      headers: { Origin: webOrigin, ...sessionHeaders(actor), ...(json && { 'Content-Type': 'application/json' }), ...headers },
      body: json ? JSON.stringify(json) : body,
    })
  }
  const submit = (previous, label) => call(path('student', '/versions'), otherStudent, {
    fields: { previous: String(previous), note: 'สรุปการแก้ไขสมมติ ' + label, pdf: fixture(label) },
  })
  const review = (version, outcomes) => call(path('advisor', `/versions/${version}/review`), advisor, {
    json: { items: outcomes.map((outcome, index) => ({
      itemNumber: index + 1, outcome, ...(outcome === 'changes_required' && { note: `แก้ข้อ ${index + 1} ฉบับ ${version}` }),
    })) },
  })
  const read = async (area, actor, query = '') => {
    const response = await call(path(area, query), actor)
    assert.equal(response.status, 200)
    return response.json()
  }
  const expectNotFound = async (response) => {
    assert.equal(response.status, 404)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.equal(response.headers.get('repr-digest'), null)
    assert.equal((await response.json()).code, 'EXAM_CORRECTION_NOT_FOUND')
  }
  assert.equal((await call(path('course-manager', '/items'), manager, { json: { items: ['ปรับบทที่ 2', 'เพิ่มแหล่งอ้างอิง'] } })).status, 204)

  // ฉบับ 1 ส่งก่อนติดตั้ง migration แล้วต้องอ่านได้หลังติดตั้ง
  // ฟังก์ชันที่ PLAN-14 ต่อเติมต้องถอดก่อนสลับ migration เก่า แล้วติดตั้งคืนตามลำดับ
  await asMigrator(() => executeMigration(dropEmailExtension))
  await asMigrator(() => executeMigration(dropPlan10))
  await asMigrator(() => executeMigration(dropPlan14))
  await asMigrator(() => executeMigration(dropExamCorrectionFileHistory))
  try {
    assert.equal((await submit(0, 'correction v1')).status, 201)
    const [legacy] = (await read('student', otherStudent)).versions
    assert.equal(Object.hasOwn(legacy, 'pdfBytes'), false)
    assert.equal(Object.hasOwn(legacy, 'submittedByName'), false)
  } finally {
    await asMigrator(() => executeMigration(addExamCorrectionFileHistory))
    await asMigrator(() => executeMigration(addPlan14))
    await asMigrator(() => executeMigration(addPlan10))
    await asMigrator(() => executeMigration(extendEmailNotifications))
  }

  // ฉบับ 1–2 ส่งกลับ ฉบับ 3 รอตรวจแล้วผ่านทุกข้อ ลำดับส่ง/ตรวจเดิมยังบังคับ
  assert.equal((await review(1, ['accepted', 'changes_required'])).status, 204)
  assert.equal((await submit(0, 'stale')).status, 409)
  assert.equal((await submit(1, 'correction v2')).status, 201)
  assert.equal((await review(1, ['accepted', 'accepted'])).status, 409)
  assert.equal((await review(2, ['changes_required', 'changes_required'])).status, 204)
  assert.equal((await submit(2, 'correction v3')).status, 201)
  assert.equal((await read('student', otherStudent)).versions[0].status, 'pending')
  assert.equal((await submit(3, 'too early')).status, 409)
  assert.equal((await review(3, ['accepted'])).status, 400)
  assert.equal((await review(3, ['accepted', 'accepted'])).status, 204)
  assert.equal((await submit(3, 'after acceptance')).status, 409)

  const expected = [
    { version: 3, status: 'accepted', checks: [['accepted', null], ['accepted', null]] },
    { version: 2, status: 'changes_required', checks: [['changes_required', 'แก้ข้อ 1 ฉบับ 2'], ['changes_required', 'แก้ข้อ 2 ฉบับ 2']] },
    { version: 1, status: 'changes_required', checks: [['accepted', null], ['changes_required', 'แก้ข้อ 2 ฉบับ 1']] },
  ]
  const scopedReaders = [['student', otherStudent], ['advisor', advisor], ['course-manager', manager], ['examiner', examiner]]
  for (const [area, actor] of scopedReaders) {
    const history = await read(area, actor)
    assert.deepEqual(history.items.map(({ itemNumber }) => itemNumber), [1, 2])
    assert.deepEqual(history.versions.map(({ version }) => version), [3, 2, 1])
    for (const [index, item] of history.versions.entries()) {
      const { version, status, checks } = expected[index]
      const pdf = fixture('correction v' + version)
      assert.equal(item.status, status)
      assert.equal(item.submittedByName, otherStudent)
      assert.equal(item.pdfBytes, pdf.length)
      assert.equal(item.reviewer, advisor)
      assert.deepEqual(item.checks.map(({ itemNumber, outcome, note }) => [itemNumber, outcome, note]),
        checks.map(([outcome, note], position) => [position + 1, outcome, note]))
      const file = await call(path(area, `/versions/${version}/pdf`), actor)
      assert.equal(file.headers.get('content-disposition'), `attachment; filename=exam-correction-${requestId}-v${version}.pdf`)
      assert.deepEqual(await readCheckedPrivateFile(file), pdf)
    }
  }
  const upper = await call(`/api/v1/student/exam-corrections/${requestId.toUpperCase()}/versions/1/pdf`, otherStudent)
  assert.equal(upper.headers.get('content-disposition'), `attachment; filename=exam-correction-${requestId}-v1.pdf`)
  await upper.arrayBuffer()

  // ข้ามกลุ่ม ผู้ไม่ได้รับมอบหมาย บทบาทอื่น เป้าหมายผิด และไม่มี session
  await expectNotFound(await call(path('student', '/versions/1/pdf'), student))
  await expectNotFound(await call(path('advisor', '/versions/1/pdf'), otherAdvisor))
  await expectNotFound(await call(path('course-manager', '/versions/1/pdf'), otherManager))
  await expectNotFound(await call(path('examiner', '/versions/1/pdf'), otherExaminer))
  await expectNotFound(await call(path('student', '/versions/99/pdf'), otherStudent))
  await expectNotFound(await call(`/api/v1/student/exam-corrections/${id(96)}/versions/1/pdf`, otherStudent))
  for (const target of [path('student', '/versions/0/pdf'), path('student', '/versions/01/pdf'),
    path('student', '/versions/x/pdf'), '/api/v1/student/exam-corrections/not-a-request/versions/1/pdf']) {
    const response = await call(target, otherStudent)
    assert.equal(response.status, 400, target)
    assert.equal((await response.json()).code, 'INVALID_EXAM_CORRECTION')
  }
  for (const actor of [advisor, manager]) {
    const response = await call(path('student', '/versions/1/pdf'), actor)
    assert.equal(response.status, 403)
    await response.json()
  }
  const forgedCookie = sessionHeaders(otherStudent).Cookie.replace(/=.*/, '=invalid')
  for (const headers of [{}, { Cookie: forgedCookie }]) {
    const response = await fetch(baseUrl + path('student', '/versions/1/pdf'), { headers })
    assert.equal(response.status, 401)
    assert.equal(response.headers.get('repr-digest'), null)
    await response.json()
  }

  // ถอนสมาชิก ถอนที่ปรึกษา ถอนกรรมการ ถอนบทบาท ปิดบัญชี และ session หมดอายุ แล้วคืนค่าเดิม
  const assertStatus = async (area, actor, status) => {
    const response = await call(path(area, '/versions/2/pdf'), actor)
    assert.equal(response.status, status, area)
    assert.equal(response.headers.get('repr-digest'), null)
    await response.json()
  }
  for (const [change, restore, area, actor] of [
    ["DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2 AND relationship = 'student'",
      "INSERT INTO p32.project_participants VALUES ($1, $2, 'student')", 'student', otherStudent],
    ["DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2 AND relationship = 'advisor'",
      "INSERT INTO p32.project_participants VALUES ($1, $2, 'advisor')", 'advisor', advisor],
  ]) {
    await asDatabaseOwner(() => database.query(change, [project, actor]))
    try {
      await assertStatus(area, actor, 404)
      assert.equal((await call(path(area), actor)).status, 404)
    } finally {
      await asDatabaseOwner(() => database.query(restore, [project, actor]))
    }
  }
  const committee = await asDatabaseOwner(async () => (await database.query(
    'DELETE FROM p32.exam_schedule_members WHERE request_id = $1 AND user_id = $2 RETURNING *', [requestId, examiner],
  )).rows[0])
  try {
    await assertStatus('examiner', examiner, 404)
  } finally {
    await asDatabaseOwner(() => database.query(
      'INSERT INTO p32.exam_schedule_members (request_id, revision, position, member_role, display_name, user_id) VALUES ($1, $2, $3, $4, $5, $6)',
      [committee.request_id, committee.revision, committee.position, committee.member_role, committee.display_name, committee.user_id],
    ))
  }
  for (const [change, restore, status] of [
    ["DELETE FROM p32.user_roles WHERE user_id = $1 AND role_code = 'student'",
      "INSERT INTO p32.user_roles (user_id, role_code, assigned_by) VALUES ($1, 'student', $1)", 403],
    ['UPDATE p32.users SET is_active = FALSE WHERE user_id = $1',
      'UPDATE p32.users SET is_active = TRUE WHERE user_id = $1', 401],
  ]) {
    await asDatabaseOwner(() => database.query(change, [otherStudent]))
    try {
      await assertStatus('student', otherStudent, status)
    } finally {
      await asDatabaseOwner(() => database.query(restore, [otherStudent]))
    }
  }
  const sessionsBefore = await asDatabaseOwner(async () => (await database.query(
    'SELECT session_id, expires_at FROM p32.auth_sessions WHERE user_id = $1 AND revoked_at IS NULL', [otherStudent],
  )).rows)
  await asDatabaseOwner(() => database.query(
    "UPDATE p32.auth_sessions SET expires_at = created_at + interval '1 millisecond' WHERE user_id = $1", [otherStudent],
  ))
  try {
    await assertStatus('student', otherStudent, 401)
  } finally {
    for (const { session_id: sessionId, expires_at: expiresAt } of sessionsBefore) {
      await asDatabaseOwner(() => database.query(
        'UPDATE p32.auth_sessions SET expires_at = $2 WHERE session_id = $1', [sessionId, expiresAt],
      ))
    }
  }
  assert.deepEqual(await readCheckedPrivateFile(await call(path('student', '/versions/2/pdf'), otherStudent)), fixture('correction v2'))
  await assert.rejects(database.query('SELECT pdf FROM p32.exam_correction_versions'), { code: '42501' })

  // แบ่งหน้า 12 ฉบับของคำขอใหม่: หน้าแรก 10 ฉบับ หน้าถัดไป 2 ฉบับ ไม่ซ้ำและไม่ปนคำขออื่น
  const pagedProject = id(44)
  const pagedRequest = await createPassedWithRevisions(pagedProject, 'CORR-PAGED')
  await asDatabaseOwner(async () => {
    await database.query(`INSERT INTO p32.exam_correction_items (request_id, item_number, instruction, recorded_by)
      VALUES ($1, 1, 'แก้ไขสมมติ', $2)`, [pagedRequest, manager])
    await database.query(`INSERT INTO p32.exam_correction_versions (request_id, version, submitted_by, submitted_at, note, pdf)
      SELECT $1, n, $2, timestamptz '2026-11-21 08:00+07' + n * interval '1 minute', 'ฉบับ ' || n, $3
      FROM generate_series(1, 12) AS n`, [pagedRequest, otherStudent, fixture('paged correction')])
    await database.query(`INSERT INTO p32.exam_correction_reviews (request_id, version, reviewed_by, accepted)
      SELECT $1, n, $2, FALSE FROM generate_series(1, 11) AS n`, [pagedRequest, advisor])
    await database.query(`INSERT INTO p32.exam_correction_review_items (request_id, version, item_number, outcome, note)
      SELECT $1, n, 1, 'changes_required', 'แก้ฉบับ ' || n FROM generate_series(1, 11) AS n`, [pagedRequest])
  })
  const pagedPath = `/api/v1/student/exam-corrections/${pagedRequest}`
  const firstPage = await (await call(pagedPath, otherStudent)).json()
  assert.equal(firstPage.versions.length, 10)
  assert.equal(firstPage.nextBefore, 3)
  const secondPage = await (await call(`${pagedPath}?before=${firstPage.nextBefore}`, otherStudent)).json()
  assert.deepEqual([...firstPage.versions, ...secondPage.versions].map(({ version }) => version),
    Array.from({ length: 12 }, (_, index) => 12 - index))
  assert.equal(secondPage.nextBefore, null)
  assert.deepEqual(secondPage.versions.map(({ checks }) => checks[0].note), ['แก้ฉบับ 2', 'แก้ฉบับ 1'])
})

test('TC18 AC-18-01 HIST-01/04 serves every thesis version with checklist, endorsement and binding decision to the scoped roles', async () => {
  const fixture = (label) => Buffer.from('%PDF-1.7\n' + label + '\n%%EOF\n')
  const project = id(45)
  const requestId = await createPassedWithRevisions(project, 'THESIS-HIST')
  const path = (area, suffix = '') => `/api/v1/${area}/theses/${requestId}${suffix}`
  const call = (target, actor, { fields, json, headers = {} } = {}) => {
    let body
    if (fields) {
      body = new FormData()
      for (const [name, value] of Object.entries(fields)) {
        body.append(name, Buffer.isBuffer(value) ? new Blob([value], { type: 'application/pdf' }) : value)
      }
    }
    return fetch(baseUrl + target, {
      method: fields || json ? 'POST' : 'GET',
      headers: { Origin: webOrigin, ...sessionHeaders(actor), ...(json && { 'Content-Type': 'application/json' }), ...headers },
      body: json ? JSON.stringify(json) : body,
    })
  }
  const labels = ['ส่วนนำและสารบัญ', 'เนื้อหาบทที่ 1–5', 'การอ้างอิงและบรรณานุกรม', 'ภาคผนวกและประวัติผู้เขียน', 'รูปแบบและการจัดหน้า']
  const note = (version, itemNumber) => `หมายเหตุข้อ ${itemNumber} ฉบับ ${version}`
  const items = (version, outcomes) => outcomes.map((outcome, index) => ({
    itemNumber: index + 1, outcome, ...(outcome !== 'passed' && { note: note(version, index + 1) }),
  }))
  const submit = (previous, label) => call(path('student', '/versions'), otherStudent, {
    fields: { previous: String(previous), pdf: fixture(label) },
  })
  const review = (version, outcomes, actor = advisor) => call(path('advisor', `/versions/${version}/review`), actor, {
    json: { items: items(version, outcomes) },
  })
  const decide = (version, json, actor = manager) => call(path('course-manager', `/versions/${version}/binding-decision`), actor, { json })
  const read = async (area, actor, query = '') => {
    const response = await call(path(area, query), actor)
    assert.equal(response.status, 200)
    return response.json()
  }
  const expectNotFound = async (response) => {
    assert.equal(response.status, 404)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.equal(response.headers.get('repr-digest'), null)
    assert.equal((await response.json()).code, 'THESIS_NOT_AVAILABLE')
  }
  const allPassed = ['passed', 'passed', 'passed', 'passed', 'passed']

  // เงื่อนไขเดิม: ผลสอบแบบต้องแก้ต้องผ่านการตรวจแก้ก่อนส่งเล่ม
  await expectNotFound(await submit(0, 'thesis before corrections'))
  const correctionPath = `/api/v1/student/exam-corrections/${requestId}`
  assert.equal((await call(`/api/v1/course-manager/exam-corrections/${requestId}/items`, manager, { json: { items: ['แก้บทสรุป'] } })).status, 204)
  assert.equal((await call(correctionPath + '/versions', otherStudent, {
    fields: { previous: '0', note: 'แก้แล้ว', pdf: fixture('correction for thesis') },
  })).status, 201)
  await expectNotFound(await submit(0, 'thesis before correction review'))
  assert.equal((await call(`/api/v1/advisor/exam-corrections/${requestId}/versions/1/review`, advisor, {
    json: { items: [{ itemNumber: 1, outcome: 'accepted' }] },
  })).status, 204)

  // ฉบับ 1 ส่งก่อนติดตั้ง migration แล้วต้องอ่านได้หลังติดตั้ง
  // ฟังก์ชันที่ PLAN-14 ต่อเติมต้องถอดก่อนสลับ migration เก่า แล้วติดตั้งคืนตามลำดับ
  await asMigrator(() => executeMigration(dropEmailExtension))
  await asMigrator(() => executeMigration(dropPlan10))
  await asMigrator(() => executeMigration(dropPlan14))
  await asMigrator(() => executeMigration(dropThesisFileHistory))
  try {
    assert.equal((await submit(0, 'thesis v1')).status, 201)
    const [legacy] = (await read('student', otherStudent)).versions
    assert.equal(Object.hasOwn(legacy, 'pdfBytes'), false)
    assert.equal(Object.hasOwn(legacy, 'submittedByName'), false)
    assert.equal(legacy.status, 'pending')
    assert.equal(legacy.bindingDecision, null)
  } finally {
    await asMigrator(() => executeMigration(addThesisFileHistory))
    await asMigrator(() => executeMigration(addPlan14))
    await asMigrator(() => executeMigration(addPlan10))
    await asMigrator(() => executeMigration(extendEmailNotifications))
  }

  // ก่อนมีการรับรอง ผู้ดูแลรายวิชายังไม่เห็นเล่มและเปิดไฟล์ไม่ได้
  const managerQueue = async () => (await (await call('/api/v1/course-manager/theses', manager)).json())
    .requests.map((item) => item.requestId)
  await expectNotFound(await call(path('course-manager'), manager))
  await expectNotFound(await call(path('course-manager', '/versions/1/pdf'), manager))
  assert.equal((await managerQueue()).includes(requestId), false)
  assert.equal((await call(path('advisor', '/versions/1/review'), advisor, { json: { items: items(1, allPassed).slice(0, 4) } })).status, 400)
  assert.equal((await review(1, Array(5).fill('not_applicable'))).status, 400)
  assert.equal((await review(1, ['passed', 'changes_required', 'passed', 'passed', 'passed'])).status, 204)
  assert.equal((await review(1, allPassed)).status, 409)
  await expectNotFound(await call(path('course-manager', '/versions/1/pdf'), manager))

  // ฉบับ 2 ได้รับรอง ผู้ดูแลเห็นเฉพาะฉบับที่รับรอง และส่งกลับจากการพิจารณาเข้าเล่ม
  assert.equal((await submit(0, 'stale thesis')).status, 409)
  assert.equal((await submit(1, 'thesis v2')).status, 201)
  assert.equal((await review(1, allPassed)).status, 409)
  assert.equal((await review(2, ['passed', 'passed', 'passed', 'not_applicable', 'passed'])).status, 204)
  assert.equal((await submit(2, 'before binding decision')).status, 409)
  assert.deepEqual((await read('course-manager', manager)).versions.map(({ version }) => version), [2])
  assert.equal((await managerQueue()).includes(requestId), true)
  assert.equal((await decide(1, { outcome: 'approved' })).status, 409)
  assert.equal((await decide(2, { outcome: 'changes_required' })).status, 400)
  assert.equal((await decide(2, { outcome: 'changes_required', note: 'ส่งกลับฉบับ 2' })).status, 204)
  assert.equal((await decide(2, { outcome: 'approved' })).status, 409)

  // ฉบับ 3 ต้องตรวจและรับรองใหม่ ผลของฉบับ 2 ไม่ถูกยกมาใช้
  assert.equal((await submit(2, 'thesis v3')).status, 201)
  assert.deepEqual((await read('course-manager', manager)).versions.map(({ version }) => version), [2])
  await expectNotFound(await call(path('course-manager', '/versions/3/pdf'), manager))
  assert.equal((await decide(3, { outcome: 'approved' })).status, 409)
  const [pendingThird] = (await read('student', otherStudent)).versions
  assert.deepEqual([pendingThird.status, pendingThird.checks, pendingThird.bindingDecision], ['pending', null, null])
  assert.equal((await review(3, allPassed)).status, 204)
  assert.equal((await decide(3, { outcome: 'approved' })).status, 204)
  assert.equal((await submit(3, 'after approval')).status, 409)

  const expected = {
    3: { status: 'endorsed', outcomes: allPassed, binding: ['approved', null] },
    2: { status: 'endorsed', outcomes: ['passed', 'passed', 'passed', 'not_applicable', 'passed'], binding: ['changes_required', 'ส่งกลับฉบับ 2'] },
    1: { status: 'changes_required', outcomes: ['passed', 'changes_required', 'passed', 'passed', 'passed'], binding: null },
  }
  const readers = [['student', otherStudent, [3, 2, 1]], ['advisor', advisor, [3, 2, 1]], ['course-manager', manager, [3, 2]]]
  for (const [area, actor, visible] of readers) {
    const history = await read(area, actor)
    assert.deepEqual(history.versions.map(({ version }) => version), visible)
    assert.deepEqual(history.checklist.map(({ label }) => label), labels)
    for (const item of history.versions) {
      const { status, outcomes, binding } = expected[item.version]
      const pdf = fixture('thesis v' + item.version)
      assert.equal(item.status, status)
      assert.equal(item.submittedByName, otherStudent)
      assert.equal(item.pdfBytes, pdf.length)
      assert.equal(item.reviewer, advisor)
      assert.ok(Number.isFinite(Date.parse(item.reviewedAt)))
      assert.equal(item.checklistRevision, 'p32-dev-v1')
      assert.deepEqual(item.checks.map(({ itemNumber, label, outcome, note: text }) => [itemNumber, label, outcome, text]),
        outcomes.map((outcome, index) => [index + 1, labels[index], outcome, outcome === 'passed' ? null : note(item.version, index + 1)]))
      assert.deepEqual(item.bindingDecision && [item.bindingDecision.outcome, item.bindingDecision.note], binding)
      if (binding) assert.equal(item.bindingDecision.decider, manager)
      const file = await call(path(area, `/versions/${item.version}/pdf`), actor)
      assert.equal(file.headers.get('content-disposition'), `attachment; filename=thesis-${requestId}-v${item.version}.pdf`)
      assert.deepEqual(await readCheckedPrivateFile(file), pdf)
    }
  }
  const upper = await call(`/api/v1/student/theses/${requestId.toUpperCase()}/versions/1/pdf`, otherStudent)
  assert.equal(upper.headers.get('content-disposition'), `attachment; filename=thesis-${requestId}-v1.pdf`)
  await upper.arrayBuffer()
  await expectNotFound(await call(path('course-manager', '/versions/1/pdf'), manager))

  // ข้ามกลุ่ม ข้ามภาคเรียน ฉบับ/เป้าหมายผิด บทบาทอื่น และไม่มี session
  await expectNotFound(await call(path('student', '/versions/2/pdf'), student))
  await expectNotFound(await call(path('student'), student))
  await expectNotFound(await call(path('advisor', '/versions/2/pdf'), otherAdvisor))
  await expectNotFound(await call(path('course-manager', '/versions/2/pdf'), otherManager))
  await expectNotFound(await call(path('course-manager'), otherManager))
  await expectNotFound(await call(path('student', '/versions/99/pdf'), otherStudent))
  await expectNotFound(await call(`/api/v1/student/theses/${id(95)}/versions/1/pdf`, otherStudent))
  for (const target of [path('student', '/versions/0/pdf'), path('student', '/versions/01/pdf'),
    path('student', '/versions/x/pdf'), path('student', '?before=0'), '/api/v1/student/theses/not-a-request/versions/1/pdf']) {
    const response = await call(target, otherStudent)
    assert.equal(response.status, 400, target)
    assert.equal((await response.json()).code, 'INVALID_THESIS_REVIEW')
  }
  for (const [area, actor] of [['student', advisor], ['advisor', manager], ['course-manager', otherStudent]]) {
    const response = await call(path(area, '/versions/2/pdf'), actor)
    assert.equal(response.status, 403, area)
    await response.json()
  }
  const forgedCookie = sessionHeaders(otherStudent).Cookie.replace(/=.*/, '=invalid')
  for (const headers of [{}, { Cookie: forgedCookie }]) {
    const response = await fetch(baseUrl + path('student', '/versions/2/pdf'), { headers })
    assert.equal(response.status, 401)
    assert.equal(response.headers.get('repr-digest'), null)
    await response.json()
  }
  await assert.rejects(database.query('SELECT pdf FROM p32.thesis_versions'), { code: '42501' })
  await assert.rejects(database.query('SELECT checks FROM p32.thesis_reviews'), { code: '42501' })

  // ถอนสมาชิก ที่ปรึกษา การดูแลรายวิชา บทบาท และปิดบัญชี แล้วคืนค่าเดิม
  const assertDenied = async (area, actor, status) => {
    for (const suffix of ['/versions/2/pdf', '']) {
      const response = await call(path(area, suffix), actor)
      assert.equal(response.status, status, area + suffix)
      assert.equal(response.headers.get('repr-digest'), null)
      await response.json()
    }
  }
  const roleRevocation = (role, area, actor) => [
    `DELETE FROM p32.user_roles WHERE user_id = $1 AND role_code = '${role}'`,
    `INSERT INTO p32.user_roles (user_id, role_code, assigned_by) VALUES ($1, '${role}', $1)`, [actor], area, actor, 403,
  ]
  const accountRevocation = (area, actor) => [
    'UPDATE p32.users SET is_active = FALSE WHERE user_id = $1',
    'UPDATE p32.users SET is_active = TRUE WHERE user_id = $1', [actor], area, actor, 401,
  ]
  const revocations = [
    ["DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2 AND relationship = 'student'",
      "INSERT INTO p32.project_participants VALUES ($1, $2, 'student')", [project, otherStudent], 'student', otherStudent, 404],
    ["DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2 AND relationship = 'advisor'",
      "INSERT INTO p32.project_participants VALUES ($1, $2, 'advisor')", [project, advisor], 'advisor', advisor, 404],
    ['DELETE FROM p32.course_manager_assignments WHERE course_offering_id = $1 AND user_id = $2',
      'INSERT INTO p32.course_manager_assignments VALUES ($1, $2)', [id(11), manager], 'course-manager', manager, 404],
    roleRevocation('student', 'student', otherStudent),
    roleRevocation('advisor', 'advisor', advisor),
    roleRevocation('course_manager', 'course-manager', manager),
    accountRevocation('student', otherStudent),
    accountRevocation('course-manager', manager),
  ]
  for (const [change, restore, values, area, actor, status] of revocations) {
    await asDatabaseOwner(() => database.query(change, values))
    try {
      await assertDenied(area, actor, status)
    } finally {
      await asDatabaseOwner(() => database.query(restore, values))
    }
  }
  const sessionsBefore = await asDatabaseOwner(async () => (await database.query(
    'SELECT session_id, expires_at FROM p32.auth_sessions WHERE user_id = $1 AND revoked_at IS NULL', [otherStudent],
  )).rows)
  await asDatabaseOwner(() => database.query(
    "UPDATE p32.auth_sessions SET expires_at = created_at + interval '1 millisecond' WHERE user_id = $1", [otherStudent],
  ))
  try {
    await assertDenied('student', otherStudent, 401)
  } finally {
    for (const { session_id: sessionId, expires_at: expiresAt } of sessionsBefore) {
      await asDatabaseOwner(() => database.query(
        'UPDATE p32.auth_sessions SET expires_at = $2 WHERE session_id = $1', [sessionId, expiresAt],
      ))
    }
  }
  assert.deepEqual(await readCheckedPrivateFile(await call(path('course-manager', '/versions/3/pdf'), manager)), fixture('thesis v3'))

  // แบ่งหน้า 12 ฉบับ: รุ่นเช็กลิสต์และชื่อข้อเดิมคืนตามที่บันทึก ผู้ดูแลไม่เห็นฉบับ 5 ที่ไม่ได้รับรอง
  const pagedRequest = await createPassedWithRevisions(id(46), 'THESIS-PAGED')
  await asDatabaseOwner(async () => {
    await database.query(`INSERT INTO p32.exam_correction_items (request_id, item_number, instruction, recorded_by)
      VALUES ($1, 1, 'แก้ไขสมมติ', $2)`, [pagedRequest, manager])
    await database.query(`INSERT INTO p32.exam_correction_versions (request_id, version, submitted_by, note, pdf)
      VALUES ($1, 1, $2, 'แก้แล้ว', $3)`, [pagedRequest, otherStudent, fixture('paged correction')])
    await database.query('INSERT INTO p32.exam_correction_reviews (request_id, version, reviewed_by, accepted) VALUES ($1, 1, $2, TRUE)',
      [pagedRequest, advisor])
    await database.query(`INSERT INTO p32.thesis_versions (request_id, version, submitted_by, submitted_at, pdf)
      SELECT $1, n, $2, timestamptz '2026-11-25 08:00+07' + n * interval '1 minute', $3 FROM generate_series(1, 12) AS n`,
    [pagedRequest, otherStudent, fixture('paged thesis')])
    await database.query(`INSERT INTO p32.thesis_reviews (request_id, version, reviewed_by, endorsed, checklist_revision, checks)
      SELECT $1, n, $2, n <> 5, CASE WHEN n = 2 THEN 'legacy-v0' ELSE 'p32-dev-v1' END, CASE n
        WHEN 1 THEN '[{"itemNumber":1,"outcome":"passed","note":null}]'::jsonb
        WHEN 2 THEN '[{"itemNumber":1,"label":"ชื่อรายการรุ่นเก่า","outcome":"passed","note":null}]'::jsonb
        WHEN 5 THEN '[{"itemNumber":1,"label":"ส่วนนำและสารบัญ","outcome":"changes_required","note":"แก้"}]'::jsonb
        ELSE '[{"itemNumber":1,"label":"ส่วนนำและสารบัญ","outcome":"passed","note":null}]'::jsonb END
      FROM generate_series(1, 12) AS n`, [pagedRequest, advisor])
    await database.query(`INSERT INTO p32.thesis_binding_decisions (request_id, version, outcome, note, decided_by)
      SELECT $1, n, 'changes_required', 'ส่งกลับ ' || n, $2 FROM generate_series(1, 11) AS n WHERE n <> 5`, [pagedRequest, manager])
  })
  for (const [area, actor, firstExpected, secondExpected] of [
    ['student', otherStudent, [12, 11, 10, 9, 8, 7, 6, 5, 4, 3], [2, 1]],
    ['advisor', advisor, [12, 11, 10, 9, 8, 7, 6, 5, 4, 3], [2, 1]],
    ['course-manager', manager, [12, 11, 10, 9, 8, 7, 6, 4, 3, 2], [1]],
  ]) {
    const pagedPath = `/api/v1/${area}/theses/${pagedRequest}`
    const firstPage = await (await call(pagedPath, actor)).json()
    assert.deepEqual(firstPage.versions.map(({ version }) => version), firstExpected, area)
    assert.equal(firstPage.nextBefore, firstExpected.at(-1))
    const secondPage = await (await call(`${pagedPath}?before=${firstPage.nextBefore}`, actor)).json()
    assert.deepEqual(secondPage.versions.map(({ version }) => version), secondExpected, area)
    assert.equal(secondPage.nextBefore, null)
    const all = [...firstPage.versions, ...secondPage.versions]
    const first = all.find(({ version }) => version === 1)
    assert.equal(Object.hasOwn(first.checks[0], 'label'), false)
    const second = all.find(({ version }) => version === 2)
    if (second) {
      assert.equal(second.checklistRevision, 'legacy-v0')
      assert.equal(second.checks[0].label, 'ชื่อรายการรุ่นเก่า')
    }
  }
})

test('TC18 HIST-01/04/05 serves every appointment evidence revision to current members only', async () => {
  const fixture = (label) => Buffer.from('%PDF-1.7\nappointment ' + label + '\n%%EOF\n')
  // โครงงานใหม่ที่ otherStudent เป็นสมาชิกและ advisor เป็นที่ปรึกษา พร้อมคำขอสอบที่มีสิทธิ์สอบแต่ยังไม่มีผลสอบ
  const project = id(47)
  const emptyProject = id(48)
  const createEligibleRequest = (projectId, label) => asDatabaseOwner(async () => {
    await database.query('INSERT INTO p32.projects VALUES ($1, $2, $3)', [projectId, id(11), label])
    await database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'advisor')",
      [projectId, otherStudent, advisor])
    const { rows: [{ request_id: requestId }] } = await database.query(`
      INSERT INTO p32.exam_requests (project_id, title, submitted_by, form_pdf, manuscript_pdf, supporting_pdf)
      VALUES ($1, 'คำขอสอบสมมติ', $2, $3, $3, $3) RETURNING request_id`, [projectId, otherStudent, fixture(label)])
    await database.query(`INSERT INTO p32.exam_document_reviews (request_id, outcome, note, recorded_by)
      VALUES ($1, 'documents_complete', 'เอกสารครบสมมติ', $2)`, [requestId, manager])
    await database.query(`INSERT INTO p32.exam_eligibility_decisions (request_id, outcome, authority, note, recorded_by, evidence_pdf)
      VALUES ($1, 'eligible', 'ผู้มีอำนาจสมมติ', 'มีสิทธิ์สอบ', $2, $3)`, [requestId, manager, fixture(label)])
    return requestId
  })
  const requestId = await createEligibleRequest(project, 'APPOINT-HIST')
  const emptyRequest = await createEligibleRequest(emptyProject, 'APPOINT-NONE')

  const get = (path, actor, headers = {}) => fetch(baseUrl + path, {
    headers: { Origin: webOrigin, ...sessionHeaders(actor), ...headers },
  })
  const listPath = (target, query = '') => `/api/v1/student/exam-schedules/${target}/appointment${query}`
  const filePath = (area, revision, target = requestId) => `/api/v1/${area}/exam-schedules/${target}/appointment/${revision}`
  const files = { 1: fixture('rev 1'), 2: fixture('rev 2 longer'), 3: fixture('rev 3 even longer') }
  const save = async (revision, chair) => {
    const body = new FormData()
    const fields = {
      revision: String(revision - 1), examDate: `2027-02-0${revision}`, startTime: '10:00', room: 'ห้องสอบสมมติ ' + revision,
      committee: JSON.stringify([
        { role: 'chair', name: 'ประธานสมมติ ' + revision, username: chair, affiliation: 'internal_program' },
        { role: 'member', name: 'กรรมการในหลักสูตรสมมติ 1', affiliation: 'internal_program' },
        { role: 'member', name: 'กรรมการในหลักสูตรสมมติ 2', affiliation: 'internal_program' },
        { role: 'advisor', name: 'ที่ปรึกษาสมมติ', username: advisor, affiliation: 'internal_program' },
      ]),
      confirmed: 'true',
    }
    for (const [name, value] of Object.entries(fields)) body.append(name, value)
    body.append('appointment', new Blob([files[revision]], { type: 'application/pdf' }), 'หลักฐานของบุคคลสมมติ.pdf')
    const response = await fetch(`${baseUrl}/api/v1/course-manager/exam-schedules/${requestId}`, {
      method: 'POST', headers: { Origin: webOrigin, ...sessionHeaders(manager) }, body,
    })
    assert.equal(response.status, 204, 'save revision ' + revision)
  }
  const expectError = async (response, status, code) => {
    assert.equal(response.status, status, response.url)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.equal(response.headers.get('repr-digest'), null)
    assert.equal(response.headers.get('content-disposition'), null)
    const body = await response.json()
    if (code) assert.equal(body.code, code)
  }
  const expectNotFound = async (response) => expectError(response, 404, 'EXAM_SCHEDULE_NOT_FOUND')
  const readHistory = async (target = requestId, query = '', actor = otherStudent) => {
    const response = await get(listPath(target, query), actor)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    return response.json()
  }
  const expectFile = async (area, actor, revision) => {
    const response = await get(filePath(area, revision), actor)
    assert.equal(response.status, 200, `${area} revision ${revision}`)
    assert.equal(response.headers.get('content-disposition'),
      `attachment; filename=exam-appointment-${requestId}-v${revision}.pdf`)
    assert.deepEqual(await readCheckedPrivateFile(response), files[revision])
  }

  // ฉบับ 1–2 บันทึกด้วยฟังก์ชันชุดก่อน migration: ยังเปิดได้เฉพาะฉบับล่าสุด และข้อมูลเดิมต้องอ่านได้หลังติดตั้ง
  await asMigrator(() => executeMigration(dropAppointmentHistory))
  try {
    await save(1, examiner)
    await save(2, otherExaminer)
    await expectNotFound(await get(filePath('student', 1), otherStudent))
    assert.equal((await get(filePath('student', 2), otherStudent)).status, 200)
  } finally {
    await asMigrator(() => executeMigration(addAppointmentHistory))
  }
  await save(3, otherExaminer)

  const definitions = await asDatabaseOwner(async () => (await database.query(`
    SELECT p.proname, p.prosecdef, p.proconfig, pg_get_userbyid(p.proowner) AS owner,
      has_function_privilege('p32_app', p.oid, 'EXECUTE') AS app_can_execute,
      EXISTS (SELECT 1 FROM aclexplode(p.proacl) AS acl WHERE acl.grantee = 0) AS public_can_execute
    FROM pg_proc AS p
    WHERE p.oid IN ('p32.get_exam_appointment_pdf(uuid, text, uuid, integer)'::regprocedure,
      'p32.list_exam_appointment_history(uuid, uuid, integer)'::regprocedure)
    ORDER BY p.proname
  `)).rows)
  const secured = {
    prosecdef: true, proconfig: ['search_path=pg_catalog, pg_temp'], owner: 'p32_migrator',
    app_can_execute: true, public_can_execute: false,
  }
  assert.deepEqual(definitions, [
    { proname: 'get_exam_appointment_pdf', ...secured },
    { proname: 'list_exam_appointment_history', ...secured },
  ])

  // สถานะที่การอ่านประวัติต้องไม่เปลี่ยน
  const snapshot = () => asDatabaseOwner(async () => (await database.query(`
    SELECT
      (SELECT jsonb_agg(jsonb_build_object('r', revision, 'd', exam_date, 't', recorded_at, 'room', room) ORDER BY revision)
        FROM p32.exam_schedule_revisions WHERE request_id = $1) AS schedules,
      (SELECT jsonb_agg(jsonb_build_object('r', revision, 'p', position, 'u', user_id) ORDER BY revision, position)
        FROM p32.exam_schedule_members WHERE request_id = $1) AS members,
      (SELECT count(*)::int FROM p32.exam_results WHERE request_id = $1) AS results
  `, [requestId])).rows[0])
  const beforeReading = await snapshot()

  const stored = await asDatabaseOwner(async () => (await database.query(
    'SELECT revision, recorded_at FROM p32.exam_schedule_revisions WHERE request_id = $1 ORDER BY revision DESC', [requestId],
  )).rows)
  const history = await readHistory()
  assert.deepEqual(Object.keys(history).sort(), ['currentRevision', 'nextBefore', 'revisions'])
  assert.equal(history.currentRevision, 3)
  assert.equal(history.nextBefore, null)
  assert.deepEqual(history.revisions.map(({ revision }) => revision), [3, 2, 1])
  for (const [index, item] of history.revisions.entries()) {
    assert.deepEqual(Object.keys(item).sort(), ['pdfBytes', 'recordedAt', 'revision'])
    assert.equal(item.pdfBytes, files[item.revision].length)
    assert.equal(Date.parse(item.recordedAt), stored[index].recorded_at.getTime())
  }
  for (const revision of [1, 2, 3]) await expectFile('student', otherStudent, revision)

  // กำหนดสอบปัจจุบันในรายการคำขอยังเป็นฉบับล่าสุด
  const { requests: [card] } = await (await get(`/api/v1/student/exam-requests/projects/${project}`, otherStudent)).json()
  assert.equal(card.schedule.revision, 3)
  assert.equal(card.schedule.room, 'ห้องสอบสมมติ 3')

  // บทบาทอื่นคงสิทธิ์เดิม: เฉพาะฉบับล่าสุด และกรรมการเปิดฉบับเก่าไม่ได้แม้เคยอยู่ในฉบับนั้น
  await expectFile('course-manager', manager, 3)
  await expectFile('examiner', otherExaminer, 3)
  await expectFile('examiner', advisor, 3)
  for (const [area, actor, revisions] of [
    ['course-manager', manager, [1, 2]], ['examiner', otherExaminer, [1, 2]], ['examiner', advisor, [1, 2]],
    ['examiner', examiner, [1, 2, 3]], ['course-manager', otherManager, [1, 2, 3]],
  ]) {
    for (const revision of revisions) await expectNotFound(await get(filePath(area, revision), actor))
  }
  for (const [area, actor] of [['course-manager', manager], ['examiner', otherExaminer]]) {
    await expectError(await get(`/api/v1/${area}/exam-schedules/${requestId}/appointment`, actor), 404, 'NOT_FOUND')
  }
  for (const actor of [advisor, manager, examiner, otherExaminer]) {
    await expectError(await get(listPath(requestId), actor), 403)
    await expectError(await get(filePath('student', 1), actor), 403)
  }
  for (const role of ['course_manager', 'examiner', 'advisor']) {
    for (const actor of [manager, otherExaminer, advisor, otherStudent]) {
      const { rows: [{ pdf: leaked }] } = await database.query(
        'SELECT p32.get_exam_appointment_pdf($1::uuid, $2::text, $3::uuid, $4::integer) AS pdf', [actor, role, requestId, 1],
      )
      assert.equal(leaked, null, `${role} must not read an old revision`)
    }
  }
  await assert.rejects(database.query('SELECT appointment_pdf FROM p32.exam_schedule_revisions'), { code: '42501' })

  // ข้ามกลุ่ม คำขอที่ไม่มีอยู่ ฉบับที่ไม่มี และเป้าหมายผิดรูปแบบ
  for (const actor of [student, examStudent]) {
    await expectNotFound(await get(listPath(requestId), actor))
    for (const revision of [1, 3]) await expectNotFound(await get(filePath('student', revision), actor))
  }
  await expectNotFound(await get(listPath(id(96)), otherStudent))
  await expectNotFound(await get(filePath('student', 1, id(96)), otherStudent))
  await expectNotFound(await get(filePath('student', 4), otherStudent))
  await expectNotFound(await get(filePath('student', 2147483647), otherStudent))
  for (const path of [
    filePath('student', 0), filePath('student', -1), filePath('student', '01'), filePath('student', 'latest'),
    filePath('student', 2147483648), filePath('student', 1, 'not-a-request'), listPath('not-a-request'),
    listPath(requestId, '?before=0'), listPath(requestId, '?before=abc'), listPath(requestId, '?before=2147483648'),
    listPath(requestId, '?before=2&before=3'), listPath(requestId, '?after=2'),
  ]) {
    await expectError(await get(path, otherStudent), 400, 'INVALID_EXAM_SCHEDULE')
  }
  assert.deepEqual(await readHistory(emptyRequest), { currentRevision: null, revisions: [], nextBefore: null })
  await expectNotFound(await get(filePath('student', 1, emptyRequest), otherStudent))

  // ไม่มี session หรือ cookie ปลอม
  const forgedCookie = sessionHeaders(otherStudent).Cookie.replace(/=.*/, '=invalid')
  for (const headers of [{}, { Cookie: forgedCookie }]) {
    for (const path of [listPath(requestId), filePath('student', 1)]) {
      await expectError(await fetch(baseUrl + path, { headers }), 401)
    }
  }

  // ถอนสมาชิก ถอนบทบาท ปิดบัญชี และ session หมดอายุ ต้องเปิดไม่ได้ทั้งรายการและไฟล์ แล้วคืนค่าเดิม
  const assertDenied = async (status) => {
    for (const path of [listPath(requestId), filePath('student', 1), filePath('student', 3)]) {
      await expectError(await get(path, otherStudent), status)
    }
  }
  const readDirect = async () => (await database.query(
    `SELECT p32.get_exam_appointment_pdf($1::uuid, 'student', $2::uuid, 1) AS pdf,
      p32.list_exam_appointment_history($1::uuid, $2::uuid, NULL) AS history`, [otherStudent, requestId],
  )).rows[0]
  await asDatabaseOwner(() => database.query(
    "DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2 AND relationship = 'student'",
    [project, otherStudent],
  ))
  try {
    await assertDenied(404)
    assert.deepEqual(await readDirect(), { pdf: null, history: null })
  } finally {
    await asDatabaseOwner(() => database.query(
      "INSERT INTO p32.project_participants VALUES ($1, $2, 'student')", [project, otherStudent],
    ))
  }
  for (const [change, restore, status] of [
    ["DELETE FROM p32.user_roles WHERE user_id = $1 AND role_code = 'student'",
      "INSERT INTO p32.user_roles (user_id, role_code, assigned_by) VALUES ($1, 'student', $1)", 403],
    ['UPDATE p32.users SET is_active = FALSE WHERE user_id = $1',
      'UPDATE p32.users SET is_active = TRUE WHERE user_id = $1', 401],
  ]) {
    await asDatabaseOwner(() => database.query(change, [otherStudent]))
    try {
      await assertDenied(status)
      assert.deepEqual(await readDirect(), { pdf: null, history: null })
    } finally {
      await asDatabaseOwner(() => database.query(restore, [otherStudent]))
    }
  }
  const sessionsBefore = await asDatabaseOwner(async () => (await database.query(
    'SELECT session_id, expires_at FROM p32.auth_sessions WHERE user_id = $1 AND revoked_at IS NULL', [otherStudent],
  )).rows)
  await asDatabaseOwner(() => database.query(
    "UPDATE p32.auth_sessions SET expires_at = created_at + interval '1 millisecond' WHERE user_id = $1", [otherStudent],
  ))
  try {
    await assertDenied(401)
  } finally {
    for (const { session_id: sessionId, expires_at: expiresAt } of sessionsBefore) {
      await asDatabaseOwner(() => database.query(
        'UPDATE p32.auth_sessions SET expires_at = $2 WHERE session_id = $1', [sessionId, expiresAt],
      ))
    }
  }
  await expectFile('student', otherStudent, 1)
  assert.deepEqual(await snapshot(), beforeReading)

  // แบ่งหน้า 23 ฉบับ: หน้าแรก 20 ฉบับ หน้าถัดไป 3 ฉบับ ฉบับปัจจุบันคงเดิมทั้งสองหน้า
  const pagedRequest = await createEligibleRequest(id(49), 'APPOINT-PAGED')
  await asDatabaseOwner(() => database.query(`
    INSERT INTO p32.exam_schedule_revisions (request_id, revision, exam_date, start_time, room, recorded_by, appointment_pdf)
    SELECT $1, n, DATE '2027-03-01', TIME '09:00', 'ห้องแบ่งหน้า', $2, $3 FROM generate_series(1, 23) AS n
  `, [pagedRequest, manager, fixture('paged')]))
  const firstPage = await readHistory(pagedRequest)
  assert.equal(firstPage.currentRevision, 23)
  assert.deepEqual(firstPage.revisions.map(({ revision }) => revision), Array.from({ length: 20 }, (_, index) => 23 - index))
  assert.equal(firstPage.nextBefore, 4)
  const secondPage = await readHistory(pagedRequest, '?before=4')
  assert.equal(secondPage.currentRevision, 23)
  assert.deepEqual(secondPage.revisions.map(({ revision }) => revision), [3, 2, 1])
  assert.equal(secondPage.nextBefore, null)
})


test('FR09 / AC-09-01 requires two internal members apart from chair and advisor, preserving legacy revisions', async () => {
  const project = id(999)
  const requestId = await asDatabaseOwner(async () => {
    await database.query("INSERT INTO p32.projects VALUES ($1, $2, 'INTERNAL-COMMITTEE')", [project, id(11)])
    await database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'advisor')",
      [project, otherStudent, advisor])
    const { rows: [{ request_id }] } = await database.query(`INSERT INTO p32.exam_requests
      (project_id, title, submitted_by, form_pdf, manuscript_pdf, supporting_pdf)
      VALUES ($1, 'กรรมการในหลักสูตร', $2, $3, $3, $3) RETURNING request_id`, [project, otherStudent, pdf])
    await database.query(`INSERT INTO p32.exam_document_reviews (request_id, outcome, note, recorded_by)
      VALUES ($1, 'documents_complete', 'เอกสารครบสมมติ', $2)`, [request_id, manager])
    await database.query(`INSERT INTO p32.exam_eligibility_decisions (request_id, outcome, authority, note, recorded_by, evidence_pdf)
      VALUES ($1, 'eligible', 'ผู้มีอำนาจสมมติ', 'มีสิทธิ์สอบ', $2, $3)`, [request_id, manager, pdf])
    return request_id
  })
  const people = (members) => [
    { role: 'chair', name: 'ประธาน', username: examiner },
    ...Array.from({ length: members }, (_, index) => ({ role: 'member', name: 'กรรมการ ' + (index + 1) })),
    { role: 'advisor', name: 'ที่ปรึกษา', username: advisor },
  ].map((person) => ({ ...person, affiliation: 'internal_program' }))
  const direct = async (committee, revision = 1, actor = manager) => (await database.query(`
    SELECT p32.save_exam_schedule($1::uuid, $2::uuid, $3::integer, DATE '2027-02-01', TIME '09:00',
      'ห้องทดสอบ', $4::jsonb, $5::bytea) AS result`, [actor, requestId, revision, JSON.stringify(committee), pdf])).rows[0].result
  const http = (committee, revision = 1, actor = manager) => {
    const body = new FormData()
    for (const [key, value] of Object.entries({ examDate: '2027-02-01', startTime: '09:00', room: 'ห้องทดสอบ',
      confirmed: 'true', revision: String(revision), committee: JSON.stringify(committee) })) body.set(key, value)
    body.set('appointment', new Blob([pdf], { type: 'application/pdf' }), 'appointment.pdf')
    return fetch(`${baseUrl}/api/v1/course-manager/exam-schedules/${requestId}`, {
      method: 'POST', headers: { Origin: webOrigin, ...sessionHeaders(actor) }, body,
    })
  }
  const summary = async (actor = otherStudent, area = 'student') => {
    const response = await fetch(`${baseUrl}/api/v1/${area}/exam-requests${area === 'student' ? '/projects/' + project : ''}`, {
      headers: sessionHeaders(actor),
    })
    assert.equal(response.status, 200)
    return (await response.json()).requests.find((item) => item.requestId === requestId).schedule
  }
  // Create a revision with the previously installed function, then migrate. Do not invent its affiliation.
  await asMigrator(() => executeMigration(restorePreviousCommittee))
  try {
    const legacy = people(1).map(({ affiliation, ...person }) => person)
    assert.equal(await direct(legacy, 0), 'saved')
  } finally {
    await asMigrator(() => executeMigration(enforceInternalCommittee))
  }
  const oldSummary = await summary()
  assert.equal(oldSummary.committee.length, 3)
  assert.ok(oldSummary.committee.every((person) => !Object.hasOwn(person, 'affiliation')))

  const invalid = [
    people(1), people(9),
    people(2).map(({ affiliation, ...person }) => person),
    people(2).map((person, index) => index === 1 ? { ...person, affiliation: 'external_program' } : person),
    people(2).map((person, index) => index === 1 ? { ...person, affiliation: null } : person),
    people(2).map((person, index) => index === 1 ? { ...person, role: 'advisor' } : person),
    people(2).map((person, index) => index === 1 ? { ...person, role: 'chair' } : person),
    people(2).map((person, index) => index === 1 ? { ...person, name: 'ประธาน' } : person),
    people(2).map((person, index) => index === 1 ? { ...person, verified: true } : person),
    [null, ...people(2).slice(1)],
  ]
  for (const committee of invalid) {
    assert.equal((await http(committee)).status, 400)
    assert.equal(await direct(committee), 'invalid', JSON.stringify(committee))
  }
  assert.deepEqual(await summary(), oldSummary, 'failed saves must not create a revision or change legacy evidence')
  assert.equal((await http(people(2), 1, otherManager)).status, 404)
  assert.equal(await direct(people(2), 1, otherManager), 'not_found')
  assert.equal(await direct(people(2), 1, otherStudent), 'not_found')
  assert.equal((await http(people(2))).status, 204)
  assert.equal((await http(people(2))).status, 409, 'stale revision remains protected')
  let current = await summary()
  assert.equal(current.revision, 2)
  assert.equal(current.committee.filter(({ role }) => role === 'member').length, 2)
  assert.ok(current.committee.every(({ affiliation }) => affiliation === 'internal_program'))
  assert.ok(current.committee.every((person) => !Object.hasOwn(person, 'username')), 'student response must not expose linked account names')
  assert.equal((await summary(manager, 'course-manager')).committee[0].username, examiner)
  assert.equal((await http(people(3), 2)).status, 204)
  assert.equal((await summary()).committee.filter(({ role }) => role === 'member').length, 3)
  assert.equal((await http(people(8), 3)).status, 204, 'ten people total remains the supported maximum')
  current = await summary()
  assert.equal(current.committee.length, 10)
  const stored = await asDatabaseOwner(async () => (await database.query(`SELECT revision, affiliation
    FROM p32.exam_schedule_members WHERE request_id = $1 ORDER BY revision, position`, [requestId])).rows)
  assert.ok(stored.filter(({ revision }) => revision === 1).every(({ affiliation }) => affiliation === null))
  assert.ok(stored.filter(({ revision }) => revision > 1).every(({ affiliation }) => affiliation === 'internal_program'))
  // Rollback retains confirmed affiliation evidence, and up is safe to reapply.
  await asMigrator(() => executeMigration(restorePreviousCommittee))
  await asMigrator(() => executeMigration(enforceInternalCommittee))
  assert.deepEqual(await summary(), current)
  await assert.rejects(database.query('SELECT affiliation FROM p32.exam_schedule_members'), { code: '42501' })
})

test('TC18 HIST-04 attaches the stored submitter, advisor reviewer and review time to each report version', async () => {
  const project = id(1101)
  const historyPath = (round, query = '') => `${baseUrl}/api/v1/projects/${project}/report-rounds/${round}/versions/history${query}`
  const read = async (round, query = '', actor = otherStudent) => {
    const response = await fetch(historyPath(round, query), { headers: sessionHeaders(actor) })
    assert.equal(response.status, 200)
    return response.json()
  }
  const at = (round, version, hours = 0) => new Date(Date.UTC(2026, 9, round, hours, version)).toISOString()
  // รอบ 1 มี 23 ฉบับ สลับผู้ส่งสองคนและผู้ตรวจสองคน รอบ 2 ส่งกลับแล้วรอตรวจ รอบ 3 รับรองพร้อมผลของผู้ดูแล
  const submitterOf = (version) => version % 2 ? otherStudent : examStudent
  const reviewerOf = (version) => version <= 10 ? advisor : otherAdvisor
  await asDatabaseOwner(async () => {
    await database.query("INSERT INTO p32.projects VALUES ($1, $2, 'ACTORS')", [project, id(11)])
    await database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'student'), ($1, $4, 'advisor')",
      [project, otherStudent, examStudent, otherAdvisor])
    const addVersion = async (round, version, reviewer, decision) => {
      await database.query(`INSERT INTO p32.report_versions (project_id, round_number, version_number, submitted_by, submitted_at, document_pdf)
        VALUES ($1, $2, $3, $4, $5, $6)`, [project, round, version, submitterOf(version), at(round, version), pdf])
      if (!decision) return
      await database.query(`INSERT INTO p32.report_reviews
        (project_id, round_number, version_number, review_stage, reviewed_by, reviewed_at, decision, feedback, signature_evidence_ref)
        VALUES ($1, $2, $3, 'advisor', $4, $5, $6, $7, $8)`,
      [project, round, version, reviewer, at(round, version, 5), decision,
        decision === 'approved' ? null : 'แก้ฉบับ ' + version, decision === 'approved' ? 'fixture-signature' : null])
    }
    for (const round of [1, 2, 3]) await database.query('INSERT INTO p32.report_rounds VALUES ($1, $2)', [project, round])
    for (let version = 1; version <= 22; version += 1) await addVersion(1, version, reviewerOf(version), 'changes_requested')
    await addVersion(1, 23)
    await addVersion(2, 1, advisor, 'changes_requested')
    await addVersion(2, 2)
    await addVersion(3, 1, otherAdvisor, 'approved')
    await database.query(`INSERT INTO p32.report_reviews
      (project_id, round_number, version_number, review_stage, reviewed_by, reviewed_at, decision, feedback)
      VALUES ($1, 3, 1, 'course_manager', $2, $3, 'changes_requested', 'ข้อความภายในของผู้ดูแล')`, [project, manager, at(3, 1, 9)])
  })

  const [definition] = await asDatabaseOwner(async () => (await database.query(`
    SELECT p.prosecdef, p.proconfig, pg_get_userbyid(p.proowner) AS owner,
      has_function_privilege('p32_app', p.oid, 'EXECUTE') AS app_can_execute,
      EXISTS (SELECT 1 FROM aclexplode(p.proacl) AS acl WHERE acl.grantee = 0) AS public_can_execute
    FROM pg_proc AS p WHERE p.oid = 'p32.list_student_report_round_history(uuid, uuid, smallint, integer)'::regprocedure
  `)).rows)
  assert.deepEqual(definition, {
    prosecdef: true, proconfig: ['search_path=pg_catalog, pg_temp'], owner: 'p32_migrator',
    app_can_execute: true, public_can_execute: false,
  })

  // ก่อน migration ไม่มีฟิลด์ใหม่ และหลังติดตั้งข้อมูลแถวเดิมต้องอ่านผู้ส่ง/ผู้ตรวจได้จากค่าที่เก็บไว้
  await asMigrator(() => executeMigration(dropReportHistoryActors))
  try {
    const [legacy] = (await read(3)).versions
    assert.equal(Object.hasOwn(legacy, 'submittedByName'), false)
    assert.equal(Object.hasOwn(legacy, 'advisorReview'), false)
    assert.equal(Object.hasOwn(legacy, 'pdfBytes'), true)
  } finally {
    await asMigrator(() => executeMigration(addReportHistoryActors))
  }

  const firstPage = await read(1)
  const secondPage = await read(1, '?before=' + firstPage.nextCursor)
  const all = [...firstPage.versions, ...secondPage.versions]
  assert.deepEqual(all.map(({ versionNumber }) => versionNumber), Array.from({ length: 23 }, (_, index) => 23 - index))
  assert.equal(secondPage.nextCursor, null)
  for (const item of all) {
    assert.equal(item.submittedByName, submitterOf(item.versionNumber))
    assert.equal(Date.parse(item.submittedAt), Date.parse(at(1, item.versionNumber)))
    if (item.versionNumber === 23) {
      assert.equal(item.status, 'awaiting_advisor')
      assert.equal(item.advisorReview, null)
      continue
    }
    assert.deepEqual(Object.keys(item.advisorReview).sort(), ['reviewedAt', 'reviewedByName'])
    assert.equal(item.advisorReview.reviewedByName, reviewerOf(item.versionNumber))
    assert.equal(Date.parse(item.advisorReview.reviewedAt), Date.parse(at(1, item.versionNumber, 5)))
    assert.equal(item.advisorFeedback, 'แก้ฉบับ ' + item.versionNumber)
  }
  const [pending, returned] = (await read(2)).versions
  assert.equal(pending.advisorReview, null)
  assert.equal(returned.advisorReview.reviewedByName, advisor)
  const third = await read(3)
  assert.equal(third.versions[0].status, 'advisor_approved')
  assert.equal(third.versions[0].advisorReview.reviewedByName, otherAdvisor)
  const serialized = JSON.stringify(third)
  for (const hidden of ['ข้อความภายในของผู้ดูแล', manager, '@example.test', 'fixture-signature']) {
    assert.equal(serialized.includes(hidden), false, hidden)
  }

  // ข้ามกลุ่ม บทบาทอื่น และถอนสมาชิก
  const expectStatus = async (actor, status) => {
    const response = await fetch(historyPath(1), { headers: sessionHeaders(actor) })
    assert.equal(response.status, status)
    assert.equal((await response.text()).includes('submittedByName'), false)
  }
  await expectStatus(student, 404)
  for (const actor of [advisor, otherAdvisor, manager]) await expectStatus(actor, 403)
  await asDatabaseOwner(() => database.query(
    "DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2 AND relationship = 'student'", [project, examStudent]))
  await expectStatus(examStudent, 404)
  // สมาชิกที่เหลือยังเห็นชื่อผู้ส่งที่เก็บไว้กับฉบับ แม้ผู้นั้นออกจากโครงงานแล้ว
  assert.equal((await read(1)).versions.find(({ versionNumber }) => versionNumber === 22).submittedByName, examStudent)
})

test('TC18 HIST-05 pages continuation history without gaps and keeps each version, file and permission', async () => {
  const [project, sideProject, otherTermProject] = [id(1201), id(1202), id(1203)]
  const bytes = (label) => Buffer.from('%PDF-1.7\ncontinuation paging ' + label + '\n%%EOF\n')
  const at = (version) => new Date(Date.UTC(2026, 8, 1, 0, version)).toISOString()
  const submitterOf = (version) => version % 2 ? otherStudent : examStudent
  const expected = new Map()
  await asDatabaseOwner(async () => {
    const addProject = async (projectId, offering, label) => {
      await database.query('INSERT INTO p32.projects VALUES ($1, $2, $3)', [projectId, offering, label])
      await database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'student')",
        [projectId, otherStudent, examStudent])
    }
    const addVersion = async (projectId, version, outcome, recorder) => {
      const form = bytes(`${projectId.slice(-4)} v${version} form`)
      const { rows: [{ request_id: requestId }] } = await database.query(`
        INSERT INTO p32.continuation_requests (project_id, version_number, title, submitted_by, submitted_at, form_pdf)
        VALUES ($1, $2, $3, $4, $5, $6) RETURNING request_id`,
      [projectId, version, 'คำขอต่อฉบับ ' + version, submitterOf(version), at(version), form])
      const evidence = outcome ? bytes(`${projectId.slice(-4)} v${version} evidence ${'x'.repeat(version)}`) : null
      if (outcome) {
        await database.query(`INSERT INTO p32.continuation_decisions (request_id, outcome, note, recorded_by, recorded_at, evidence_pdf)
          VALUES ($1, $2, $3, $4, $5, $6)`, [requestId, outcome, 'ผลของฉบับ ' + version, recorder, at(version + 100), evidence])
      }
      expected.set(requestId, { projectId, version, outcome, form, evidence })
      return requestId
    }
    await addProject(project, id(11), 'CONT-PAGE')
    await addProject(sideProject, id(11), 'CONT-SIDE')
    await addProject(otherTermProject, id(12), 'CONT-TERM2')
    for (let version = 1; version <= 23; version += 1) await addVersion(project, version, version < 23 ? 'changes_requested' : null, manager)
    // เวลายื่นเท่ากับฉบับของโครงงานหลัก เพื่อตรวจลำดับคิวผู้ดูแลเมื่อเวลาซ้ำ
    for (const version of [1, 4]) await addVersion(sideProject, version, version === 1 ? 'changes_requested' : 'approved', manager)
    for (let version = 1; version <= 21; version += 1) await addVersion(otherTermProject, version, version < 21 ? 'changes_requested' : null, otherManager)
  })
  const requestOf = (projectId, version) => [...expected].find(([, item]) => item.projectId === projectId && item.version === version)[0]
  const get = (area, path, actor) => fetch(`${baseUrl}/api/v1/${area}/continuation${path}`, { headers: sessionHeaders(actor) })
  const page = async (area, path, actor) => {
    const response = await get(area, path, actor)
    assert.equal(response.status, 200, path)
    return response.json()
  }
  const walk = async (area, path, actor) => {
    const pages = []
    for (let cursor = null; pages.length < 20;) {
      const result = await page(area, path + (cursor ? '?after=' + cursor : ''), actor)
      pages.push(result)
      if (result.nextCursor === null) return pages
      assert.equal(result.requests.length, 20)
      assert.equal(result.nextCursor, result.requests.at(-1).requestId)
      cursor = result.nextCursor
    }
    assert.fail('Paging did not finish')
  }
  const checkItem = (item) => {
    const stored = expected.get(item.requestId)
    assert.equal(item.projectId, stored.projectId)
    assert.equal(item.versionNumber, stored.version)
    assert.equal(item.title, 'คำขอต่อฉบับ ' + stored.version)
    assert.equal(item.submittedByName, submitterOf(stored.version))
    assert.equal(Date.parse(item.submittedAt), Date.parse(at(stored.version)))
    assert.equal(item.status, stored.outcome ?? 'submitted')
    assert.equal(item.note, stored.outcome ? 'ผลของฉบับ ' + stored.version : null)
    assert.equal(item.recordedAt === null ? null : Date.parse(item.recordedAt), stored.outcome ? Date.parse(at(stored.version + 100)) : null)
    assert.equal(item.formPdfBytes, stored.form.length)
    assert.equal(item.hasEvidencePdf, stored.evidence !== null)
    assert.equal(item.evidencePdfBytes, stored.evidence?.length ?? null)
  }
  const checkFiles = async (area, actor, requestId) => {
    const stored = expected.get(requestId)
    for (const kind of ['form', 'evidence']) {
      const response = await get(area, `/${requestId}/${kind}`, actor)
      if (stored[kind] === null) {
        assert.equal(response.status, 404)
        assert.equal(response.headers.get('repr-digest'), null)
        await response.json()
        continue
      }
      assert.equal(response.headers.get('content-disposition'),
        `attachment; filename=continuation-${stored.projectId}-v${stored.version}-${kind}.pdf`)
      assert.deepEqual(await readCheckedPrivateFile(response), stored[kind])
    }
  }

  // นักศึกษา: 23 ฉบับ สองหน้า เรียงเลขฉบับจากใหม่ไปเก่า ทั้งสองสมาชิกเห็นเหมือนกัน และไฟล์ตรงทุกฉบับ
  const studentPath = `/projects/${project}`
  const studentPages = await walk('student', studentPath, otherStudent)
  assert.deepEqual(studentPages.map(({ requests }) => requests.length), [20, 3])
  const studentItems = studentPages.flatMap(({ requests }) => requests)
  assert.deepEqual(studentItems.map(({ versionNumber }) => versionNumber), Array.from({ length: 23 }, (_, index) => 23 - index))
  assert.equal(new Set(studentItems.map(({ requestId }) => requestId)).size, 23)
  studentItems.forEach(checkItem)
  assert.deepEqual(await walk('student', studentPath, examStudent), studentPages)
  for (const { requestId } of studentItems) await checkFiles('student', otherStudent, requestId)
  assert.deepEqual(await page('student', `${studentPath}?after=${studentItems.at(-1).requestId}`, otherStudent), { requests: [], nextCursor: null })
  assert.equal((await walk('student', `/projects/${otherTermProject}`, otherStudent)).flatMap(({ requests }) => requests).length, 21)

  // ผู้ดูแล: คิวรวมตามเวลายื่นแล้วรหัสคำขอ ครบตรงกับฐานทุกหน้า และไม่ข้ามภาคเรียน
  for (const [actor, offering] of [[manager, id(11)], [otherManager, id(12)]]) {
    const stored = await asDatabaseOwner(async () => (await database.query(`
      SELECT req.request_id FROM p32.continuation_requests AS req JOIN p32.projects AS p USING (project_id)
      WHERE p.course_offering_id = $1 ORDER BY req.submitted_at DESC, req.request_id DESC`, [offering])).rows)
    assert.ok(stored.length > 20)
    const items = (await walk('course-manager', '', actor)).flatMap(({ requests }) => requests)
    assert.deepEqual(items.map(({ requestId }) => requestId), stored.map(({ request_id: requestId }) => requestId))
    items.filter(({ requestId }) => expected.has(requestId)).forEach(checkItem)
    const foreign = actor === manager ? [otherTermProject] : [project, sideProject]
    assert.ok(items.every(({ projectId }) => !foreign.includes(projectId)))
  }
  for (const version of [23, 21, 4, 3, 1]) await checkFiles('course-manager', manager, requestOf(project, version))
  await checkFiles('course-manager', otherManager, requestOf(otherTermProject, 1))

  // cursor ผิดรูปแบบหรืออยู่นอกขอบเขต
  const cursor = studentPages[0].nextCursor
  for (const query of ['?after=abc', '?after=', `?after=${cursor}&after=${cursor}`, `?before=${cursor}`, `?after=${cursor}&x=1`]) {
    for (const [area, path, actor] of [['student', studentPath, otherStudent], ['course-manager', '', manager]]) {
      const response = await get(area, path + query, actor)
      assert.equal(response.status, 400, area + query)
      await response.json()
    }
  }
  for (const outside of [id(97), requestOf(sideProject, 4), requestOf(otherTermProject, 21)]) {
    assert.deepEqual(await page('student', `${studentPath}?after=${outside}`, otherStudent), { requests: [], nextCursor: null })
  }
  for (const outside of [id(97), requestOf(otherTermProject, 21)]) {
    assert.deepEqual(await page('course-manager', `?after=${outside}`, manager), { requests: [], nextCursor: null })
  }
  assert.deepEqual(await page('course-manager', `?after=${cursor}`, otherManager), { requests: [], nextCursor: null })

  // ข้ามกลุ่มและบทบาทอื่น
  const expectStatus = async (area, path, actor, status) => {
    const response = await get(area, path, actor)
    assert.equal(response.status, status, `${area}${path}`)
    assert.equal((await response.text()).includes('คำขอต่อฉบับ'), false)
  }
  await expectStatus('student', `${studentPath}?after=${cursor}`, student, 404)
  await expectStatus('student', `/${cursor}/form`, student, 404)
  await expectStatus('course-manager', `/${cursor}/form`, otherManager, 404)
  await expectStatus('student', studentPath, manager, 403)
  await expectStatus('course-manager', '', otherStudent, 403)

  // ถอนสิทธิ์ระหว่างแบ่งหน้าแล้วคืนค่าเดิม
  const during = async (change, restore, operation) => {
    await asDatabaseOwner(() => database.query(...change))
    try {
      await operation()
    } finally {
      await asDatabaseOwner(() => database.query(...restore))
    }
  }
  const next = `${studentPath}?after=${cursor}`
  await during(["DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2", [project, otherStudent]],
    ["INSERT INTO p32.project_participants VALUES ($1, $2, 'student')", [project, otherStudent]], async () => {
      await expectStatus('student', next, otherStudent, 404)
      await expectStatus('student', `/${cursor}/form`, otherStudent, 404)
    })
  await during(["DELETE FROM p32.user_roles WHERE user_id = $1 AND role_code = 'student'", [otherStudent]],
    ["INSERT INTO p32.user_roles (user_id, role_code, assigned_by) VALUES ($1, 'student', $1)", [otherStudent]],
    () => expectStatus('student', next, otherStudent, 403))
  await during(['UPDATE p32.users SET is_active = FALSE WHERE user_id = $1', [otherStudent]],
    ['UPDATE p32.users SET is_active = TRUE WHERE user_id = $1', [otherStudent]],
    () => expectStatus('student', next, otherStudent, 401))
  // ถอนการดูแลรายวิชา: สัญญาเดิมของคิวรวมคืนหน้าว่าง และเปิดไฟล์ไม่ได้
  await during(['DELETE FROM p32.course_manager_assignments WHERE course_offering_id = $1 AND user_id = $2', [id(11), manager]],
    ['INSERT INTO p32.course_manager_assignments VALUES ($1, $2)', [id(11), manager]], async () => {
      assert.deepEqual(await page('course-manager', `?after=${cursor}`, manager), { requests: [], nextCursor: null })
      assert.ok((await page('course-manager', '', manager)).requests.every(({ projectId }) => projectId !== project))
      await expectStatus('course-manager', `/${cursor}/form`, manager, 404)
    })
  await during(["DELETE FROM p32.user_roles WHERE user_id = $1 AND role_code = 'course_manager'", [manager]],
    ["INSERT INTO p32.user_roles (user_id, role_code, assigned_by) VALUES ($1, 'course_manager', $1)", [manager]],
    () => expectStatus('course-manager', `?after=${cursor}`, manager, 403))
  for (const [actor, area, path] of [[otherStudent, 'student', next], [manager, 'course-manager', `?after=${cursor}`]]) {
    const saved = await asDatabaseOwner(async () => (await database.query(
      'SELECT session_id, expires_at FROM p32.auth_sessions WHERE user_id = $1 AND revoked_at IS NULL', [actor])).rows)
    await asDatabaseOwner(() => database.query("UPDATE p32.auth_sessions SET expires_at = created_at + interval '1 millisecond' WHERE user_id = $1", [actor]))
    try {
      await expectStatus(area, path, actor, 401)
    } finally {
      for (const row of saved) {
        await asDatabaseOwner(() => database.query('UPDATE p32.auth_sessions SET expires_at = $2 WHERE session_id = $1', [row.session_id, row.expires_at]))
      }
    }
  }
  assert.deepEqual(await walk('student', studentPath, otherStudent), studentPages)
})

test('PLAN-19 lists exactly the documents each role can open through the module routes, in stable pages', async () => {
  const [project, otherCourseProject, pagedProject] = [id(1301), id(1302), id(1304)]
  const bytes = (label) => Buffer.from('%PDF-1.7\nhub ' + label + '\n%%EOF\n')
  const at = (minute) => new Date(Date.UTC(2026, 9, 10, 0, minute)).toISOString()
  const ids = {}
  await asDatabaseOwner(async () => {
    const one = async (sql, values) => (await database.query(sql, values)).rows[0]
    await database.query("INSERT INTO p32.projects VALUES ($1, $2, 'HUB'), ($3, $4, 'HUB-T2'), ($5, $2, 'HUB-PAGED')",
      [project, id(11), otherCourseProject, id(12), pagedProject])
    await database.query(`INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'student'), ($1, $4, 'advisor'),
      ($5, $2, 'student'), ($6, $2, 'student'), ($6, $4, 'advisor')`, [project, otherStudent, examStudent, advisor, otherCourseProject, pagedProject])
    const report = async (target, round, version, minute, decision) => {
      await database.query('INSERT INTO p32.report_rounds VALUES ($1, $2) ON CONFLICT DO NOTHING', [target, round])
      const doc = bytes(`report ${target.slice(-4)} ${round}-${version}`)
      await database.query(`INSERT INTO p32.report_versions (project_id, round_number, version_number, submitted_by, submitted_at, document_pdf)
        VALUES ($1, $2, $3, $4, $5, $6)`, [target, round, version, otherStudent, at(minute), doc])
      if (!decision) return
      const approved = decision === 'approved'
      const evidenceId = id(9000 + round * 100 + version)
      await database.query(`INSERT INTO p32.report_reviews (project_id, round_number, version_number, review_stage, reviewed_by, reviewed_at, decision, feedback, signature_evidence_ref)
        VALUES ($1, $2, $3, 'advisor', $4, $5, $6, $7, $8)`,
      [target, round, version, advisor, at(minute + 1), decision, approved ? null : 'แก้', approved ? evidenceId : null])
      if (approved) {
        await database.query(`INSERT INTO p32.report_approval_documents (evidence_id, project_id, round_number, version_number, original_pdf_sha256, signed_pdf)
          VALUES ($1, $2, $3, $4, sha256($5), $6)`, [evidenceId, target, round, version, doc, bytes(`signed ${round}-${version}`)])
      }
    }
    // รอบ 1 ส่งกลับแล้วรับรอง รอบ 2 รับรองแล้วมีรุ่นใหม่รอตรวจ รอบ 3 รับรอง
    await report(project, 1, 1, 10, 'changes_requested'); await report(project, 1, 2, 20, 'approved')
    await report(project, 2, 1, 30, 'approved'); await report(project, 2, 2, 40)
    await report(project, 3, 1, 50, 'approved')
    for (const [version, outcome] of [[1, 'changes_requested'], [2, null]]) {
      const row = await one(`INSERT INTO p32.continuation_requests (project_id, version_number, title, submitted_by, submitted_at, form_pdf)
        VALUES ($1, $2, 'คำขอต่อ hub', $3, $4, $5) RETURNING request_id`, [project, version, otherStudent, at(50), bytes('cont ' + version)])
      ids['continuation' + version] = row.request_id
      if (outcome) await database.query(`INSERT INTO p32.continuation_decisions (request_id, outcome, note, recorded_by, evidence_pdf)
        VALUES ($1, $2, 'ผล', $3, $4)`, [row.request_id, outcome, manager, bytes('cont evidence')])
    }
    for (const version of [1, 2]) {
      const row = await one(`INSERT INTO p32.exam_requests (project_id, version_number, title, submitted_by, submitted_at, form_pdf, manuscript_pdf, supporting_pdf)
        VALUES ($1, $2, 'คำขอสอบ hub', $3, $4, $5, $6, $7) RETURNING request_id`,
      [project, version, otherStudent, at(60 + version), bytes('form ' + version), bytes('manuscript ' + version), bytes('supporting ' + version)])
      ids['exam' + version] = row.request_id
      await database.query(`INSERT INTO p32.exam_document_reviews (request_id, outcome, note, recorded_by) VALUES ($1, $2, 'ตรวจ', $3)`,
        [row.request_id, version === 1 ? 'changes_requested' : 'documents_complete', manager])
    }
    const exam = ids.exam2
    await database.query(`INSERT INTO p32.exam_advisor_reviews (request_id, outcome, note, reviewed_by, reviewed_at, signed_pdf)
      VALUES ($1, 'certified', '', $2, $3, $4)`, [exam, advisor, at(63), bytes('certification')])
    await database.query(`INSERT INTO p32.exam_similarity_checks (request_id, sequence, similarity_percent, outcome, considered_by, note, recorded_by, recorded_at, report_pdf, manuscript_sha256)
      VALUES ($1, 1, 12.5, 'acceptable', 'ผู้รับผิดชอบ', 'ผลภายนอก', $2, $3, $4, sha256($5))`,
    [exam, manager, at(64), bytes('similarity'), bytes('manuscript 2')])
    await database.query(`INSERT INTO p32.exam_eligibility_decisions (request_id, outcome, authority, note, recorded_by, evidence_pdf)
      VALUES ($1, 'eligible', 'ผู้มีอำนาจ', 'มีสิทธิ์', $2, $3)`, [exam, manager, bytes('eligibility')])
    for (const [revision, chair] of [[1, examiner], [2, otherExaminer]]) {
      await database.query(`INSERT INTO p32.exam_schedule_revisions (request_id, revision, exam_date, start_time, room, recorded_by, recorded_at, appointment_pdf)
        VALUES ($1, $2, DATE '2027-01-10', TIME '09:00', 'ห้อง', $3, $4, $5)`, [exam, revision, manager, at(70 + revision), bytes('appointment ' + revision)])
      await database.query(`INSERT INTO p32.exam_schedule_members (request_id, revision, position, member_role, display_name, user_id, affiliation)
        VALUES ($1, $2, 1, 'chair', 'ประธาน', $3, 'internal_program'), ($1, $2, 2, 'advisor', 'ที่ปรึกษา', $4, 'internal_program')`, [exam, revision, chair, advisor])
    }
    await database.query(`INSERT INTO p32.exam_results (request_id, schedule_revision, outcome, note, recorded_by, assessment_pdf)
      VALUES ($1, 2, 'passed_with_revisions', 'แก้', $2, $3)`, [exam, manager, bytes('assessment')])
    await database.query('INSERT INTO p32.exam_correction_items (request_id, item_number, instruction, recorded_by) VALUES ($1, 1, $2, $3)', [exam, 'ข้อแก้', manager])
    for (const [version, accepted] of [[1, false], [2, true]]) {
      await database.query(`INSERT INTO p32.exam_correction_versions (request_id, version, submitted_by, submitted_at, note, pdf)
        VALUES ($1, $2, $3, $4, 'แก้แล้ว', $5)`, [exam, version, otherStudent, at(80 + version), bytes('correction ' + version)])
      await database.query('INSERT INTO p32.exam_correction_reviews (request_id, version, reviewed_by, accepted) VALUES ($1, $2, $3, $4)', [exam, version, advisor, accepted])
    }
    for (const [version, endorsed] of [[1, false], [2, true], [3, null]]) {
      await database.query(`INSERT INTO p32.thesis_versions (request_id, version, submitted_by, submitted_at, pdf) VALUES ($1, $2, $3, $4, $5)`,
        [exam, version, otherStudent, at(90 + version), bytes('thesis ' + version)])
      if (endorsed !== null) await database.query(`INSERT INTO p32.thesis_reviews (request_id, version, reviewed_by, endorsed, checklist_revision, checks)
        VALUES ($1, $2, $3, $4, 'p32-dev-v1', '[{"itemNumber":1}]')`, [exam, version, advisor, endorsed])
    }
    await database.query(`INSERT INTO p32.thesis_binding_decisions (request_id, version, outcome, note, decided_by)
      VALUES ($1, 2, 'changes_required', 'ส่งกลับ', $2)`, [exam, manager])
    // โครงงานแบ่งหน้า: คำขอต่อ 25 ฉบับ และรายงาน 20 ฉบับ เวลาซ้ำกันเป็นคู่
    for (let version = 1; version <= 25; version += 1) {
      await database.query(`INSERT INTO p32.continuation_requests (project_id, version_number, title, submitted_by, submitted_at, form_pdf)
        VALUES ($1, $2, 'แบ่งหน้า', $3, $4, $5)`, [pagedProject, version, otherStudent, at(200 + version), bytes('paged ' + version)])
    }
    for (let version = 1; version <= 20; version += 1) await report(pagedProject, 1, version, 200 + version, version < 20 ? 'changes_requested' : null)
  })

  const get = (path, actor) => fetch(baseUrl + path, { headers: sessionHeaders(actor) })
  const hubPath = (area, target, query = '') => `/api/v1/${area}/documents/projects/${target}${query}`
  const walk = async (area, actor, target, type) => {
    const pages = []
    for (let cursor = null; pages.length < 20;) {
      const query = new URLSearchParams({ ...(type && { type }), ...(cursor && { after: cursor }) }).toString()
      const response = await get(hubPath(area, target, query ? '?' + query : ''), actor)
      assert.equal(response.status, 200, `${area} ${query}`)
      assert.equal(response.headers.get('cache-control'), 'no-store')
      const page = await response.json()
      assert.ok(page.documents.length <= 20)
      pages.push(page)
      if (page.nextCursor === null) return pages
      assert.equal(page.documents.length, 20)
      cursor = page.nextCursor
    }
    assert.fail('Paging did not finish')
  }
  const documentsOf = async (...args) => (await walk(...args)).flatMap((page) => page.documents)
  // เส้นทางไฟล์ของโมดูลเดิมสำหรับบทบาทหนึ่ง คืน null เมื่อโมดูลไม่มีเส้นทางให้บทบาทนั้น
  const moduleUrl = (area, type, kind, doc) => {
    const base = '/api/v1'
    if (type === 'report') {
      const version = `report-rounds/${doc.round}/versions/${doc.version}`
      if (area === 'student') return `${base}/projects/${doc.projectId}/${version}/${kind === 'signed' ? 'signed-pdf' : 'pdf'}`
      if (area === 'advisor') return kind === 'original' ? `${base}/advisor/reports/${doc.projectId}/${version}/pdf` : null
      if (area === 'course-manager') return kind === 'signed' ? `${base}/course-manager/reports/${doc.projectId}/${version}/pdf` : null
      return null
    }
    if (type === 'continuation') {
      if (area === 'examiner' || (area === 'advisor' && kind !== 'form')) return null
      return `${base}/${area}/continuation/${doc.requestId}/${kind}`
    }
    if (type === 'exam') {
      if (!['student', 'advisor', 'course-manager'].includes(area) || (area === 'advisor' && kind === 'evidence')) return null
      return `${base}/${area}/exam-requests/${doc.requestId}/${kind}`
    }
    if (type === 'similarity') return area === 'course-manager' ? `${base}/${area}/exam-requests/${doc.requestId}/similarity-checks/${doc.sequence}` : null
    if (type === 'appointment') return `${base}/${area === 'advisor' ? 'examiner' : area}/exam-schedules/${doc.requestId}/appointment/${doc.version}`
    if (type === 'correction') return `${base}/${area}/exam-corrections/${doc.requestId}/versions/${doc.version}/pdf`
    return area === 'examiner' ? null : `${base}/${area}/theses/${doc.requestId}/versions/${doc.version}/pdf`
  }
  // ทุกฉบับและชนิดไฟล์ที่เก็บจริงในโครงงานหลัก
  const stored = []
  for (const [round, version] of [[1, 1], [1, 2], [2, 1], [2, 2], [3, 1]]) for (const kind of ['original', 'signed']) stored.push(['report', kind, { projectId: project, round, version }])
  for (const n of [1, 2]) {
    for (const kind of ['form', 'evidence']) stored.push(['continuation', kind, { requestId: ids['continuation' + n] }])
    for (const kind of ['form', 'manuscript', 'supporting', 'certification', 'evidence']) stored.push(['exam', kind, { requestId: ids['exam' + n] }])
    stored.push(['appointment', 'appointment', { requestId: ids.exam2, version: n }])
    stored.push(['correction', 'pdf', { requestId: ids.exam2, version: n }])
  }
  for (const version of [1, 2, 3]) stored.push(['thesis', 'pdf', { requestId: ids.exam2, version }])
  stored.push(['similarity', 'report', { requestId: ids.exam2, sequence: 1 }])

  // รอบ 3 ต้องเป็นรอบที่ปิดแล้ว (กำหนดส่งในอดีต) ก่อนเทียบสิทธิ์ เพื่อยืนยันว่าฉบับเดิมยังอยู่ในรายการและเปิดได้
  const closedRounds = () => asDatabaseOwner(async () => (await database.query(`SELECT count(*)::int AS count FROM p32.course_schedule_events
    WHERE course_offering_id = $1 AND report_round_number = 3 AND NOT cancelled AND starts_on < current_date`, [id(11)])).rows[0].count)
  if (await closedRounds() === 0) {
    const created = await courseRequest(`/${id(11)}/schedule`, {
      method: 'POST', body: { kind: 'deadline', title: 'ปิดรับรายงานรอบสาม', startsOn: '2020-01-10', reportRound: 3 },
    })
    assert.equal(created.status, 201)
  }
  assert.equal(await closedRounds(), 1)
  assert.ok((await documentsOf('student', otherStudent, project)).some((doc) => doc.key === 'report:3:0000000001'))

  const matrix = [['student', otherStudent], ['student', examStudent], ['advisor', advisor], ['course-manager', manager], ['examiner', otherExaminer]]
  const counts = {}
  for (const [area, actor] of matrix) {
    const documents = await documentsOf(area, actor, project)
    const ordered = [...documents].sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt) || (a.key < b.key ? 1 : -1))
    assert.deepEqual(documents.map(({ key }) => key), ordered.map(({ key }) => key), area)
    assert.equal(new Set(documents.map(({ key }) => key)).size, documents.length)
    const listed = new Map()
    for (const doc of documents) {
      assert.equal(doc.projectId, project)
      for (const file of doc.files) if (file.bytes !== null) listed.set(moduleUrl(area, doc.type, file.kind, doc), file.bytes)
    }
    assert.equal(listed.has(null), false)
    const openable = new Map()
    for (const [type, kind, target] of stored) {
      const url = moduleUrl(area, type, kind, target)
      if (url === null) continue
      const response = await get(url, actor)
      if (response.status === 200) openable.set(url, (await readCheckedPrivateFile(response)).length)
      else { assert.ok([403, 404].includes(response.status), `${url} ${response.status}`); await response.arrayBuffer() }
    }
    assert.deepEqual([...listed].sort(), [...openable].sort(), `${area} hub must match module access`)
    counts[area] = listed.size
    for (const type of ['report', 'thesis', 'appointment']) {
      assert.deepEqual((await documentsOf(area, actor, project, type)).map(({ key }) => key),
        documents.filter((doc) => doc.type === type).map(({ key }) => key))
    }
  }
  assert.ok(counts.student > counts['course-manager'] && counts['course-manager'] > counts.advisor && counts.advisor > counts.examiner)

  // รายละเอียดที่เปิดเผยตามหน้าของโมดูล และไฟล์ที่ยังไม่มี
  const mine = new Map((await documentsOf('student', otherStudent, project)).map((doc) => [doc.key, doc]))
  const pending = mine.get('report:2:0000000002')
  assert.deepEqual([pending.status, pending.review, pending.submittedByName], ['awaiting_advisor', null, otherStudent])
  assert.deepEqual(pending.files.map(({ kind, bytes: size }) => [kind, size === null]), [['original', false], ['signed', true]])
  assert.equal(mine.get('report:1:0000000001').review.byName, advisor)
  assert.deepEqual(mine.get('continuation:' + ids.continuation1).review.byRole, 'course_manager')
  assert.equal(Object.hasOwn(mine.get('continuation:' + ids.continuation1).review, 'byName'), false)
  assert.equal(mine.get(`thesis:${ids.exam2}:0000000002`).binding.outcome, 'changes_required')
  assert.equal(mine.get(`appointment:${ids.exam2}:0000000001`).status, 'superseded')
  assert.equal(JSON.stringify([...mine.values()]).includes('assessment'), false)
  for (const [area, actor] of [['advisor', advisor], ['course-manager', manager]]) {
    for (const doc of (await documentsOf(area, actor, project)).filter((item) => item.type === 'report')) {
      assert.equal(Object.hasOwn(doc, 'submittedByName'), false)
      assert.equal(doc.review === null ? false : Object.hasOwn(doc.review, 'byName'), false)
    }
  }

  // แบ่งหน้า 45 รายการ เวลาซ้ำ ลำดับแน่นอน และขอบหน้า 20 พอดี
  const pages = await walk('student', otherStudent, pagedProject)
  assert.deepEqual(pages.map((page) => page.documents.length), [20, 20, 5])
  const paged = pages.flatMap((page) => page.documents)
  assert.equal(new Set(paged.map(({ key }) => key)).size, 45)
  assert.deepEqual(paged.map(({ key }) => key), [...paged].sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt) || (a.key < b.key ? 1 : -1)).map(({ key }) => key))
  assert.deepEqual((await walk('student', otherStudent, pagedProject, 'report')).map((page) => page.documents.length), [20])

  // โครงงานในตัวเลือกต้องตรงตามความเกี่ยวข้อง
  const projectsOf = async (area, actor) => {
    const found = []
    for (let cursor = null; ;) {
      const response = await get(`/api/v1/${area}/documents/projects${cursor ? '?after=' + cursor : ''}`, actor)
      assert.equal(response.status, 200)
      const page = await response.json()
      found.push(...page.projects.map(({ projectId }) => projectId))
      if (!(cursor = page.nextCursor)) return found
    }
  }
  assert.ok((await projectsOf('course-manager', manager)).includes(project))
  assert.equal((await projectsOf('course-manager', manager)).includes(otherCourseProject), false)
  assert.ok((await projectsOf('course-manager', otherManager)).includes(otherCourseProject))
  assert.ok((await projectsOf('examiner', otherExaminer)).includes(project))
  assert.equal((await projectsOf('examiner', examiner)).includes(project), false)
  assert.equal((await projectsOf('student', student)).includes(project), false)

  const expectError = async (path, actor, status, code) => {
    const response = await get(path, actor)
    assert.equal(response.status, status, path)
    const text = await response.text()
    if (code) assert.equal(JSON.parse(text).code, code, path)
    assert.equal(text.includes('"documents"'), false)
  }
  for (const [area, actor] of [['student', student], ['advisor', otherAdvisor], ['course-manager', otherManager], ['examiner', examiner]]) {
    await expectError(hubPath(area, project), actor, 404, 'DOCUMENT_PROJECT_NOT_FOUND')
  }
  for (const [area, actor] of [['student', advisor], ['advisor', manager], ['course-manager', otherStudent], ['examiner', manager]]) {
    await expectError(hubPath(area, project), actor, 403)
    await expectError(`/api/v1/${area}/documents/projects`, actor, 403)
  }
  const cursor = pages[0].nextCursor
  for (const query of ['?after=abc', '?after=', '?type=unknown', '?before=1', `?after=${cursor}&after=${cursor}`, '?after=' + cursor.replace('.', ':')]) {
    await expectError(hubPath('student', pagedProject, query), otherStudent, 400, 'INVALID_DOCUMENT_QUERY')
  }
  await expectError(hubPath('student', 'not-a-project'), otherStudent, 400, 'INVALID_DOCUMENT_QUERY')
  const forged = cursor.replace(/^./, (first) => (first === '0' ? '1' : '0'))
  for (const [target, query] of [[pagedProject, '?after=' + forged], [project, '?after=' + cursor], [pagedProject, `?type=continuation&after=${cursor}`],
    [pagedProject, `?after=${cursor.split('.')[0]}.report:9:0000000001`]]) {
    await expectError(hubPath('student', target, query), otherStudent, 409, 'DOCUMENT_LIST_CHANGED')
  }
  await expectError(hubPath('student', pagedProject, '?after=' + cursor), student, 404)

  // ข้อมูลก่อน cursor เปลี่ยน เช่น รายการหายจากคิวที่ปรึกษา ต้องให้โหลดใหม่ แทนการต่อรายการค้าง
  const advisorPaged = await documentsOf('advisor', advisor, pagedProject)
  assert.deepEqual(advisorPaged.filter((doc) => doc.type === 'report').map(({ key }) => key), ['report:1:0000000020'])
  // PLAN-14: ที่ปรึกษาที่ได้รับมอบหมายเปิดแบบคำขอทำต่อได้ แต่ไม่เห็นหลักฐานผลของผู้ดูแล
  assert.equal(advisorPaged.filter((doc) => doc.type === 'continuation' && doc.files.every((file) => file.kind === 'form')).length, 25)
  assert.equal(advisorPaged.length, 26)
  const studentSecond = hubPath('student', pagedProject, '?after=' + cursor)
  await asDatabaseOwner(() => database.query("UPDATE p32.continuation_requests SET title = 'เปลี่ยน' WHERE project_id = $1 AND version_number = 25", [pagedProject]))
  await expectError(studentSecond, otherStudent, 409, 'DOCUMENT_LIST_CHANGED')
  await asDatabaseOwner(() => database.query("UPDATE p32.continuation_requests SET title = 'แบ่งหน้า' WHERE project_id = $1 AND version_number = 25", [pagedProject]))
  assert.equal((await get(studentSecond, otherStudent)).status, 200)

  // ถอนสมาชิก การมอบหมาย บทบาท ปิดบัญชี และ session หมดอายุ
  const during = async (change, restore, operation) => {
    await asDatabaseOwner(() => database.query(...change))
    try { await operation() } finally { await asDatabaseOwner(() => database.query(...restore)) }
  }
  await during(['DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2', [pagedProject, otherStudent]],
    ["INSERT INTO p32.project_participants VALUES ($1, $2, 'student')", [pagedProject, otherStudent]],
    () => expectError(studentSecond, otherStudent, 404))
  await during(["DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2 AND relationship = 'advisor'", [project, advisor]],
    ["INSERT INTO p32.project_participants VALUES ($1, $2, 'advisor')", [project, advisor]], async () => {
      await expectError(hubPath('advisor', project), advisor, 404)
      assert.equal((await projectsOf('advisor', advisor)).includes(project), false)
    })
  await during(['DELETE FROM p32.course_manager_assignments WHERE course_offering_id = $1 AND user_id = $2', [id(11), manager]],
    ['INSERT INTO p32.course_manager_assignments VALUES ($1, $2)', [id(11), manager]],
    () => expectError(hubPath('course-manager', project), manager, 404))
  await during(["UPDATE p32.user_roles SET role_code = 'system_admin' WHERE user_id = $1 AND role_code = 'course_manager'", [manager]],
    ["UPDATE p32.user_roles SET role_code = 'course_manager' WHERE user_id = $1 AND role_code = 'system_admin'", [manager]], async () => {
      for (const area of ['student', 'advisor', 'course-manager', 'examiner']) await expectError(hubPath(area, project), manager, 403)
    })
  await during(['UPDATE p32.users SET is_active = FALSE WHERE user_id = $1', [otherStudent]],
    ['UPDATE p32.users SET is_active = TRUE WHERE user_id = $1', [otherStudent]],
    () => expectError(studentSecond, otherStudent, 401))
  const saved = await asDatabaseOwner(async () => (await database.query(
    'SELECT session_id, expires_at FROM p32.auth_sessions WHERE user_id = $1 AND revoked_at IS NULL', [otherStudent])).rows)
  await asDatabaseOwner(() => database.query("UPDATE p32.auth_sessions SET expires_at = created_at + interval '1 millisecond' WHERE user_id = $1", [otherStudent]))
  try {
    await expectError(studentSecond, otherStudent, 401)
  } finally {
    for (const row of saved) await asDatabaseOwner(() => database.query('UPDATE p32.auth_sessions SET expires_at = $2 WHERE session_id = $1', [row.session_id, row.expires_at]))
  }

  // สิทธิ์ฐานข้อมูล และ rollback ที่ไม่แตะข้อมูล
  const definitions = await asDatabaseOwner(async () => (await database.query(`
    SELECT p.proname, p.prosecdef, pg_get_userbyid(p.proowner) AS owner, has_function_privilege('p32_app', p.oid, 'EXECUTE') AS app,
      EXISTS (SELECT 1 FROM aclexplode(p.proacl) AS acl WHERE acl.grantee = 0) AS public
    FROM pg_proc AS p WHERE p.pronamespace = 'p32'::regnamespace
      AND p.proname IN ('document_projects', 'project_document_rows', 'list_document_projects', 'list_project_documents') ORDER BY 1`)).rows)
  assert.deepEqual(definitions.map((row) => [row.proname, row.prosecdef, row.app, row.public, row.owner]), [
    ['document_projects', false, false, false, 'p32_migrator'], ['list_document_projects', true, true, false, 'p32_migrator'],
    ['list_project_documents', true, true, false, 'p32_migrator'], ['project_document_rows', false, false, false, 'p32_migrator'],
  ])
  await assert.rejects(database.query("SELECT * FROM p32.project_document_rows($1::uuid, 'student', $2::uuid)", [otherStudent, project]), { code: '42501' })
  const rowCounts = () => asDatabaseOwner(async () => (await database.query(
    'SELECT (SELECT count(*) FROM p32.report_versions) AS r, (SELECT count(*) FROM p32.thesis_versions) AS t')).rows[0])
  const beforeRollback = await rowCounts()
  await asMigrator(() => executeMigration(dropEmailExtension))
  await asMigrator(() => executeMigration(dropPlan10))
  await asMigrator(() => executeMigration(dropPlan14))
  await asMigrator(() => executeMigration(dropDocumentHistory))
  await asMigrator(() => executeMigration(addDocumentHistory))
  await asMigrator(() => executeMigration(addPlan14))
  await asMigrator(() => executeMigration(addPlan10))
  await asMigrator(() => executeMigration(extendEmailNotifications))
  assert.deepEqual(await rowCounts(), beforeRollback)
  assert.deepEqual((await walk('student', otherStudent, pagedProject)).map((page) => page.documents.length), [20, 20, 5])
})

// ---------------------------------------------------------------------------
// PLAN-12 / LATE-01–03: ช่วงรับรายงาน งานค้าง และข้อยกเว้นหลังรอบ 3
// เวลาทดสอบควบคุมด้วยการแทนฟังก์ชัน p32.report_clock() ในฐานทดสอบเท่านั้น (เจ้าของฐานเท่านั้นที่แทนได้)
// ---------------------------------------------------------------------------
const [termA, termB] = [id(1411), id(1412)]
const [lateProject, peerProject, otherTermProject, backlogProject] = [id(1501), id(1502), id(1503), id(1504)]
const bangkok = (text) => text + '+07:00'
const rounds = {
  1: { opensAt: bangkok('2026-12-01T00:00:00'), closesAt: bangkok('2026-12-19T00:00:00') },
  2: { opensAt: bangkok('2027-01-05T00:00:00'), closesAt: bangkok('2027-01-20T00:00:00') },
  3: { opensAt: bangkok('2027-02-01T00:00:00'), closesAt: bangkok('2027-02-15T00:00:00') },
}
const shiftMs = (iso, ms) => new Date(Date.parse(iso) + ms).toISOString()
const planPdf = (label) => Buffer.from('%PDF-1.7\nplan12 ' + label + '\n%%EOF\n')

function setReportClock(iso) {
  const body = iso === null ? 'SELECT clock_timestamp()' : `SELECT '${iso}'::TIMESTAMPTZ`
  return asDatabaseOwner(() => database.exec(`CREATE OR REPLACE FUNCTION p32.report_clock() RETURNS TIMESTAMPTZ
    LANGUAGE sql VOLATILE SET search_path TO pg_catalog, pg_temp AS $clock$ ${body} $clock$`))
}

const windowPath = (offering) => `/${offering}/report-windows`
const readWindows = (offering, actor = manager) => courseRequest(windowPath(offering), { actor })
const putWindow = (offering, round, body, options = {}) =>
  courseRequest(`${windowPath(offering)}/${round}`, { method: 'PUT', body, ...options })

function send(project, round, actor, label, previousVersion) {
  const path = previousVersion === undefined ? '' : `/${previousVersion}/revisions`
  return studentReportRequest(path, { actor, project, round, body: planPdf(label) })
}

async function expectCode(response, status, code) {
  const text = await response.text()
  assert.equal(response.status, status, `${response.url} ${text}`)
  if (code) assert.equal(JSON.parse(text).code, code, response.url)
}

async function history(project, round, actor, query = '') {
  const response = await studentReportRequest('/history' + query, { actor, project, round })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  return response.json()
}

const returnReport = (project, round, version, actor = advisor) => advisorRequest(
  `/${project}/report-rounds/${round}/versions/${version}/request-changes`, { actor, method: 'POST', body: { feedback: 'แก้ตามหมายเหตุ' } })

const approveLate = (project, round, version, label, actor = advisor) => approveReport({
  actor, body: planPdf('signed ' + label), path: `/${project}/report-rounds/${round}/versions/${version}`,
})

const countVersions = (project) => asDatabaseOwner(async () => (await database.query(
  'SELECT count(*)::int AS count FROM p32.report_versions WHERE project_id = $1', [project])).rows[0].count)

function assertWindowReceipt(version, round, expected = rounds[round]) {
  assert.equal(version.receipt?.channel, 'window')
  assert.equal(version.receipt.windowRound, round)
  assert.equal(Date.parse(version.receipt.opensAt), Date.parse(expected.opensAt))
  assert.equal(Date.parse(version.receipt.closesAt), Date.parse(expected.closesAt))
  assert.equal(version.receipt.exception, null)
}

test('PLAN-12 FR-02.04/05 lets only the assigned manager keep ordered report windows per offering', async () => {
  await asDatabaseOwner(async () => {
    await database.query("INSERT INTO p32.course_offerings VALUES ($1, 'PLAN12', 2569, '2'), ($2, 'PLAN12', 2569, '3')", [termA, termB])
    await database.query('INSERT INTO p32.course_manager_assignments VALUES ($1, $2), ($3, $4)', [termA, manager, termB, otherManager])
    await database.query(`INSERT INTO p32.projects VALUES ($1, $5, 'LATE'), ($2, $5, 'PEER'), ($3, $6, 'TERM-B'), ($4, $5, 'BACKLOG')`,
      [lateProject, peerProject, otherTermProject, backlogProject, termA, termB])
    await database.query(`INSERT INTO p32.project_participants VALUES
      ($1, $5, 'student'), ($1, $7, 'advisor'), ($2, $6, 'student'), ($2, $8, 'advisor'),
      ($3, $9, 'student'), ($3, $7, 'advisor'), ($4, $9, 'student'), ($4, $7, 'advisor')`,
    [lateProject, peerProject, otherTermProject, backlogProject, student, otherStudent, advisor, otherAdvisor, examStudent])
  })
  await setReportClock(bangkok('2026-11-01T09:00:00'))

  // ยังไม่กำหนดช่วงรับ: ปฏิเสธและไม่สร้างข้อมูล
  await expectCode(await send(lateProject, 1, student, 'unset'), 409, 'REPORT_WINDOW_NOT_SET')
  assert.equal((await history(lateProject, 1, student)).receiving.next.decision, 'window_unset')

  const valid = { ...rounds[1], revision: 0 }
  for (const [options, status] of [
    [{ actor: '' }, 401], [{ actor: student }, 403], [{ actor: advisor }, 403], [{ actor: otherManager }, 404],
    [{ headers: { 'X-CSRF-Token': '' } }, 403], [{ headers: { Origin: 'https://untrusted.example' } }, 403],
  ]) await expectCode(await putWindow(termA, 1, valid, options), status)
  for (const body of [
    { opensAt: rounds[1].opensAt, revision: 0 }, { closesAt: rounds[1].closesAt, revision: 0 },
    { ...valid, opensAt: '2026-12-01T00:00:00' }, { ...valid, opensAt: bangkok('2026-02-30T00:00:00') },
    { ...valid, opensAt: '' }, { ...valid, revision: -1 }, { ...valid, extra: true },
  ]) await expectCode(await putWindow(termA, 1, body), 400, 'INVALID_REPORT_WINDOW')
  await expectCode(await putWindow(termA, 4, valid), 400, 'INVALID_REPORT_WINDOW')
  // AC-02-02: ปิดเท่ากับหรือก่อนเปิด
  await expectCode(await putWindow(termA, 1, { ...valid, closesAt: valid.opensAt }), 400, 'REPORT_WINDOW_ORDER')
  await expectCode(await putWindow(termA, 1, { ...valid, closesAt: shiftMs(valid.opensAt, -1000) }), 400, 'REPORT_WINDOW_ORDER')
  assert.deepEqual((await (await readWindows(termA)).json()).rounds.map((item) => item.state), ['unset', 'unset', 'unset'])

  // AC-02-01: เก็บเป็นช่วงเวลาเดียวกันแม้ส่งมาเป็น UTC และไม่เปลี่ยนรอบหรือภาคเรียนอื่น
  const created = await putWindow(termA, 1, { opensAt: '2026-11-30T17:00:00.000Z', closesAt: rounds[1].closesAt, revision: 0 })
  assert.equal(created.status, 200)
  assert.deepEqual(await created.json(), { roundNumber: 1, revision: 1 })
  await expectCode(await putWindow(termA, 1, valid), 409, 'REPORT_WINDOW_CHANGED')
  for (const round of [2, 3]) assert.equal((await putWindow(termA, round, { ...rounds[round], revision: 0 })).status, 200)

  const page = await (await readWindows(termA, student)).json()
  assert.equal(page.canManage, false)
  assert.deepEqual(page.rounds.map((item) => [item.roundNumber, item.state, item.revision]), [[1, 'upcoming', 1], [2, 'upcoming', 1], [3, 'upcoming', 1]])
  assert.equal(Date.parse(page.rounds[0].opensAt), Date.parse(rounds[1].opensAt))
  assert.equal((await (await readWindows(termA)).json()).canManage, true)
  assert.deepEqual((await (await readWindows(termB, otherManager)).json()).rounds.map((item) => item.state), ['unset', 'unset', 'unset'])
  await expectCode(await readWindows(termB, manager), 404, 'COURSE_REPORT_WINDOW_NOT_FOUND')
  await expectCode(await readWindows(termB, otherStudent), 404, 'COURSE_REPORT_WINDOW_NOT_FOUND')
  await expectCode(await readWindows(termA, ''), 401, 'AUTH_REQUIRED')
})

test('TC04 PLAN-12 AC-04-01 accepts from the opening instant up to but not including the closing instant', async () => {
  await setReportClock(shiftMs(rounds[1].opensAt, -1))
  await expectCode(await send(lateProject, 1, student, 'r1v1'), 409, 'REPORT_WINDOW_NOT_OPEN')
  assert.equal(await countVersions(lateProject), 0)
  const waiting = (await history(lateProject, 1, student)).receiving
  assert.equal(waiting.next.decision, 'window_not_open')
  assert.equal(Date.parse(waiting.next.opensAt), Date.parse(rounds[1].opensAt))

  await setReportClock(rounds[1].opensAt)
  await expectCode(await send(lateProject, 1, student, 'r1v1'), 201)
  await setReportClock(shiftMs(rounds[1].closesAt, -1))
  await expectCode(await send(peerProject, 1, otherStudent, 'peer r1v1'), 201)
  await expectCode(await send(lateProject, 1, student, 'again'), 409, 'REPORT_ALREADY_SUBMITTED')
  const first = (await history(lateProject, 1, student)).versions[0]
  assert.equal(Date.parse(first.submittedAt), Date.parse(rounds[1].opensAt))
  assertWindowReceipt(first, 1)
  assert.equal(Date.parse((await history(peerProject, 1, otherStudent)).versions[0].submittedAt), Date.parse(rounds[1].closesAt) - 1)

  await expectCode(await returnReport(lateProject, 1, 1), 204)
  await expectCode(await returnReport(peerProject, 1, 1, otherAdvisor), 204)
  // ณ เวลาปิดและหลังจากนั้น ปฏิเสธทั้งงานใหม่และส่งแก้ ประวัติเดิมคงอยู่
  for (const instant of [rounds[1].closesAt, shiftMs(rounds[1].closesAt, 3600000)]) {
    await setReportClock(instant)
    await expectCode(await send(lateProject, 1, student, 'r1v2', 1), 409, 'REPORT_WINDOW_CLOSED')
    await expectCode(await send(backlogProject, 1, examStudent, 'backlog r1'), 409, 'REPORT_WINDOW_CLOSED')
  }
  assert.equal(await countVersions(lateProject), 1)
  assert.equal(await countVersions(backlogProject), 0)
  const closed = await history(lateProject, 1, student)
  assert.equal(closed.receiving.next.decision, 'window_closed')
  assert.equal(closed.receiving.next.baseVersion, 1)
  assert.deepEqual(closed.versions.map((item) => item.versionNumber), [1])
})

test('TC04 PLAN-12 AC-04-02 receives backlog and revisions through a later open window keeping the source round', async () => {
  const instant = bangkok('2027-01-10T13:30:00')
  await setReportClock(instant)
  const before = (await history(lateProject, 1, student)).receiving.next
  assert.deepEqual([before.decision, before.windowRound, before.baseVersion], ['window', 2, 1])

  await expectCode(await send(lateProject, 1, student, 'stale', 2), 409, 'REPORT_NOT_REVISABLE')
  await expectCode(await send(lateProject, 1, otherStudent, 'cross', 1), 404, 'REPORT_NOT_FOUND')
  await expectCode(await send(lateProject, 1, student, 'r1v2', 1), 201)
  await expectCode(await send(backlogProject, 1, examStudent, 'backlog r1'), 201)
  await expectCode(await send(lateProject, 2, student, 'r2v1'), 201)
  await expectCode(await send(lateProject, 3, student, 'early r3'), 409, 'REPORT_WINDOW_NOT_OPEN')

  const round1 = await history(lateProject, 1, student)
  assert.equal(round1.roundNumber, 1)
  assert.deepEqual(round1.versions.map((item) => item.versionNumber), [2, 1])
  assertWindowReceipt(round1.versions[0], 2)
  assertWindowReceipt(round1.versions[1], 1)
  assert.equal(Date.parse(round1.versions[0].submittedAt), Date.parse(instant))
  assert.equal(round1.versions[1].status, 'changes_requested')
  assert.equal(round1.versions[1].advisorFeedback, 'แก้ตามหมายเหตุ')
  assert.equal(round1.receiving.next, null)
  assertWindowReceipt((await history(backlogProject, 1, examStudent)).versions[0], 2)
  assert.deepEqual((await history(lateProject, 2, student)).versions.map((item) => item.versionNumber), [1])
  for (const [version, label] of [[1, 'r1v1'], [2, 'r1v2']]) {
    const file = await studentReportRequest(`/${version}/pdf`, { actor: student, project: lateProject, round: 1 })
    assert.deepEqual(await readCheckedPrivateFile(file), planPdf(label))
  }

  // คิวที่ปรึกษาและผู้ดูแลเห็นรอบต้นทางกับช่วงรับตรงกัน
  const queue = await (await advisorRequest('?round=1')).json()
  const pending = queue.reports.find((item) => item.projectId === lateProject)
  assert.deepEqual([pending.roundNumber, pending.versionNumber, pending.receipt.windowRound], [1, 2, 2])
  await expectCode(await approveLate(lateProject, 1, 2, 'r1v2'), 204)
  const signed = (await (await managerRequest('?round=1')).json()).reports.find((item) => item.projectId === lateProject)
  assert.deepEqual([signed.versionNumber, signed.receipt.windowRound], [2, 2])
  await expectCode(await send(lateProject, 1, student, 'after approval', 2), 409, 'REPORT_NOT_REVISABLE')

  // ส่งซ้ำพร้อมกัน ได้ฉบับเดียว
  const responses = await Promise.all([send(peerProject, 1, otherStudent, 'peer r1v2', 1), send(peerProject, 1, otherStudent, 'peer r1v2', 1)])
  assert.deepEqual(responses.map((item) => item.status).sort(), [201, 409])
  assert.equal(await countVersions(peerProject), 2)
  // รอบที่ไม่มีช่วงของตัวเอง ใช้ช่วงถัดไปที่เปิดได้ และช่วงของภาคเรียนอื่นใช้แทนกันไม่ได้
  await expectCode(await send(otherTermProject, 1, examStudent, 'term b'), 409, 'REPORT_WINDOW_NOT_SET')
  assert.equal((await putWindow(termB, 2, { ...rounds[2], revision: 0 }, { actor: otherManager })).status, 200)
  await expectCode(await send(otherTermProject, 1, examStudent, 'term b'), 201)
  assertWindowReceipt((await history(otherTermProject, 1, examStudent)).versions[0], 2)
  await expectCode(await send(otherTermProject, 3, examStudent, 'term b r3'), 409, 'REPORT_WINDOW_NOT_SET')
})

test('PLAN-12 keeps closed windows unchanged and applies edits made before closing to the next submission', async () => {
  await setReportClock(bangkok('2027-01-10T14:00:00'))
  await expectCode(await putWindow(termA, 1, { ...rounds[1], closesAt: bangkok('2027-03-01T00:00:00'), revision: 1 }), 409, 'REPORT_WINDOW_ALREADY_CLOSED')
  await expectCode(await putWindow(termA, 2, { ...rounds[2], closesAt: bangkok('2027-01-10T14:00:00'), revision: 1 }), 409, 'REPORT_WINDOW_CLOSE_IN_PAST')
  await expectCode(await putWindow(termB, 1, { ...rounds[1], revision: 0 }, { actor: otherManager }), 409, 'REPORT_WINDOW_CLOSE_IN_PAST')

  const shortened = { ...rounds[2], closesAt: bangkok('2027-01-11T00:00:00'), revision: 1 }
  const edits = await Promise.all([putWindow(termA, 2, shortened), putWindow(termA, 2, shortened)])
  assert.deepEqual(edits.map((item) => item.status).sort(), [200, 409])
  await setReportClock(bangkok('2027-01-11T00:00:00'))
  await expectCode(await send(backlogProject, 2, examStudent, 'cut'), 409, 'REPORT_WINDOW_CLOSED')
  // หลักฐานของฉบับที่ส่งแล้วคงเวลาปิด ณ ตอนรับ
  assertWindowReceipt((await history(lateProject, 2, student)).versions[0], 2)

  const revisions = await asDatabaseOwner(async () => (await database.query(
    'SELECT revision, changed_by FROM p32.report_window_revisions WHERE course_offering_id = $1 AND round_number = 2 ORDER BY revision', [termA])).rows)
  assert.deepEqual(revisions.map((row) => [row.revision, row.changed_by]), [[1, manager], [2, manager]])
})

const farExpiry = bangkok('2035-01-01T00:00:00')
const exceptionBody = (baseVersion, scope = 'รายงานรอบนี้หนึ่งฉบับ', expiresAt = farExpiry) =>
  ({ baseVersion, reason: 'เหตุจำเป็นตามที่พิจารณา', scope, expiresAt })
const grantException = (project, round, body, actor = advisor, headers = {}) => advisorRequest(
  `/${project}/report-rounds/${round}/exceptions`, { actor, method: 'POST', body, headers })
const advisedProject = async (project, actor = advisor) => {
  const response = await advisorRequest('/exceptions', { actor })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  return (await response.json()).projects.find((item) => item.projectId === project)
}

test('TC04 PLAN-12 AC-04-03 accepts after round 3 only the item covered by the current advisor exception', async () => {
  await setReportClock(shiftMs(rounds[3].closesAt, -1))
  await expectCode(await grantException(lateProject, 2, exceptionBody(0)), 409, 'REPORT_EXCEPTION_NOT_AVAILABLE')
  await expectCode(await returnReport(lateProject, 2, 1), 204)

  await setReportClock(rounds[3].closesAt)
  await expectCode(await send(lateProject, 3, student, 'no exception'), 409, 'REPORT_EXCEPTION_REQUIRED')
  await expectCode(await send(lateProject, 2, student, 'no exception', 1), 409, 'REPORT_EXCEPTION_REQUIRED')
  const eligible = await advisedProject(lateProject)
  assert.equal(eligible.roundThreeClosed, true)
  assert.deepEqual(eligible.rounds.map((item) => [item.roundNumber, item.eligibleBaseVersion]), [[1, null], [2, 1], [3, 0]])

  for (const [actor, status, code] of [[otherAdvisor, 404, 'REPORT_NOT_FOUND'], [student, 403, 'FORBIDDEN'], [manager, 403, 'FORBIDDEN'], ['', 401, 'AUTH_REQUIRED']]) {
    await expectCode(await grantException(lateProject, 3, exceptionBody(0), actor), status, code)
  }
  await expectCode(await grantException(lateProject, 3, exceptionBody(0), advisor, { 'X-CSRF-Token': '' }), 403)
  await expectCode(await grantException(lateProject, 3, exceptionBody(0), advisor, { Origin: 'https://untrusted.example' }), 403)
  for (const body of [{ ...exceptionBody(0), reason: ' ' }, { ...exceptionBody(0), scope: '' }, { baseVersion: 0, reason: 'x' },
    { ...exceptionBody(0), baseVersion: -1 }, { ...exceptionBody(0), extra: 1 }, { ...exceptionBody(0), reason: 'ก'.repeat(2001) }]) {
    await expectCode(await grantException(lateProject, 3, body), 400, 'INVALID_REPORT_EXCEPTION')
  }
  await expectCode(await grantException(lateProject, 4, exceptionBody(0)), 400, 'INVALID_REPORT_ROUND')
  for (const [round, base] of [[1, 2], [2, 0], [3, 1]]) {
    await expectCode(await grantException(lateProject, round, exceptionBody(base)), 409, 'REPORT_EXCEPTION_NOT_ELIGIBLE')
  }
  await expectCode(await grantException(lateProject, 3, exceptionBody(0)), 201)
  await expectCode(await grantException(lateProject, 3, exceptionBody(0)), 409, 'REPORT_EXCEPTION_EXISTS')

  // รับเฉพาะโครงงาน รอบ และฉบับที่ระบุ
  await expectCode(await send(lateProject, 2, student, 'out of scope', 1), 409, 'REPORT_EXCEPTION_REQUIRED')
  await expectCode(await send(peerProject, 3, otherStudent, 'peer'), 409, 'REPORT_EXCEPTION_REQUIRED')
  await expectCode(await send(lateProject, 3, otherStudent, 'cross'), 403, 'FORBIDDEN')
  const open = (await history(lateProject, 3, student)).receiving.next
  assert.deepEqual([open.decision, open.baseVersion, open.exception.scope], ['exception', 0, 'รายงานรอบนี้หนึ่งฉบับ'])

  // ผู้พิจารณาต้องยังเป็นที่ปรึกษาของโครงงาน และผู้ส่งต้องยังเป็นสมาชิกขณะรับ
  await asDatabaseOwner(() => database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'advisor')", [lateProject, otherAdvisor]))
  await asDatabaseOwner(() => database.query("DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2", [lateProject, advisor]))
  await expectCode(await send(lateProject, 3, student, 'revoked advisor'), 409, 'REPORT_EXCEPTION_REQUIRED')
  assert.equal(await advisedProject(lateProject), undefined)
  await expectCode(await grantException(lateProject, 2, exceptionBody(1)), 404, 'REPORT_NOT_FOUND')
  await asDatabaseOwner(() => database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'advisor')", [lateProject, advisor]))
  await asDatabaseOwner(() => database.query("DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2", [lateProject, otherAdvisor]))
  await asDatabaseOwner(() => database.query("DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2", [lateProject, student]))
  await expectCode(await send(lateProject, 3, student, 'removed member'), 403, 'FORBIDDEN')
  await asDatabaseOwner(() => database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'student')", [lateProject, student]))

  const instant = shiftMs(rounds[3].closesAt, 86400000)
  await setReportClock(instant)
  const uses = await Promise.all([send(lateProject, 3, student, 'r3v1'), send(lateProject, 3, student, 'r3v1')])
  assert.deepEqual(uses.map((item) => item.status).sort(), [201, 409])
  const received = (await history(lateProject, 3, student)).versions[0]
  assert.deepEqual([received.receipt.channel, received.receipt.windowRound, received.receipt.opensAt], ['exception', null, null])
  assert.deepEqual([received.receipt.exception.reason, received.receipt.exception.scope, received.receipt.exception.decidedByName],
    ['เหตุจำเป็นตามที่พิจารณา', 'รายงานรอบนี้หนึ่งฉบับ', advisor])
  assert.equal(Date.parse(received.submittedAt), Date.parse(instant))

  // ข้อยกเว้นใช้ได้ครั้งเดียว ฉบับถัดไปต้องพิจารณาใหม่
  await expectCode(await returnReport(lateProject, 3, 1), 204)
  await expectCode(await send(lateProject, 3, student, 'r3v2', 1), 409, 'REPORT_EXCEPTION_REQUIRED')
  await expectCode(await grantException(lateProject, 3, exceptionBody(1, 'ฉบับแก้ของรอบ 3')), 201)
  await expectCode(await send(lateProject, 3, student, 'r3v2', 1), 201)
  const used = (await advisedProject(lateProject)).rounds[2].exceptions
  assert.deepEqual(used.map((item) => [item.baseVersion, item.usedVersion]), [[0, 1], [1, 2]])
  assert.equal((await asDatabaseOwner(async () => (await database.query('SELECT max(round_number) AS round FROM p32.report_rounds')).rows[0].round)), 3)
})

test('PLAN-12 shows only stored receipts in history and documents after every window has closed', async () => {
  await setReportClock(bangkok('2027-06-01T00:00:00'))
  // ฉบับที่มีอยู่ก่อน PLAN-12 ไม่มีหลักฐานช่วงรับ และต้องไม่ถูกเติมจากกำหนดการปัจจุบัน
  await asDatabaseOwner(async () => {
    await database.query('INSERT INTO p32.report_rounds VALUES ($1, 2)', [peerProject])
    await database.query(`INSERT INTO p32.report_versions (project_id, round_number, version_number, submitted_by, submitted_at, document_pdf)
      VALUES ($1, 2, 1, $2, '2027-01-07T00:00:00Z', $3)`, [peerProject, otherStudent, planPdf('legacy')])
  })
  assert.equal((await history(peerProject, 2, otherStudent)).versions[0].receipt, null)
  const documents = async (area, actor, project) => {
    const response = await fetch(`${baseUrl}/api/v1/${area}/documents/projects/${project}?type=report`, { headers: sessionHeaders(actor) })
    assert.equal(response.status, 200)
    return (await response.json()).documents
  }
  assert.equal((await documents('student', otherStudent, peerProject)).find((item) => item.round === 2).receipt, null)
  const summary = (items) => items.map((item) => `${item.round}-${item.version}-${item.receipt?.channel}-${item.receipt?.windowRound}`).sort()
  assert.deepEqual(summary(await documents('student', student, lateProject)),
    ['1-1-window-1', '1-2-window-2', '2-1-window-2', '3-1-exception-null', '3-2-exception-null'])
  assert.ok((await documents('course-manager', manager, lateProject)).every((item) => item.receipt?.channel))
  assert.ok((await documents('advisor', advisor, lateProject)).every((item) => item.receipt?.channel))
  await expectCode(await studentReportRequest('/history', { actor: otherStudent, project: lateProject, round: 1 }), 404, 'REPORT_NOT_FOUND')
  const old = await studentReportRequest('/1/pdf', { actor: student, project: lateProject, round: 1 })
  assert.deepEqual(await readCheckedPrivateFile(old), planPdf('r1v1'))
  await expectCode(await studentReportRequest('/1/pdf', { actor: otherStudent, project: lateProject, round: 1 }), 404, 'REPORT_NOT_FOUND')
  const older = await history(lateProject, 1, student, '?before=2')
  assert.deepEqual(older.versions.map((item) => [item.versionNumber, item.receipt.windowRound]), [[1, 1]])

  // session หมดอายุ
  const saved = await asDatabaseOwner(async () => (await database.query(
    'SELECT session_id, expires_at FROM p32.auth_sessions WHERE user_id = $1 AND revoked_at IS NULL', [student])).rows)
  await asDatabaseOwner(() => database.query("UPDATE p32.auth_sessions SET expires_at = created_at + interval '1 millisecond' WHERE user_id = $1", [student]))
  try {
    await expectCode(await send(backlogProject, 3, student, 'expired'), 401, 'AUTH_REQUIRED')
    await expectCode(await readWindows(termA, student), 401, 'AUTH_REQUIRED')
  } finally {
    for (const row of saved) await asDatabaseOwner(() => database.query('UPDATE p32.auth_sessions SET expires_at = $2 WHERE session_id = $1', [row.session_id, row.expires_at]))
  }
})

test('PLAN-12 closes the older submission functions and protects the new records and rollback', async () => {
  for (const call of [
    "SELECT p32.submit_first_report(NULL::uuid, NULL::uuid, NULL::bytea)",
    "SELECT p32.submit_report_revision(NULL::uuid, NULL::uuid, 1, NULL::bytea)",
    "SELECT p32.submit_report_with_progress(NULL::uuid, NULL::uuid, 0, NULL::bytea, 'a', 'b')",
    'SELECT * FROM p32.report_windows', 'SELECT * FROM p32.report_version_receipts', 'SELECT * FROM p32.report_late_exceptions',
    "SELECT * FROM p32.report_acceptance(NULL::uuid, 1::smallint, 0, now())",
    'CREATE OR REPLACE FUNCTION p32.report_clock() RETURNS TIMESTAMPTZ LANGUAGE sql AS $x$ SELECT now() $x$',
  ]) await assert.rejects(database.query(call), { code: '42501' }, call)

  const functions = await asDatabaseOwner(async () => (await database.query(`
    SELECT p.proname, p.prosecdef, pg_get_userbyid(p.proowner) AS owner,
      EXISTS (SELECT 1 FROM aclexplode(p.proacl) AS acl WHERE acl.grantee = 0) AS public
    FROM pg_proc AS p WHERE p.pronamespace = 'p32'::regnamespace AND p.proname IN
      ('submit_report_for_round', 'write_report_window', 'list_report_windows', 'record_report_exception',
       'list_advisor_report_exceptions', 'list_report_receipts', 'get_student_report_receiving',
       'cancel_report_exception', 'set_report_exception_expiry') ORDER BY 1`)).rows)
  assert.equal(functions.length, 9)
  assert.ok(functions.every((row) => row.prosecdef && !row.public && row.owner === 'p32_migrator'))
  await setReportClock(null)

  await asDatabaseOwner(async () => {
    await assert.rejects(database.transaction((transaction) => executeMigration(dropWindowRules, transaction)), /Confirmed report rule records exist/)
    await assert.rejects(database.transaction((transaction) => executeMigration(dropReportWindows, transaction)), /Report window records exist/)
    const rollback = new Error('rollback rehearsal')
    await assert.rejects(database.transaction(async (transaction) => {
      await transaction.exec(clearReportRuleRecords)
      await transaction.exec('SET ROLE p32_migrator')
      await executeMigration(dropEmailExtension, transaction)
      await transaction.exec('RESET ROLE')
      await executeMigration(dropWindowRules, transaction)
      assert.deepEqual(await reportRuleDefinitions(transaction), definitionsBeforeConfirmedRules)
      await executeMigration(dropReportWindows, transaction)
      const { rows: [restored] } = await transaction.query(`SELECT pg_get_functiondef('p32.submit_report_for_round(uuid,uuid,smallint,integer,bytea,text,text)'::regprocedure) AS body,
        has_function_privilege('p32_app', 'p32.submit_first_report(uuid,uuid,bytea)', 'EXECUTE') AS legacy,
        to_regclass('p32.report_windows') IS NULL AS removed`)
      assert.equal(restored.body, submitDefinitionBeforeWindows)
      assert.deepEqual([restored.legacy, restored.removed], [true, true])
      await executeMigration(addReportWindows, transaction)
      await executeMigration(confirmWindowRules, transaction)
      throw rollback
    }), rollback)
  })
  assert.equal((await history(lateProject, 1, student)).versions[0].receipt.windowRound, 2)
})

// หลาย connection มีเฉพาะ PostgreSQL จริง (restore-drill) PGlite มี connection เดียวจึงข้าม
const needsNativePostgres = process.env.P32_RESTORE_DRILL_PORT ? false : 'ต้องใช้ PostgreSQL หลาย connection ผ่าน restore-drill'

async function withAppConnections(count, operation) {
  const clients = []
  try {
    for (let index = 0; index < count; index += 1) {
      const client = new Client({
        host: '127.0.0.1', port: Number(process.env.P32_RESTORE_DRILL_PORT), user: 'p32_fixture',
        database: 'p32_fixture_source', password: process.env.P32_RESTORE_DRILL_PASSWORD, ssl: false,
        connectionTimeoutMillis: 5000,
      })
      await client.connect()
      clients.push(client)
      await client.query('SET ROLE p32_app')
    }
    return await operation(...clients)
  } finally {
    for (const client of clients) await client.end()
  }
}

const outcomeOf = async (client, sql, values) => (await client.query(sql, values)).rows[0].outcome
const submitDirect = (client, project, round, actor, base, label) => outcomeOf(client,
  'SELECT p32.submit_report_for_round($1, $2, $3::smallint, $4, $5, NULL, NULL) AS outcome', [actor, project, round, base, planPdf(label)])
const writeDirect = (client, offering, round, revision, opens, closes) => outcomeOf(client,
  'SELECT outcome FROM p32.write_report_window($1, $2, $3::smallint, $4, $5, $6)', [manager, offering, round, revision, opens, closes])

// ยืนยันว่าคำสั่งที่สองรอ lock จริง ก่อนปล่อย transaction แรก (ต้องสั้นกว่า lock_timeout 2 วินาที)
async function assertBlocked(client, pending) {
  const marker = Symbol('waiting')
  const first = await Promise.race([pending, new Promise((resolve) => setTimeout(resolve, 400, marker))])
  assert.equal(first, marker, 'expected the second statement to wait for the first transaction')
}

test('PLAN-12 native orders submissions against concurrent window edits and duplicate requests', { skip: needsNativePostgres }, async () => {
  const offering = id(1413)
  const [first, second, third] = [id(1505), id(1506), id(1507)]
  await asDatabaseOwner(async () => {
    await database.query("INSERT INTO p32.course_offerings VALUES ($1, 'PLAN12', 2569, '4')", [offering])
    await database.query('INSERT INTO p32.course_manager_assignments VALUES ($1, $2)', [offering, manager])
    await database.query("INSERT INTO p32.projects VALUES ($1, $4, 'N1'), ($2, $4, 'N2'), ($3, $4, 'N3')", [first, second, third, offering])
    for (const project of [first, second, third]) {
      await database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'advisor')", [project, examStudent, advisor])
    }
  })
  const [opens, closes, extended] = ['2027-07-01T00:00:00Z', '2027-07-30T00:00:00Z', '2027-07-31T00:00:00Z']
  await setReportClock('2027-06-30T00:00:00Z')
  try {
    await withAppConnections(2, async (one, two) => {
      assert.equal(await writeDirect(one, offering, 1, 0, opens, closes), 'saved')
      await setReportClock('2027-07-10T00:00:00Z')

      // กำหนดการกำลังเปลี่ยน: การส่งรอ แล้วบันทึกหลักฐานตามกำหนดการใหม่
      await one.query('BEGIN')
      assert.equal(await writeDirect(one, offering, 1, 1, opens, extended), 'saved')
      const waitingSubmit = submitDirect(two, first, 1, examStudent, 0, 'native first')
      await assertBlocked(two, waitingSubmit)
      await one.query('COMMIT')
      assert.equal(await waitingSubmit, 'submitted')

      // กำลังรับงาน: การแก้กำหนดการรอจนรับเสร็จ หลักฐานคงกำหนดการเดิม
      await one.query('BEGIN')
      assert.equal(await submitDirect(one, second, 1, examStudent, 0, 'native second'), 'submitted')
      const waitingWrite = writeDirect(two, offering, 1, 2, opens, closes)
      await assertBlocked(two, waitingWrite)
      await one.query('COMMIT')
      assert.equal(await waitingWrite, 'saved')

      // ส่งซ้ำจากสอง connection ได้ฉบับเดียว
      await one.query('BEGIN')
      assert.equal(await submitDirect(one, third, 1, examStudent, 0, 'native third'), 'submitted')
      const duplicate = submitDirect(two, third, 1, examStudent, 0, 'native third')
      await assertBlocked(two, duplicate)
      await one.query('COMMIT')
      assert.equal(await duplicate, 'already_submitted')

      // ข้อยกเว้นหลังรอบ 3: บันทึกพร้อมกันได้รายการเดียว และใช้พร้อมกันได้ครั้งเดียว
      assert.equal(await writeDirect(one, offering, 3, 0, '2027-08-01T00:00:00Z', '2027-08-02T00:00:00Z'), 'saved')
      await setReportClock('2027-08-03T00:00:00Z')
      const grant = (client) => outcomeOf(client,
        "SELECT p32.record_report_exception($1, $2, 3::smallint, 0, 'เหตุจำเป็น', 'หนึ่งฉบับ', '2035-01-01T00:00:00Z') AS outcome", [advisor, first])
      await one.query('BEGIN')
      assert.equal(await grant(one), 'granted')
      const secondGrant = grant(two)
      await assertBlocked(two, secondGrant)
      await one.query('COMMIT')
      assert.equal(await secondGrant, 'already_granted')

      await one.query('BEGIN')
      assert.equal(await submitDirect(one, first, 3, examStudent, 0, 'native exception'), 'submitted')
      const reuse = submitDirect(two, first, 3, examStudent, 0, 'native exception')
      await assertBlocked(two, reuse)
      await one.query('COMMIT')
      assert.equal(await reuse, 'already_submitted')
    })
    const stored = await asDatabaseOwner(async () => (await database.query(`
      SELECT project_id, round_number, version_number, channel, window_revision FROM p32.report_version_receipts
      WHERE project_id = ANY($1::uuid[]) ORDER BY project_id, round_number`, [[first, second, third]])).rows)
    assert.deepEqual(stored.map((row) => [row.project_id, row.round_number, row.version_number, row.channel, row.window_revision]), [
      [first, 1, 1, 'window', 2], [first, 3, 1, 'exception', null],
      [second, 1, 1, 'window', 2], [third, 1, 1, 'window', 3],
    ])
  } finally {
    await setReportClock(null)
  }
})

// ---------------------------------------------------------------------------
// PLAN-12 รอบแก้: กติกาที่เจ้าของยืนยัน 3 ธันวาคม 2569 และ PLAN12-REVIEW-01
// ---------------------------------------------------------------------------
async function reportRuleDefinitions(runner) {
  const { rows } = await runner.query(`
    SELECT p.oid::regprocedure::text AS name, pg_get_functiondef(p.oid) AS body,
      has_function_privilege('p32_app', p.oid, 'EXECUTE') AS app
    FROM pg_proc AS p WHERE p.pronamespace = 'p32'::regnamespace AND p.proname IN
      ('report_acceptance', 'report_window_rounds', 'report_exception_detail', 'write_report_window',
       'get_student_report_receiving', 'list_report_receipts', 'record_report_exception',
       'list_advisor_report_exceptions', 'submit_report_for_round')
    ORDER BY 1`)
  return rows
}

const clearReportRuleRecords = `DELETE FROM p32.report_version_receipts; DELETE FROM p32.report_late_exceptions;
  DELETE FROM p32.report_window_revisions; DELETE FROM p32.report_windows`

// รายวิชาและโครงงานสมมติแยกต่อเทสต์ นักศึกษา examStudent และที่ปรึกษา advisor อยู่ทุกโครงงาน
async function addPlanCourse(suffix, projectCount) {
  const offering = id(suffix)
  const projects = Array.from({ length: projectCount }, (_, index) => id(suffix * 10 + index))
  await asDatabaseOwner(async () => {
    await database.query("INSERT INTO p32.course_offerings VALUES ($1, $2, 2573, '1')", [offering, 'P12-' + suffix])
    await database.query('INSERT INTO p32.course_manager_assignments VALUES ($1, $2)', [offering, manager])
    for (const [index, project] of projects.entries()) {
      await database.query('INSERT INTO p32.projects VALUES ($1, $2, $3)', [project, offering, `G${suffix}-${index}`])
      await database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'advisor')", [project, examStudent, advisor])
    }
  })
  return { offering, projects }
}

const at = (day, time = '00:00:00') => bangkok(`${day}T${time}`)
const span = (opensAt, closesAt, revision = 0) => ({ opensAt, closesAt, revision })
const storeWindow = (offering, round, opensAt, closesAt) => asDatabaseOwner(() => database.query(
  'INSERT INTO p32.report_windows (course_offering_id, round_number, opens_at, closes_at, changed_by) VALUES ($1, $2, $3, $4, $5)',
  [offering, round, opensAt, closesAt, manager]))
const windowRounds = async (offering) => (await (await readWindows(offering)).json()).rounds
const nextItem = async (project, round) => (await history(project, round, examStudent)).receiving.next
// ที่ปรึกษาชุดทดสอบดูแลโครงงานเกินหนึ่งหน้า จึงตามตัวชี้หน้าจนพบโครงงาน
const exceptionRound = async (project, round, actor = advisor) => {
  let after = null
  do {
    const page = await (await advisorRequest('/exceptions' + (after ? '?after=' + after : ''), { actor })).json()
    const found = page.projects.find((item) => item.projectId === project)
    if (found) return found.rounds[round - 1]
    after = page.nextCursor
  } while (after)
  throw new Error('Advised project not listed: ' + project)
}
const cancelException = (project, round, exceptionId, body = { reason: 'ยกเลิกตามผลพิจารณาใหม่' }, actor = advisor, headers = {}) =>
  advisorRequest(`/${project}/report-rounds/${round}/exceptions/${exceptionId}/cancel`, { actor, method: 'POST', body, headers })
const setExpiry = (project, round, exceptionId, expiresAt, actor = advisor) =>
  advisorRequest(`/${project}/report-rounds/${round}/exceptions/${exceptionId}/expiry`, { actor, method: 'POST', body: { expiresAt } })

test('PLAN12-REVIEW-01 requires an exception after round 3 closes even while an earlier window is still open', async () => {
  const { offering, projects: [project] } = await addPlanCourse(1421, 1)
  // ข้อมูลเดิมที่ช่วงรับเหลื่อมกัน บันทึกได้ก่อนมีกติกาลำดับ
  await storeWindow(offering, 1, at('2030-12-01'), at('2030-12-20'))
  await storeWindow(offering, 3, at('2030-12-05'), at('2030-12-10'))
  await setReportClock(at('2030-12-12', '12:00:00'))

  for (const round of [1, 2, 3]) {
    await expectCode(await send(project, round, examStudent, 'late ' + round), 409, 'REPORT_EXCEPTION_REQUIRED')
    assert.equal((await nextItem(project, round)).decision, 'exception_required')
  }
  assert.equal(await countVersions(project), 0)
  assert.deepEqual((await windowRounds(offering)).map((item) => item.conflictsWith), [[3], [], [1]])
  await expectCode(await putWindow(offering, 1, span(at('2030-12-01'), at('2030-12-25'), 1)), 409, 'REPORT_WINDOW_SEQUENCE')
  assert.deepEqual((await windowRounds(offering)).map((item) => item.revision), [1, 0, 1])

  await expectCode(await grantException(project, 1, exceptionBody(0)), 201)
  await expectCode(await send(project, 2, examStudent, 'other round'), 409, 'REPORT_EXCEPTION_REQUIRED')
  await expectCode(await send(project, 1, examStudent, 'covered'), 201)
  const received = (await history(project, 1, examStudent)).versions[0].receipt
  assert.deepEqual([received.channel, received.sourceState], ['exception', 'set'])
  assert.equal(received.lateSeconds, 0)
})

test('PLAN-12 confirmed rule 5 keeps rounds 1 to 3 ordered without overlap and rule 3 allows edits before closing', async () => {
  const course = (await addPlanCourse(1422, 1)).offering
  const other = (await addPlanCourse(1423, 1)).offering
  const skipped = (await addPlanCourse(1424, 1)).offering
  await setReportClock(at('2030-01-01'))
  const march = [at('2030-03-01'), at('2030-03-31')]

  await expectCode(await putWindow(course, 2, span(...march)), 200)
  for (const [round, opens, closes] of [
    [1, at('2030-02-01'), at('2030-03-01', '00:00:01')], [1, at('2030-04-01'), at('2030-04-30')],
    [3, at('2030-03-15'), at('2030-05-01')], [3, at('2030-01-05'), at('2030-01-20')], [1, march[0], march[1]],
  ]) await expectCode(await putWindow(course, round, span(opens, closes)), 409, 'REPORT_WINDOW_SEQUENCE')
  // ต่อกันพอดีได้
  await expectCode(await putWindow(course, 1, span(at('2030-02-01'), march[0])), 200)
  await expectCode(await putWindow(course, 3, span(march[1], at('2030-04-30'))), 200)
  await expectCode(await putWindow(course, 2, span(march[0], at('2030-03-31', '00:00:01'), 1)), 409, 'REPORT_WINDOW_SEQUENCE')
  await expectCode(await putWindow(course, 2, span(at('2030-02-28'), march[1], 1)), 409, 'REPORT_WINDOW_SEQUENCE')
  assert.deepEqual((await windowRounds(course)).map((item) => [item.revision, item.conflictsWith]), [[1, []], [1, []], [1, []]])

  // รายวิชา/ภาคเรียนอื่นใช้เวลาซ้อนกับรายวิชานี้ได้
  await expectCode(await putWindow(other, 1, span(...march)), 200)
  // คู่ที่ไม่ติดกันก็ตรวจ แม้รอบ 2 ยังไม่ตั้ง
  await expectCode(await putWindow(skipped, 3, span(...march)), 200)
  await expectCode(await putWindow(skipped, 1, span(at('2030-03-15'), at('2030-04-15'))), 409, 'REPORT_WINDOW_SEQUENCE')

  // ช่วงที่เปิดแล้วแต่ยังไม่ปิด แก้ได้ทั้งเวลาเปิดและปิด เมื่อปิดแล้วคงประวัติเดิม
  await setReportClock(at('2030-02-10'))
  await expectCode(await putWindow(course, 1, span(at('2030-02-05'), march[0], 1)), 200)
  await expectCode(await putWindow(course, 1, span(at('2030-02-15'), march[0], 2)), 200)
  assert.equal((await windowRounds(course))[0].state, 'upcoming')
  await setReportClock(march[0])
  await expectCode(await putWindow(course, 1, span(at('2030-02-15'), at('2030-03-01', '12:00:00'), 3)), 409, 'REPORT_WINDOW_ALREADY_CLOSED')
  const stored = await asDatabaseOwner(async () => (await database.query(
    'SELECT revision FROM p32.report_window_revisions WHERE course_offering_id = $1 AND round_number = 1 ORDER BY 1', [course])).rows)
  assert.deepEqual(stored.map((row) => row.revision), [1, 2, 3])
})

test('PLAN-12 confirmed rules 1 and 2 pass work forward only and report lateness from stored evidence', async () => {
  const unset = await addPlanCourse(1425, 1)
  const dated = await addPlanCourse(1426, 2)
  const [bare] = unset.projects
  const [slow, prompt] = dated.projects
  await setReportClock(at('2030-04-01'))
  await expectCode(await putWindow(unset.offering, 3, span(at('2030-06-01'), at('2030-06-30'))), 200)
  await expectCode(await putWindow(dated.offering, 1, span(at('2030-05-01'), at('2030-05-10'))), 200)
  await expectCode(await putWindow(dated.offering, 3, span(at('2030-06-01'), at('2030-06-10'))), 200)
  await expectCode(await send(bare, 1, examStudent, 'too early'), 409, 'REPORT_WINDOW_NOT_SET')

  // ย้อนไปส่งผ่านช่วงของรอบก่อนไม่ได้ แม้รอบต้นทางยังไม่ตั้งช่วงรับ
  await setReportClock(at('2030-05-02'))
  await expectCode(await send(prompt, 2, examStudent, 'backward'), 409, 'REPORT_WINDOW_NOT_SET')
  await expectCode(await send(prompt, 1, examStudent, 'on time'), 201)
  const own = (await history(prompt, 1, examStudent)).versions[0].receipt
  assert.deepEqual([own.windowRound, own.sourceState, own.lateSeconds], [1, 'set', 0])

  await setReportClock(at('2030-05-05'))
  for (const round of [1, 2]) {
    await expectCode(await send(bare, round, examStudent, 'closed ' + round), 409, 'REPORT_WINDOW_NOT_SET')
  }
  await setReportClock(at('2030-06-02'))
  for (const round of [1, 2]) {
    const next = await nextItem(bare, round)
    assert.deepEqual([next.decision, next.windowRound, next.sourceState], ['window', 3, 'unset'])
    await expectCode(await send(bare, round, examStudent, 'via three ' + round), 201)
    const receipt = (await history(bare, round, examStudent)).versions[0].receipt
    assert.deepEqual([receipt.windowRound, receipt.sourceState, receipt.sourceClosesAt, receipt.lateSeconds], [3, 'unset', null, null])
  }
  await expectCode(await send(slow, 1, examStudent, 'round one via three'), 201)
  const backlog = (await history(slow, 1, examStudent)).versions[0].receipt
  assert.deepEqual([backlog.windowRound, backlog.sourceState], [3, 'set'])
  assert.equal(Date.parse(backlog.sourceClosesAt), Date.parse(at('2030-05-10')))
  assert.equal(backlog.lateSeconds, (Date.parse(at('2030-06-02')) - Date.parse(at('2030-05-10'))) / 1000)
  // คิวที่ปรึกษาและ /documents ใช้หลักฐานชุดเดียวกัน
  const queued = (await (await advisorRequest('?round=1')).json()).reports.find((item) => item.projectId === slow)
  assert.deepEqual(queued.receipt, backlog)
  const documents = await (await fetch(`${baseUrl}/api/v1/student/documents/projects/${slow}?type=report`, { headers: sessionHeaders(examStudent) })).json()
  assert.deepEqual(documents.documents[0].receipt, backlog)
})

test('PLAN-12 confirmed rule 4 expires and cancels single-use exceptions with their history', async () => {
  const { offering, projects: [used, withdrawn, spare] } = await addPlanCourse(1427, 3)
  await storeWindow(offering, 3, at('2030-07-01'), at('2030-07-02'))
  const now = at('2030-07-05')
  const expiry = at('2030-07-10')
  await setReportClock(now)

  const { expiresAt: ignored, ...withoutExpiry } = exceptionBody(0)
  for (const body of [withoutExpiry, exceptionBody(0, 'x', '2030-07-10T00:00:00'), exceptionBody(0, 'x', 'soon'), exceptionBody(0, 'x', null)]) {
    await expectCode(await grantException(used, 3, body), 400, 'INVALID_REPORT_EXCEPTION')
  }
  await expectCode(await grantException(used, 3, exceptionBody(0, 'x', now)), 409, 'REPORT_EXCEPTION_EXPIRY_PAST')
  await expectCode(await grantException(used, 3, exceptionBody(0, 'หนึ่งฉบับ', expiry)), 201)
  const first = (await exceptionRound(used, 3)).exceptions[0]
  assert.deepEqual([first.state, first.canCancel, first.canSetExpiry, first.expirySetByName], ['pending', true, false, advisor])
  assert.equal(Date.parse(first.expiresAt), Date.parse(expiry))

  // ณ เวลาหมดอายุและหลังจากนั้นใช้ไม่ได้
  for (const instant of [expiry, shiftMs(expiry, 1000)]) {
    await setReportClock(instant)
    await expectCode(await send(used, 3, examStudent, 'expired'), 409, 'REPORT_EXCEPTION_REQUIRED')
  }
  assert.equal((await nextItem(used, 3)).priorException, 'expired')
  assert.equal((await exceptionRound(used, 3)).exceptions[0].state, 'expired')
  await expectCode(await cancelException(used, 3, first.exceptionId), 409, 'REPORT_EXCEPTION_EXPIRED')

  await setReportClock(shiftMs(expiry, -1))
  await expectCode(await grantException(used, 3, exceptionBody(0)), 409, 'REPORT_EXCEPTION_EXISTS')
  const open = await nextItem(used, 3)
  assert.deepEqual([open.decision, Date.parse(open.exception.expiresAt)], ['exception', Date.parse(expiry)])
  await expectCode(await send(used, 3, examStudent, 'just in time'), 201)
  await expectCode(await send(used, 3, examStudent, 'just in time'), 409, 'REPORT_ALREADY_SUBMITTED')
  const spent = (await exceptionRound(used, 3)).exceptions[0]
  assert.deepEqual([spent.state, spent.usedVersion, spent.usedByName, spent.canCancel], ['used', 1, examStudent, false])
  await expectCode(await cancelException(used, 3, first.exceptionId), 409, 'REPORT_EXCEPTION_USED')
  assert.equal(Date.parse((await history(used, 3, examStudent)).versions[0].receipt.exception.expiresAt), Date.parse(expiry))

  // ยกเลิกก่อนใช้
  await setReportClock(now)
  await expectCode(await grantException(withdrawn, 3, exceptionBody(0)), 201)
  const target = (await exceptionRound(withdrawn, 3)).exceptions[0].exceptionId
  for (const [actor, status] of [['', 401], [examStudent, 403], [manager, 403], [otherAdvisor, 404]]) {
    await expectCode(await cancelException(withdrawn, 3, target, undefined, actor), status)
  }
  await expectCode(await cancelException(withdrawn, 3, target, undefined, advisor, { 'X-CSRF-Token': '' }), 403)
  await expectCode(await cancelException(withdrawn, 3, target, undefined, advisor, { Origin: 'https://untrusted.example' }), 403)
  for (const body of [{ reason: ' ' }, {}, { reason: 'x', extra: 1 }, { reason: 'ก'.repeat(2001) }]) {
    await expectCode(await cancelException(withdrawn, 3, target, body), 400, 'INVALID_REPORT_EXCEPTION')
  }
  await expectCode(await cancelException(spare, 3, target), 404, 'REPORT_NOT_FOUND')
  await expectCode(await cancelException(withdrawn, 2, target), 404, 'REPORT_NOT_FOUND')
  const cancelled = await cancelException(withdrawn, 3, target)
  assert.equal(cancelled.status, 200)
  assert.deepEqual(await cancelled.json(), { status: 'cancelled' })
  await expectCode(await cancelException(withdrawn, 3, target), 409, 'REPORT_EXCEPTION_CANCELLED')
  await expectCode(await send(withdrawn, 3, examStudent, 'cancelled'), 409, 'REPORT_EXCEPTION_REQUIRED')
  assert.equal((await nextItem(withdrawn, 3)).priorException, 'cancelled')
  const record = (await exceptionRound(withdrawn, 3)).exceptions[0]
  assert.deepEqual([record.state, record.cancelledByName, record.cancelReason, record.decidedByName],
    ['cancelled', advisor, 'ยกเลิกตามผลพิจารณาใหม่', advisor])
  assert.equal(Date.parse(record.cancelledAt), Date.parse(now))
  await expectCode(await setExpiry(withdrawn, 3, target, farExpiry), 409, 'REPORT_EXCEPTION_CANCELLED')

  await expectCode(await grantException(withdrawn, 3, exceptionBody(0)), 201)
  const replacement = (await exceptionRound(withdrawn, 3)).exceptions.find((item) => item.state === 'pending')
  await expectCode(await setExpiry(withdrawn, 3, replacement.exceptionId, farExpiry), 409, 'REPORT_EXCEPTION_EXPIRY_SET')
  await expectCode(await send(withdrawn, 3, examStudent, 'replacement'), 201)
  assert.deepEqual((await exceptionRound(withdrawn, 3)).exceptions.map((item) => item.state).sort(), ['cancelled', 'used'])
})

test('PLAN-12 exceptions saved without an expiry stay unusable until their current decider sets one', async () => {
  const { offering, projects: [legacy, orphaned] } = await addPlanCourse(1428, 2)
  await storeWindow(offering, 3, at('2030-08-01'), at('2030-08-02'))
  const now = at('2030-08-05')
  await setReportClock(now)
  await asDatabaseOwner(async () => {
    await database.query("INSERT INTO p32.project_participants VALUES ($1, $3, 'advisor'), ($2, $3, 'advisor')", [legacy, orphaned, otherAdvisor])
    await database.query(`INSERT INTO p32.report_late_exceptions (project_id, round_number, base_version, reason, scope, decided_by, decided_at)
      VALUES ($1, 3, 0, 'ข้อมูลเดิม', 'หนึ่งฉบับ', $3, '2030-08-03T00:00:00Z'), ($2, 3, 0, 'ข้อมูลเดิม', 'หนึ่งฉบับ', $4, '2030-08-03T00:00:00Z')`,
    [legacy, orphaned, advisor, otherAdvisor])
    await database.query("DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2", [orphaned, otherAdvisor])
  })

  await expectCode(await send(legacy, 3, examStudent, 'no expiry'), 409, 'REPORT_EXCEPTION_REQUIRED')
  assert.equal((await nextItem(legacy, 3)).priorException, 'needs_expiry')
  const mine = (await exceptionRound(legacy, 3)).exceptions[0]
  assert.deepEqual([mine.state, mine.expiresAt, mine.canSetExpiry, mine.canCancel], ['needs_expiry', null, true, true])
  const theirs = (await exceptionRound(legacy, 3, otherAdvisor)).exceptions[0]
  assert.deepEqual([theirs.canSetExpiry, theirs.canCancel], [false, true])
  await expectCode(await grantException(legacy, 3, exceptionBody(0)), 409, 'REPORT_EXCEPTION_EXISTS')
  await expectCode(await setExpiry(legacy, 3, mine.exceptionId, farExpiry, otherAdvisor), 403, 'REPORT_EXCEPTION_NOT_DECIDER')
  await expectCode(await setExpiry(legacy, 3, mine.exceptionId, farExpiry, examStudent), 403, 'FORBIDDEN')
  await expectCode(await setExpiry(legacy, 3, mine.exceptionId, 'soon'), 400, 'INVALID_REPORT_EXCEPTION')
  await expectCode(await setExpiry(legacy, 3, mine.exceptionId, now), 409, 'REPORT_EXCEPTION_EXPIRY_PAST')
  const saved = await setExpiry(legacy, 3, mine.exceptionId, farExpiry)
  assert.equal(saved.status, 200)
  assert.deepEqual(await saved.json(), { status: 'saved' })
  await expectCode(await setExpiry(legacy, 3, mine.exceptionId, farExpiry), 409, 'REPORT_EXCEPTION_EXPIRY_SET')
  const dated = (await exceptionRound(legacy, 3)).exceptions[0]
  assert.deepEqual([dated.state, dated.expirySetByName, dated.decidedByName], ['pending', advisor, advisor])
  assert.equal(Date.parse(dated.expirySetAt), Date.parse(now))
  assert.equal(Date.parse(dated.decidedAt), Date.parse('2030-08-03T00:00:00Z'))
  await expectCode(await send(legacy, 3, examStudent, 'dated'), 201)

  // ผู้พิจารณาถูกถอน: ใช้ไม่ได้ ที่ปรึกษาปัจจุบันยกเลิกหรือพิจารณาใหม่ได้
  const orphan = (await exceptionRound(orphaned, 3)).exceptions[0]
  assert.deepEqual([orphan.state, orphan.canSetExpiry, orphan.canCancel], ['decider_inactive', false, true])
  await expectCode(await setExpiry(orphaned, 3, orphan.exceptionId, farExpiry, otherAdvisor), 404, 'REPORT_NOT_FOUND')
  await expectCode(await send(orphaned, 3, examStudent, 'orphan'), 409, 'REPORT_EXCEPTION_REQUIRED')
  await expectCode(await cancelException(orphaned, 3, orphan.exceptionId), 200)
  await expectCode(await grantException(orphaned, 3, exceptionBody(0)), 201)
  await expectCode(await send(orphaned, 3, examStudent, 'new decision'), 201)
})

test('PLAN-12 upgrades first-round records without inventing expiry or source windows', async () => {
  const { offering, projects: [own, backlog, pending] } = await addPlanCourse(1429, 3)
  await setReportClock(at('2030-09-01'))
  try {
    await asDatabaseOwner(async () => {
      const rollback = new Error('upgrade rehearsal')
      await assert.rejects(database.transaction(async (transaction) => {
        const clock = (iso) => transaction.exec(`CREATE OR REPLACE FUNCTION p32.report_clock() RETURNS TIMESTAMPTZ
          LANGUAGE sql VOLATILE SET search_path TO pg_catalog, pg_temp AS $clock$ SELECT '${iso}'::TIMESTAMPTZ $clock$`)
        const outcome = async (sql, values) => (await transaction.query(sql, values)).rows[0].outcome
        const submit = (project, round, label) => outcome(
          'SELECT p32.submit_report_for_round($1, $2, $3::smallint, 0, $4, NULL, NULL) AS outcome', [examStudent, project, round, planPdf(label)])
        const grantFirst = (project) => outcome(
          "SELECT p32.record_report_exception($1, $2, 3::smallint, 0, 'เดิม', 'หนึ่งฉบับ') AS outcome", [advisor, project])
        const write = (round, opens, closes) => outcome(
          'SELECT outcome FROM p32.write_report_window($1, $2, $3::smallint, 0, $4, $5)', [manager, offering, round, opens, closes])

        await transaction.exec(clearReportRuleRecords)
        await transaction.exec('SET ROLE p32_migrator')
        await executeMigration(dropEmailExtension, transaction)
        await transaction.exec('RESET ROLE')
        await executeMigration(dropWindowRules, transaction)
        assert.equal(await write(1, at('2030-09-01'), at('2030-09-10')), 'saved')
        assert.equal(await write(3, at('2030-10-01'), at('2030-10-10')), 'saved')
        assert.equal(await submit(own, 1, 'first own'), 'submitted')
        await clock(at('2030-10-02'))
        assert.equal(await submit(backlog, 1, 'first backlog'), 'submitted')
        await clock(at('2030-10-11'))
        assert.equal(await grantFirst(own), 'granted')
        assert.equal(await submit(own, 3, 'first exception'), 'submitted')
        assert.equal(await grantFirst(pending), 'granted')

        await executeMigration(confirmWindowRules, transaction)
        const receipts = (await transaction.query(`SELECT project_id, round_number, channel, source_state, source_closes_at
          FROM p32.report_version_receipts WHERE project_id = ANY($1::uuid[]) ORDER BY project_id, round_number`, [[own, backlog]])).rows
        // เติมได้เฉพาะฉบับที่รับผ่านช่วงของรอบตัวเอง เพราะหลักฐานคือช่วงรับที่เก็บกับฉบับนั้นเอง
        assert.deepEqual(receipts.map((row) => [row.project_id, row.round_number, row.channel, row.source_state]), [
          [own, 1, 'window', 'set'], [own, 3, 'exception', null], [backlog, 1, 'window', null],
        ])
        assert.equal(Date.parse(receipts[0].source_closes_at), Date.parse(at('2030-09-10')))
        const kept = (await transaction.query(`SELECT project_id, expires_at, cancelled_at FROM p32.report_late_exceptions
          WHERE project_id = ANY($1::uuid[]) ORDER BY project_id`, [[own, pending]])).rows
        assert.deepEqual(kept.map((row) => [row.expires_at, row.cancelled_at]), [[null, null], [null, null]])
        assert.equal(await submit(pending, 3, 'needs expiry'), 'exception_required')
        const exceptionOf = async (project) => (await transaction.query(
          'SELECT exception_id FROM p32.report_late_exceptions WHERE project_id = $1', [project])).rows[0].exception_id
        const setDirect = async (project) => outcome('SELECT p32.set_report_exception_expiry($1, $2, 3::smallint, $3, $4) AS outcome',
          [advisor, project, await exceptionOf(project), at('2030-10-20')])
        assert.equal(await setDirect(pending), 'saved')
        assert.equal(await submit(pending, 3, 'with expiry'), 'submitted')
        assert.equal(await setDirect(own), 'already_used')
        throw rollback
      }), rollback)
    })
  } finally {
    await setReportClock(null)
  }
})

test('PLAN-12 confirmed rules keep new records private and refuse to drop them', async () => {
  for (const call of [
    "SELECT p32.report_exception_state(NULL::uuid, now())",
    "SELECT p32.record_report_exception(NULL::uuid, NULL::uuid, 3::smallint, 0, 'a', 'b')",
    'UPDATE p32.report_late_exceptions SET cancelled_at = NULL',
  ]) await assert.rejects(database.query(call), (error) => ['42501', '42883'].includes(error.code), call)
  await asDatabaseOwner(async () => {
    await assert.rejects(database.transaction((transaction) => executeMigration(dropWindowRules, transaction)), /Confirmed report rule records exist/)
  })
})

test('PLAN-12 native orders cancellation, advisor removal and overlapping windows against other connections', { skip: needsNativePostgres }, async () => {
  const { offering, projects: [cancelFirst, submitFirst, removed, kept] } = await addPlanCourse(1431, 4)
  const empty = (await addPlanCourse(1432, 1)).offering
  await storeWindow(offering, 3, '2027-09-01T00:00:00Z', '2027-09-02T00:00:00Z')
  await asDatabaseOwner(() => database.query("INSERT INTO p32.project_participants VALUES ($1, $3, 'advisor'), ($2, $3, 'advisor')", [removed, kept, otherAdvisor]))
  await setReportClock('2027-09-05T00:00:00Z')
  try {
    await withAppConnections(3, async (one, two, owner) => {
      await owner.query('RESET ROLE')
      const grant = async (project, actor) => {
        assert.equal(await outcomeOf(one,
          "SELECT p32.record_report_exception($1, $2, 3::smallint, 0, 'เหตุ', 'หนึ่งฉบับ', '2035-01-01T00:00:00Z') AS outcome", [actor, project]), 'granted')
        return (await owner.query('SELECT exception_id FROM p32.report_late_exceptions WHERE project_id = $1', [project])).rows[0].exception_id
      }
      const cancel = (client, project, exceptionId) => outcomeOf(client,
        "SELECT p32.cancel_report_exception($1, $2, 3::smallint, $3, 'ยกเลิก') AS outcome", [advisor, project, exceptionId])
      const submit = (client, project) => submitDirect(client, project, 3, examStudent, 0, 'native ' + project)
      const remove = (client, project) => client.query(
        "DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2", [project, otherAdvisor])
      const ordered = async (firstClient, first, secondClient, second) => {
        await firstClient.query('BEGIN')
        const firstResult = await first(firstClient)
        const waiting = second(secondClient)
        await assertBlocked(secondClient, waiting)
        await firstClient.query('COMMIT')
        return [firstResult, await waiting]
      }

      const a = await grant(cancelFirst, advisor)
      assert.deepEqual(await ordered(one, (c) => cancel(c, cancelFirst, a), two, (c) => submit(c, cancelFirst)), ['cancelled', 'exception_required'])
      const b = await grant(submitFirst, advisor)
      assert.deepEqual(await ordered(one, (c) => submit(c, submitFirst), two, (c) => cancel(c, submitFirst, b)), ['submitted', 'already_used'])

      // ผู้พิจารณาถูกถอนระหว่างดำเนินการ: ถอนก่อนส่งถูกปฏิเสธ ส่งก่อนการถอนต้องรอ
      await grant(removed, otherAdvisor)
      const [, refused] = await ordered(owner, (c) => remove(c, removed), two, (c) => submit(c, removed))
      assert.equal(refused, 'exception_required')
      await grant(kept, otherAdvisor)
      const [accepted] = await ordered(one, (c) => submit(c, kept), owner, (c) => remove(c, kept))
      assert.equal(accepted, 'submitted')

      // สร้างช่วงที่ซ้อนกันพร้อมกันสองรอบ ได้เพียงรอบเดียว
      const create = (client, round) => outcomeOf(client, 'SELECT outcome FROM p32.write_report_window($1, $2, $3::smallint, 0, $4, $5)',
        [manager, empty, round, '2027-10-01T00:00:00Z', '2027-10-30T00:00:00Z'])
      assert.deepEqual(await ordered(one, (c) => create(c, 1), two, (c) => create(c, 2)), ['saved', 'sequence_conflict'])
    })
  } finally {
    await setReportClock(null)
  }
})

test('PLAN-13 native orders advisor review, advisor removal, new versions and similarity records across connections', { skip: needsNativePostgres }, async () => {
  const offering = id(1650)
  const [first, second, third] = [id(1651), id(1652), id(1653)]
  const requests = {}
  await asDatabaseOwner(async () => {
    await database.query("INSERT INTO p32.course_offerings VALUES ($1, 'PLAN13', 2569, '6')", [offering])
    await database.query('INSERT INTO p32.course_manager_assignments VALUES ($1, $2)', [offering, manager])
    for (const [index, project] of [first, second, third].entries()) {
      await database.query('INSERT INTO p32.projects VALUES ($1, $2, $3)', [project, offering, 'NX' + index])
      await database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'advisor')", [project, examStudent, advisor])
      requests[project] = (await database.query(`INSERT INTO p32.exam_requests (project_id, title, submitted_by, form_pdf, manuscript_pdf, supporting_pdf)
        VALUES ($1, 'คำขอพร้อมกัน', $2, $3, $3, $3) RETURNING request_id`, [project, examStudent, pdf])).rows[0].request_id
    }
  })
  const certify = (client, request) => outcomeOf(client,
    "SELECT p32.record_exam_advisor_review($1, $2, 'certified', '', $3) AS outcome", [advisor, request, signedExamPdf(request)])
  const giveBack = (client, request) => outcomeOf(client,
    "SELECT p32.record_exam_advisor_review($1, $2, 'changes_requested', 'แก้', NULL) AS outcome", [advisor, request])
  const similarity = (client, request, previous) => outcomeOf(client,
    "SELECT p32.record_exam_similarity_check($1, $2, $3, 12.5, 'acceptable', 'ผู้พิจารณา', 'ผลภายนอก', $4) AS outcome",
    [manager, request, previous, pdf])
  const revise = async (client, project) => (await client.query('SELECT outcome FROM p32.revise_exam_request($1, $2, $3, $4, $5, $5, $5)',
    [examStudent, project, requests[project], 'ฉบับใหม่', pdf])).rows[0].outcome
  const remove = (client, project) => client.query(
    "DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2 AND relationship = 'advisor'", [project, advisor])

  await withAppConnections(3, async (one, two, owner) => {
    await owner.query('RESET ROLE')
    const ordered = async (firstClient, firstOperation, secondClient, secondOperation) => {
      await firstClient.query('BEGIN')
      const firstResult = await firstOperation(firstClient)
      const waiting = secondOperation(secondClient)
      await assertBlocked(secondClient, waiting)
      await firstClient.query('COMMIT')
      return [firstResult, await waiting]
    }
    // รับรองกับส่งกลับพร้อมกัน ได้ผลเดียว
    assert.deepEqual(await ordered(one, (c) => certify(c, requests[first]), two, (c) => giveBack(c, requests[first])), ['saved', 'conflict'])
    // บันทึกผลตรวจความซ้ำจากจำนวนเดิมพร้อมกัน ได้รายการเดียว
    assert.deepEqual(await ordered(one, (c) => similarity(c, requests[first], 0), two, (c) => similarity(c, requests[first], 0)), ['saved', 'conflict'])
    // ผู้ดูแลส่งกลับ แล้วส่งฉบับใหม่ก่อนบันทึกผลตรวจของฉบับเก่า
    assert.equal(await outcomeOf(one, "SELECT p32.record_exam_document_review($1, $2, 'changes_requested', 'แก้') AS outcome", [manager, requests[first]]), 'saved')
    assert.deepEqual(await ordered(one, (c) => revise(c, first), two, (c) => similarity(c, requests[first], 1)), ['saved', 'conflict'])
    // ถอนที่ปรึกษาก่อน การรับรองที่รออยู่ต้องไม่สำเร็จ
    const [, afterRemoval] = await ordered(owner, async (c) => { await remove(c, second) }, one, (c) => certify(c, requests[second]))
    assert.equal(afterRemoval, 'not_found')
    // รับรองก่อน การถอนต้องรอจนบันทึกเสร็จ
    const [saved] = await ordered(one, (c) => certify(c, requests[third]), owner, (c) => remove(c, third))
    assert.equal(saved, 'saved')
  })
  const stored = await asDatabaseOwner(async () => (await database.query(`SELECT
    (SELECT count(*)::int FROM p32.exam_advisor_reviews WHERE request_id = ANY($1)) AS reviews,
    (SELECT count(*)::int FROM p32.exam_similarity_checks WHERE request_id = ANY($1)) AS checks`, [Object.values(requests)])).rows[0])
  assert.deepEqual(stored, { reviews: 2, checks: 1 })
})

// ---------------------------------------------------------------------------
// PLAN-14: ประเมินทำต่อและข้อยกเว้น (FR-06.03–05) รุ่นเช็กลิสต์เล่ม (FR-12.02–03)
// กรอบแก้หลังสอบ 14 วันจากวันประกาศผลจริง และวันเริ่ม/ครบกำหนด I (FR-14.03–04)
// ---------------------------------------------------------------------------

const planFile = (label) => Buffer.from('%PDF-1.7\nplan14 ' + label + '\n%%EOF\n')

// วันที่ตามเวลาไทย เลื่อนจากวันนี้ ใช้เฉพาะกับข้อมูลสมมติ
const bangkokDay = (offset = 0) => new Date(Date.now() + 7 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10)

async function plan14Json(path, actor) {
  const response = await examCall(path, actor)
  assert.equal(response.status, 200, path)
  return response.json()
}

async function plan14Code(response, status, code) {
  const body = await response.json()
  assert.deepEqual([response.status, body.code], [status, code])
  return body.message
}

async function plan14Find(root, actor, requestId) {
  let after = null
  do {
    const page = await plan14Json(root + (after ? '?after=' + after : ''), actor)
    const found = page.requests.find((item) => item.requestId === requestId)
    if (found) return found
    after = page.nextCursor
  } while (after)
  return null
}

const assessFields = (previous, percent, chapters = [true, true, true], extra = {}) => ({
  previous: String(previous), progressPercent: percent, chapter1Complete: String(chapters[0]),
  chapter2Complete: String(chapters[1]), chapter3Complete: String(chapters[2]), pdf: planFile('assessment ' + previous), ...extra,
})

test('PLAN-14 FR-06.03–05 keeps each advisor assessment and exception on its request version, apart from the decision', async (context) => {
  const { projects: [project, legacyProject] } = await addPlanCourse(1701, 2)
  const studentPath = `/api/v1/student/continuation/projects/${project}`
  const advisorRoot = '/api/v1/advisor/continuation'
  const managerRoot = '/api/v1/course-manager/continuation'
  const submit = async (target, previous) => {
    const response = await examCall(`/api/v1/student/continuation/projects/${target}`, examStudent, {
      fields: { title: 'ทำต่อสมมติ', ...(previous && { previousRequestId: previous }), pdf: planFile('form ' + (previous ?? target)) },
    })
    assert.equal(response.status, 201)
    return (await response.json()).requestId
  }
  const requestId = await submit(project)
  const legacy = await submit(legacyProject)
  assert.equal((await examCall(`${managerRoot}/${legacy}/decision`, manager, {
    fields: { outcome: 'approved', note: 'ผลเดิม', pdf: planFile('legacy decision') },
  })).status, 204)

  const advisorItem = (target = requestId, actor = advisor) => plan14Find(advisorRoot, actor, target)
  const assess = (fields, actor = advisor, headers, target = requestId) =>
    examCall(`${advisorRoot}/${target}/assessments`, actor, { fields, headers })
  const except = (sequence, fields = {}, actor = advisor, headers) =>
    examCall(`${advisorRoot}/${requestId}/assessments/${sequence}/exception`, actor, {
      fields: { outcome: 'granted', reason: 'งานใกล้เสร็จตามดุลยพินิจ', pdf: planFile('exception ' + sequence), ...fields }, headers,
    })

  await context.test('only the assigned advisor reads the request and its form', async () => {
    const item = await advisorItem()
    assert.deepEqual([item.versionNumber, item.status, item.isLatest, item.assessments], [1, 'submitted', true, []])
    assert.equal(item.formPdfBytes, planFile('form ' + project).length)
    assert.equal(await advisorItem(requestId, otherAdvisor), null)
    assert.equal((await examCall(advisorRoot, examStudent)).status, 403)
    assert.equal((await examCall(advisorRoot, manager)).status, 403)
    assert.equal((await examCall(advisorRoot, '')).status, 401)
    assert.deepEqual(await readCheckedPrivateFile(await examCall(`${advisorRoot}/${requestId}/form`, advisor)), planFile('form ' + project))
    assert.equal((await examCall(`${advisorRoot}/${requestId}/form`, otherAdvisor)).status, 404)
    // ที่ปรึกษาไม่ได้รับหลักฐานผลพิจารณาของผู้ดูแล
    assert.equal((await examCall(`${advisorRoot}/${legacy}/evidence`, advisor)).status, 404)
    assert.deepEqual((await advisorItem(legacy)).assessments, [], 'no result is invented for older requests')
  })

  await context.test('rejects wrong roles, origins and incomplete or invalid evidence', async () => {
    assert.equal((await assess(assessFields(0, '80'), manager)).status, 403)
    assert.equal((await assess(assessFields(0, '80'), examStudent)).status, 403)
    assert.equal((await assess(assessFields(0, '80'), otherAdvisor)).status, 404)
    assert.equal((await assess(assessFields(0, '80'), advisor, { Origin: 'https://untrusted.example' })).status, 403)
    assert.equal((await assess(assessFields(0, '80'), advisor, { 'X-CSRF-Token': '' })).status, 403)
    for (const bad of ['100.01', '-1', '80.001', '8e1', '']) {
      await plan14Code(await assess(assessFields(0, bad)), 400, 'INVALID_CONTINUATION_ASSESSMENT')
    }
    await plan14Code(await assess(assessFields(0, '80', [true, true, 'yes'])), 400, 'INVALID_CONTINUATION_ASSESSMENT')
    const { chapter3Complete, ...missingChapter } = assessFields(0, '80')
    assert.equal(chapter3Complete, 'true')
    await plan14Code(await assess(missingChapter), 400, 'INVALID_CONTINUATION_ASSESSMENT')
    const { pdf: evidence, ...noEvidence } = assessFields(0, '80')
    assert.ok(evidence)
    await plan14Code(await assess(noEvidence), 400, 'INVALID_CONTINUATION_ASSESSMENT')
    await plan14Code(await assess(assessFields(0, '80', undefined, { pdf: Buffer.from('not a pdf') })), 400, 'INVALID_CONTINUATION_ASSESSMENT')
    assert.equal((await assess(assessFields(0, '80', undefined, { pdf: Buffer.concat([pdf, Buffer.alloc(5 * 1024 * 1024)]) }))).status, 413)
    assert.deepEqual((await advisorItem()).assessments, [])
  })

  await context.test('shows the normal criteria from 80 percent with all three chapters (AC-06-01)', async () => {
    const cases = [['79', [true, true, true], false], ['79.99', [true, true, true], false], ['80', [true, true, false], false],
      ['100', [false, true, true], false], ['80', [true, true, true], true], ['80.01', [true, true, true], true]]
    for (const [index, [percent, chapters]] of cases.entries()) {
      assert.equal((await assess(assessFields(index, percent, chapters))).status, 204, percent)
    }
    const item = await advisorItem()
    assert.deepEqual(item.assessments.map((entry) => [entry.sequence, entry.progressPercent, entry.meetsNormalCriteria]),
      cases.map(([percent, , meets], index) => [index + 1, Number(percent), meets]).reverse())
    assert.equal(item.status, 'submitted', 'meeting the criteria never approves the request')
    assert.equal(item.assessments[0].criteriaRevision, 'p32-continuation-80-ch1-3')
    assert.ok(item.assessments[0].assessedByName)
    assert.ok(Number.isFinite(Date.parse(item.assessments[0].assessedAt)))
  })

  await context.test('stores a separate exception only for the latest assessment that misses a normal condition (AC-06-02)', async () => {
    await plan14Code(await except(6), 409, 'CONTINUATION_EXCEPTION_NOT_APPLICABLE')
    await plan14Code(await except(1), 409, 'CONTINUATION_CHANGED')
    assert.equal((await assess(assessFields(6, '79'))).status, 204)
    await plan14Code(await except(7, { reason: '' }), 400, 'INVALID_CONTINUATION_ASSESSMENT')
    await plan14Code(await except(7, { outcome: 'approved' }), 400, 'INVALID_CONTINUATION_ASSESSMENT')
    await plan14Code(await except(7, { pdf: Buffer.from('not a pdf') }), 400, 'INVALID_CONTINUATION_ASSESSMENT')
    assert.equal((await except(7, {}, manager)).status, 403)
    assert.equal((await except(7, {}, examStudent)).status, 403)
    assert.equal((await except(7, {}, otherAdvisor)).status, 404)
    assert.equal((await except(7, {}, advisor, { 'X-CSRF-Token': '' })).status, 403)
    const twice = await Promise.all([except(7), except(7)])
    assert.deepEqual(twice.map(({ status }) => status).sort(), [204, 409])
    const item = await advisorItem()
    const [latest] = item.assessments
    assert.deepEqual([latest.progressPercent, latest.meetsNormalCriteria, latest.exception.outcome, latest.exception.reason],
      [79, false, 'granted', 'งานใกล้เสร็จตามดุลยพินิจ'])
    assert.ok(latest.exception.decidedByName)
    assert.equal(item.status, 'submitted', 'an exception neither approves nor withdraws')
    assert.equal(item.assessments.at(-1).exception, null)
    const same = await Promise.all([assess(assessFields(7, '50', [false, false, false])), assess(assessFields(7, '50', [false, false, false]))])
    assert.deepEqual(same.map(({ status }) => status).sort(), [204, 409])
    // ผลประเมินใหม่ไม่ยกข้อยกเว้นเดิมมาใช้ และเก็บข้อยกเว้นเดิมไว้กับผลเดิม
    const after = (await advisorItem()).assessments
    assert.deepEqual([after[0].sequence, after[0].exception, after[1].exception.outcome], [8, null, 'granted'])
    assert.equal((await except(8, { outcome: 'declined', reason: 'ยังขาดมาก' })).status, 204)
  })

  await context.test('opens assessment files to the advisor and course manager only', async () => {
    const url = (area, kind, sequence = 7) => `/api/v1/${area}/continuation/${requestId}/assessments/${sequence}/${kind}`
    for (const [area, actor] of [['advisor', advisor], ['course-manager', manager]]) {
      const evidence = await examCall(url(area, 'assessment'), actor)
      assert.equal(evidence.headers.get('content-disposition'), `attachment; filename=continuation-${project}-v1-assessment-7.pdf`)
      assert.deepEqual(await readCheckedPrivateFile(evidence), planFile('assessment 6'))
      assert.deepEqual(await readCheckedPrivateFile(await examCall(url(area, 'exception'), actor)), planFile('exception 7'))
    }
    assert.equal((await examCall(url('advisor', 'assessment'), otherAdvisor)).status, 404)
    assert.equal((await examCall(url('course-manager', 'assessment'), otherManager)).status, 404)
    assert.equal((await examCall(url('student', 'assessment'), examStudent)).status, 404)
    assert.equal((await examCall(url('course-manager', 'assessment'), examStudent)).status, 403)
    assert.equal((await examCall(url('advisor', 'assessment'), '')).status, 401)
    assert.equal((await examCall(url('advisor', 'exception', 1), advisor)).status, 404)
    assert.equal((await examCall(url('advisor', 'assessment', 99), advisor)).status, 404)
    assert.equal((await examCall(url('advisor', 'other'), advisor)).status, 400)

    const managed = await plan14Find(managerRoot, manager, requestId)
    assert.deepEqual(managed.assessments, (await advisorItem()).assessments)
    const own = JSON.stringify((await plan14Json(studentPath, examStudent)).requests)
    assert.equal(own.includes('assessment'), false)
    assert.equal(own.includes('progressPercent'), false)
  })

  await context.test('follows the current assignment, closes with the decision and starts empty on the next version', async () => {
    await asDatabaseOwner(() => database.query(
      "DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2 AND relationship = 'advisor'", [project, advisor]))
    assert.equal(await advisorItem(), null)
    assert.equal((await assess(assessFields(8, '90'))).status, 404)
    assert.equal((await examCall(`${advisorRoot}/${requestId}/form`, advisor)).status, 404)
    assert.equal((await examCall(`${advisorRoot}/${requestId}/assessments/7/assessment`, advisor)).status, 404)
    await asDatabaseOwner(() => database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'advisor')", [project, advisor]))
    await asDatabaseOwner(() => database.query('UPDATE p32.users SET is_active = FALSE WHERE user_id = $1', [advisor]))
    const disabled = (await assess(assessFields(8, '90'))).status
    await asDatabaseOwner(() => database.query('UPDATE p32.users SET is_active = TRUE WHERE user_id = $1', [advisor]))
    assert.ok([401, 403].includes(disabled), String(disabled))

    // ผลของผู้ดูแลไม่ขึ้นกับผลประเมินหรือข้อยกเว้น
    assert.equal((await examCall(`${managerRoot}/${requestId}/decision`, manager, {
      fields: { outcome: 'changes_requested', note: 'ส่งกลับตามผู้มีอำนาจ', pdf: planFile('decision') },
    })).status, 204)
    await plan14Code(await assess(assessFields(8, '90')), 409, 'CONTINUATION_CHANGED')
    await plan14Code(await except(8), 409, 'CONTINUATION_CHANGED')
    const next = await submit(project, requestId)
    assert.deepEqual((await advisorItem(next)).assessments, [])
    const old = await advisorItem()
    assert.deepEqual([old.isLatest, old.assessments.length], [false, 8])
    await plan14Code(await assess(assessFields(8, '90')), 409, 'CONTINUATION_CHANGED')
    assert.equal((await assess(assessFields(0, '90'), advisor, undefined, next)).status, 204)
  })

  await context.test('offers the advisor menu and keeps the new records away from direct table access', async () => {
    assert.ok((await plan14Json('/api/v1/report-menu', advisor)).items.includes('advisor-continuation'))
    assert.ok(!(await plan14Json('/api/v1/report-menu', examStudent)).items.includes('advisor-continuation'))
    for (const table of ['continuation_assessments', 'continuation_exceptions']) {
      await assert.rejects(database.query('SELECT * FROM p32.' + table), { code: '42501' })
    }
  })
})

test('PLAN-14 FR-12.02/03 shows the checklist revision before saving and never carries an endorsement to a new thesis version', async () => {
  const project = id(1721)
  const requestId = await createPassedWithRevisions(project, 'P14-THESIS')
  await asDatabaseOwner(() => database.query("UPDATE p32.exam_results SET outcome = 'passed' WHERE request_id = $1", [requestId]))
  const base = (area) => `/api/v1/${area}/theses/${requestId}`
  const send = (previous) => examCall(base('student') + '/versions', otherStudent, {
    fields: { previous: String(previous), pdf: planFile('thesis ' + previous) },
  })
  const review = (version, json, actor = advisor) => examCall(`${base('advisor')}/versions/${version}/review`, actor, { json })
  assert.equal((await send(0)).status, 201)
  const shown = await plan14Json(base('advisor'), advisor)
  assert.equal(shown.checklistRevision, 'p32-dev-v1')
  assert.deepEqual(shown.checklist.map((item) => item.label),
    ['ส่วนนำและสารบัญ', 'เนื้อหาบทที่ 1–5', 'การอ้างอิงและบรรณานุกรม', 'ภาคผนวกและประวัติผู้เขียน', 'รูปแบบและการจัดหน้า'])
  const items = (changes = {}) => shown.checklist.map(({ itemNumber }) => ({ itemNumber, outcome: 'passed', ...changes[itemNumber] }))
  const current = (list) => ({ items: list, checklistRevision: 'p32-dev-v1' })

  await plan14Code(await review(1, { items: items(), checklistRevision: 'p32-dev-v0' }), 409, 'THESIS_CHECKLIST_CHANGED')
  assert.equal((await review(1, { items: items(), checklistRevision: 7 })).status, 400)
  assert.equal((await review(1, current(items()), otherAdvisor)).status, 404)
  assert.equal((await review(1, current(items().slice(1)))).status, 400)
  const allSkipped = items(Object.fromEntries([1, 2, 3, 4, 5].map((n) => [n, { outcome: 'not_applicable', note: 'ไม่เกี่ยวข้อง' }])))
  assert.equal((await review(1, current(allSkipped))).status, 400)
  assert.equal((await review(1, current(items({ 4: { outcome: 'not_applicable' } })))).status, 400)
  // AC-12-01: มีข้อต้องแก้หนึ่งข้อ รุ่นนั้นไม่ได้รับรองและผู้ดูแลอนุมัติไม่ได้
  assert.equal((await review(1, current(items({ 3: { outcome: 'changes_required', note: 'แก้การอ้างอิง' } })))).status, 204)
  const returned = (await plan14Json(base('student'), otherStudent)).versions[0]
  assert.deepEqual([returned.status, returned.checklistRevision, returned.checks[2].outcome], ['changes_required', 'p32-dev-v1', 'changes_required'])
  const approve = (version) => examCall(`${base('course-manager')}/versions/${version}/binding-decision`, manager, { json: { outcome: 'approved' } })
  assert.ok([404, 409].includes((await approve(1)).status))
  assert.equal((await send(1)).status, 201)
  assert.equal((await approve(2)).status, 409)
  // ผู้เรียกเดิมที่ไม่ส่งรุ่นเช็กลิสต์ยังใช้ได้
  assert.equal((await review(2, { items: items() })).status, 204)
  assert.equal((await approve(1)).status, 409)
  assert.equal((await approve(2)).status, 204)
})

test('PLAN-14 counts the normal 14-day correction window only from the recorded result announcement date', async () => {
  const project = id(1731)
  const requestId = await createPassedWithRevisions(project, 'P14-WINDOW')
  const url = (area) => `/api/v1/${area}/exam-corrections/${requestId}`
  const read = async (area = 'student', actor = otherStudent) => (await plan14Json(url(area), actor)).window
  const announce = (fields, actor = manager, headers) => examCall(url('course-manager') + '/announcements', actor, {
    fields: { previous: '0', announcedOn: bangkokDay(-15), note: 'ประกาศผลสมมติ', pdf: planFile('announcement'), ...fields }, headers,
  })

  // วันสอบและวันที่บันทึกผลมีอยู่แล้ว แต่ไม่ใช้แทนวันประกาศผล
  assert.deepEqual(await read(), { daysAllowed: 14, status: 'missing_reference', announcement: null, dueOn: null, completedOn: null })
  assert.equal((await announce({}, otherStudent)).status, 403)
  assert.equal((await announce({}, advisor)).status, 403)
  assert.equal((await announce({}, otherManager)).status, 404)
  assert.equal((await announce({}, manager, { 'X-CSRF-Token': '' })).status, 403)
  assert.equal((await announce({}, manager, { Origin: 'https://untrusted.example' })).status, 403)
  for (const announcedOn of ['', '2026-02-30', '2569-11-01', '20/11/2026']) {
    await plan14Code(await announce({ announcedOn }), 400, 'INVALID_EXAM_ANNOUNCEMENT')
  }
  await plan14Code(await announce({ announcedOn: bangkokDay(1) }), 400, 'EXAM_ANNOUNCEMENT_IN_FUTURE')
  await plan14Code(await announce({ note: '' }), 400, 'INVALID_EXAM_ANNOUNCEMENT')
  await plan14Code(await announce({ pdf: Buffer.from('not a pdf') }), 400, 'INVALID_EXAM_ANNOUNCEMENT')
  assert.equal((await read()).status, 'missing_reference')

  const first = await Promise.all([announce({}), announce({})])
  assert.deepEqual(first.map(({ status }) => status).sort(), [204, 409])
  const late = await read()
  assert.deepEqual([late.status, late.announcement.announcedOn, late.dueOn], ['overdue', bangkokDay(-15), bangkokDay(-1)])
  assert.equal((await announce({ previous: '1', announcedOn: bangkokDay(-14), note: 'แก้วันตามประกาศ' })).status, 204)
  const onDue = await read()
  assert.deepEqual([onDue.status, onDue.dueOn], ['open', bangkokDay(0)])
  assert.equal((await announce({ previous: '2', announcedOn: bangkokDay(-13), note: 'แก้วันตามประกาศอีกครั้ง' })).status, 204)
  const beforeDue = await read()
  assert.deepEqual([beforeDue.status, beforeDue.dueOn], ['open', bangkokDay(1)])
  await plan14Code(await announce({ previous: '1' }), 409, 'EXAM_CORRECTION_CONFLICT')

  const studentView = await read()
  assert.deepEqual(Object.keys(studentView.announcement).sort(), ['announcedOn', 'recordedAt', 'recordedByName', 'sequence'])
  assert.equal(Object.hasOwn(studentView, 'history'), false)
  assert.deepEqual(await read('advisor', advisor), studentView)
  const managed = await read('course-manager', manager)
  assert.deepEqual(managed.history.map((entry) => [entry.sequence, entry.announcedOn]),
    [[3, bangkokDay(-13)], [2, bangkokDay(-14)], [1, bangkokDay(-15)]])
  assert.ok(managed.history[0].note && managed.history[0].recordedByName)
  const file = (sequence, actor = manager, area = 'course-manager') => examCall(`${url(area)}/announcements/${sequence}/pdf`, actor)
  assert.deepEqual(await readCheckedPrivateFile(await file(1)), planFile('announcement'))
  assert.equal((await file(1, otherManager)).status, 404)
  assert.equal((await file(1, otherStudent, 'student')).status, 404)
  assert.equal((await file(1, advisor, 'advisor')).status, 404)
  assert.equal((await file(9)).status, 404)

  // เสร็จเมื่อที่ปรึกษาตรวจรับฉบับแก้ เทียบกับวันครบกำหนดของวันประกาศล่าสุด
  assert.equal((await examCall(url('course-manager') + '/items', manager, { json: { items: ['แก้บทที่ 3'] } })).status, 204)
  assert.equal((await examCall(url('student') + '/versions', otherStudent, { fields: { previous: '0', note: 'แก้แล้ว', pdf: planFile('correction') } })).status, 201)
  assert.equal((await examCall(url('advisor') + '/versions/1/review', advisor, { json: { items: [{ itemNumber: 1, outcome: 'accepted' }] } })).status, 204)
  const done = await read()
  assert.deepEqual([done.status, done.completedOn], ['completed_on_time', bangkokDay(0)])
  assert.equal((await announce({ previous: '3', announcedOn: bangkokDay(-20), note: 'แก้ตามประกาศจริง' })).status, 204)
  assert.equal((await read()).status, 'completed_late')
  await assert.rejects(database.query('SELECT * FROM p32.exam_result_announcements'), { code: '42501' })

  await asDatabaseOwner(() => database.query("UPDATE p32.exam_results SET outcome = 'passed' WHERE request_id = $1", [requestId]))
  assert.equal((await announce({ previous: '4' })).status, 404)
})

test('PLAN-14 FR-14.03/04 stores the I start and due dates only from the approval document', async () => {
  const { projects: [project] } = await addPlanCourse(1741, 1)
  const base = '/api/v1/special-cases'
  const create = async (suffix, kind) => {
    const caseId = id(174100 + suffix)
    assert.equal((await examCall(`${base}/projects/${project}`, manager, {
      fields: { caseId, kind, reason: 'คำร้องสมมติ', pdf: planFile('case ' + suffix) },
    })).status, 201)
    return caseId
  }
  const approval = { outcome: 'approved', authority: 'ผู้มีอำนาจสมมติ', note: 'ตามเอกสารอนุมัติ', pdf: planFile('approval') }
  const decide = (caseId, fields, actor = manager) => examCall(`${base}/${caseId}/decision`, actor, { fields: { ...approval, ...fields } })
  const found = async (caseId) => (await plan14Json(`${base}/projects/${project}`, manager)).cases.find((item) => item.caseId === caseId)
  const first = await create(1, 'incomplete')
  const period = { startDate: '2027-03-15', dueDate: '2027-05-14' }
  // AC-14-02: ปฏิเสธและบอกข้อมูลที่ขาด ไม่กำหนดวันให้เอง
  assert.match(await plan14Code(await decide(first, {}), 400, 'SPECIAL_CASE_PERIOD_INVALID'), /วันเริ่ม.*วันครบกำหนด/)
  assert.match(await plan14Code(await decide(first, { startDate: period.startDate }), 400, 'SPECIAL_CASE_PERIOD_INVALID'), /วันครบกำหนด/)
  assert.match(await plan14Code(await decide(first, { dueDate: period.dueDate }), 400, 'SPECIAL_CASE_PERIOD_INVALID'), /วันเริ่ม/)
  assert.match(await plan14Code(await decide(first, { startDate: period.dueDate, dueDate: period.startDate }), 400, 'SPECIAL_CASE_PERIOD_INVALID'), /ก่อนวันเริ่ม/)
  for (const bad of ['2570-03-15', '2027-02-30', '15/03/2027']) {
    await plan14Code(await decide(first, { ...period, startDate: bad }), 400, 'SPECIAL_CASE_PERIOD_INVALID')
  }
  const { pdf: removed, ...noEvidence } = { ...approval, ...period }
  assert.ok(removed)
  assert.match(await plan14Code(await examCall(`${base}/${first}/decision`, manager, { fields: noEvidence }), 400, 'INVALID_SPECIAL_CASE'), /หลักฐาน/)
  assert.equal((await decide(first, period, otherManager)).status, 404)
  assert.equal((await decide(first, period, examStudent)).status, 403)
  assert.equal((await found(first)).decision, null)
  const direct = await database.query("SELECT p32.record_special_case_decision($1, $2, 'approved', 'ผู้มีอำนาจ', 'ผล', $3) AS value",
    [manager, first, planFile('direct')])
  assert.equal(direct.rows[0].value, 'missing_period')

  // AC-14-01: เก็บสองวันตามเอกสาร
  assert.equal((await decide(first, period)).status, 204)
  assert.deepEqual((await found(first)).decision.incompletePeriod, period)
  assert.equal((await decide(first, period)).status, 409)
  const sameDay = await create(2, 'incomplete')
  assert.equal((await decide(sameDay, { startDate: '2027-03-15', dueDate: '2027-03-15' })).status, 204)
  const declined = await create(3, 'incomplete')
  await plan14Code(await decide(declined, { outcome: 'declined', ...period }), 400, 'SPECIAL_CASE_PERIOD_INVALID')
  assert.equal((await decide(declined, { outcome: 'declined' })).status, 204)
  assert.equal((await found(declined)).decision.incompletePeriod, null)
  const topic = await create(4, 'topic_change')
  await plan14Code(await decide(topic, period), 400, 'SPECIAL_CASE_PERIOD_INVALID')
  assert.equal((await decide(topic, {})).status, 204)
  // ผลอนุมัติเดิมก่อนมีช่องวันไม่ถูกเติมวันย้อนหลัง
  const old = await create(5, 'incomplete')
  await asDatabaseOwner(() => database.query(`INSERT INTO p32.special_case_decisions (case_id, outcome, authority, note, recorded_by, evidence)
    VALUES ($1, 'approved', 'ผู้มีอำนาจเดิม', 'ผลเดิม', $2, $3)`, [old, manager, planFile('legacy')]))
  assert.equal((await found(old)).decision.incompletePeriod, null)
  await assert.rejects(database.query('SELECT * FROM p32.special_case_incomplete_periods'), { code: '42501' })
})

test('PLAN-14 lists the new evidence in the document hub only for the roles that can open it', async () => {
  const { projects: [project] } = await addPlanCourse(1751, 1)
  const submitted = await examCall(`/api/v1/student/continuation/projects/${project}`, examStudent,
    { fields: { title: 'ทำต่อ hub', pdf: planFile('hub form') } })
  assert.equal(submitted.status, 201)
  const { requestId } = await submitted.json()
  assert.equal((await examCall(`/api/v1/advisor/continuation/${requestId}/assessments`, advisor, {
    fields: assessFields(0, '70', [true, true, false], { pdf: planFile('hub assessment') }),
  })).status, 204)
  assert.equal((await examCall(`/api/v1/advisor/continuation/${requestId}/assessments/1/exception`, advisor, {
    fields: { outcome: 'granted', reason: 'ใกล้เสร็จ', pdf: planFile('hub exception') },
  })).status, 204)
  const examProject = id(1759)
  const examId = await createPassedWithRevisions(examProject, 'P14-HUB')
  assert.equal((await examCall(`/api/v1/course-manager/exam-corrections/${examId}/announcements`, manager, {
    fields: { previous: '0', announcedOn: bangkokDay(-1), note: 'ประกาศ', pdf: planFile('hub announcement') },
  })).status, 204)
  const documents = async (area, actor, target, query = '') => (await plan14Json(`/api/v1/${area}/documents/projects/${target}${query}`, actor)).documents

  for (const [area, actor] of [['advisor', advisor], ['course-manager', manager]]) {
    const [row] = await documents(area, actor, project, '?type=assessment')
    assert.deepEqual([row.type, row.version, row.sequence, row.status, row.exception.outcome],
      ['assessment', 1, 1, 'below_normal', 'granted'])
    assert.deepEqual(row.files.map((file) => file.kind), ['assessment', 'exception'])
    for (const file of row.files) {
      const bytes = await readCheckedPrivateFile(await examCall(`/api/v1/${area}/continuation/${requestId}/assessments/1/${file.kind}`, actor))
      assert.equal(bytes.length, file.bytes)
    }
  }
  const advisorRows = await documents('advisor', advisor, project, '?type=continuation')
  assert.deepEqual(advisorRows.map((row) => row.files.map((file) => file.kind)), [['form']])
  assert.deepEqual((await documents('student', examStudent, project)).map((row) => row.type), ['continuation'])
  assert.equal((await examCall(`/api/v1/advisor/documents/projects/${project}`, otherAdvisor)).status, 404)
  const announcements = await documents('course-manager', manager, examProject, '?type=announcement')
  assert.deepEqual(announcements.map((row) => [row.type, row.version, row.status]), [['announcement', 1, 'current']])
  assert.deepEqual(await documents('student', otherStudent, examProject, '?type=announcement'), [])
  assert.deepEqual(await documents('advisor', advisor, examProject, '?type=announcement'), [])
})

test('PLAN-14 native orders assessments, decisions, announcements and I approvals across connections', { skip: needsNativePostgres }, async () => {
  const { projects: [first, second, third] } = await addPlanCourse(1761, 3)
  const requests = {}
  await asDatabaseOwner(async () => {
    for (const project of [first, second, third]) {
      requests[project] = (await database.query(`INSERT INTO p32.continuation_requests (project_id, version_number, title, submitted_by, form_pdf)
        VALUES ($1, 1, 'พร้อมกัน', $2, $3) RETURNING request_id`, [project, examStudent, pdf])).rows[0].request_id
    }
  })
  const exam = await createPassedWithRevisions(id(1769), 'P14-NATIVE')
  const caseId = id(176900)
  await outcomeOf(database, "SELECT p32.create_special_case($1, $2, $3, 'incomplete', 'พร้อมกัน', $4) AS outcome", [manager, first, caseId, pdf])
  const assess = (client, project, previous) => outcomeOf(client,
    'SELECT p32.record_continuation_assessment($1, $2, $3, 70, TRUE, TRUE, TRUE, $4) AS outcome', [advisor, requests[project], previous, pdf])
  const decide = (client, project) => outcomeOf(client,
    "SELECT p32.record_continuation_decision($1, $2, 'changes_requested', 'แก้', $3) AS outcome", [manager, requests[project], pdf])
  const announce = (client) => outcomeOf(client,
    "SELECT p32.record_exam_result_announcement($1, $2, 0, DATE '2026-11-25', 'ประกาศ', $3) AS outcome", [manager, exam, pdf])
  const approve = (client) => outcomeOf(client,
    "SELECT p32.record_special_case_decision($1, $2, 'approved', 'ผู้มีอำนาจ', 'ผล', $3, DATE '2027-03-15', DATE '2027-05-14') AS outcome", [manager, caseId, pdf])

  await withAppConnections(3, async (one, two, owner) => {
    await owner.query('RESET ROLE')
    const ordered = async (firstClient, firstOperation, secondClient, secondOperation) => {
      await firstClient.query('BEGIN')
      const firstResult = await firstOperation(firstClient)
      const waiting = secondOperation(secondClient)
      await assertBlocked(secondClient, waiting)
      await firstClient.query('COMMIT')
      return [firstResult, await waiting]
    }
    assert.deepEqual(await ordered(one, (c) => assess(c, first, 0), two, (c) => assess(c, first, 0)), ['saved', 'conflict'])
    assert.deepEqual(await ordered(one, (c) => decide(c, first), two, (c) => assess(c, first, 1)), ['saved', 'conflict'])
    assert.deepEqual(await ordered(one, (c) => assess(c, second, 0), two, (c) => decide(c, second)), ['saved', 'saved'])
    const remove = async (client) => {
      await client.query('SELECT 1 FROM p32.projects WHERE project_id = $1 FOR UPDATE', [third])
      await client.query("DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2 AND relationship = 'advisor'", [third, advisor])
    }
    const [, afterRemoval] = await ordered(owner, remove, one, (c) => assess(c, third, 0))
    assert.equal(afterRemoval, 'not_found')
    assert.deepEqual(await ordered(one, announce, two, announce), ['saved', 'conflict'])
    assert.deepEqual(await ordered(one, approve, two, approve), ['saved', 'conflict'])
  })
})

// ---------------------------------------------------------------------------
// PLAN-10 / FR-13.02–13.04: หลักฐานเข้าเล่มและส่งให้อาจารย์ อ้างเล่มรุ่นที่อนุมัติ
// ---------------------------------------------------------------------------
const receiptFile = (label) => Buffer.from('%PDF-1.7\nplan10 ' + label + '\n%%EOF\n')
const receiptPath = (area, requestId, suffix = '') => `/api/v1/${area}/theses/${requestId}/receipts${suffix}`
const sendReceipt = (requestId, thesisVersion, previous, label, actor = otherStudent, options = {}) =>
  examCall(receiptPath('student', requestId), actor, {
    fields: { thesisVersion: String(thesisVersion), previous: String(previous), pdf: receiptFile(label) }, ...options,
  })
const reviewReceipt = (requestId, sequence, json, actor = manager, options = {}) =>
  examCall(receiptPath('course-manager', requestId, `/${sequence}/review`), actor, { json, ...options })
const readReceipts = async (area, requestId, actor, query = '') => {
  const response = await examCall(receiptPath(area, requestId, query), actor)
  assert.equal(response.status, 200, `${area} ${query}`)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  return response.json()
}
const queueStatus = async (requestId) => {
  let after = null
  do {
    const page = await (await examCall('/api/v1/course-manager/theses' + (after ? '?after=' + after : ''), manager)).json()
    const found = page.requests.find((item) => item.requestId === requestId)
    if (found) return found.receiptStatus
    after = page.nextCursor
  } while (after !== null)
  assert.fail('Request not in the course manager queue')
}

// เล่มฉบับ 1 ผู้ดูแลส่งกลับ ฉบับ 2 ที่ปรึกษารับรองแล้ว ผู้เรียกเลือกว่าจะอนุมัติเข้าเล่มหรือยัง
async function preparePlan10Thesis(project, label, { approve = true } = {}) {
  const requestId = await createPassedWithRevisions(project, label)
  await asDatabaseOwner(() => database.query("UPDATE p32.exam_results SET outcome = 'passed' WHERE request_id = $1", [requestId]))
  const base = (area) => `/api/v1/${area}/theses/${requestId}`
  for (const version of [1, 2]) {
    assert.equal((await examCall(base('student') + '/versions', otherStudent, {
      fields: { previous: String(version - 1), pdf: receiptFile(`${label} thesis ${version}`) },
    })).status, 201)
    assert.equal((await examCall(`${base('advisor')}/versions/${version}/review`, advisor, {
      json: { items: [1, 2, 3, 4, 5].map((itemNumber) => ({ itemNumber, outcome: 'passed' })) },
    })).status, 204)
    if (version === 1 || approve) {
      assert.equal((await examCall(`${base('course-manager')}/versions/${version}/binding-decision`, manager, {
        json: version === 1 ? { outcome: 'changes_required', note: 'ส่งกลับฉบับ 1' } : { outcome: 'approved' },
      })).status, 204)
    }
  }
  return requestId
}

const thesisSnapshot = (requestId) => asDatabaseOwner(async () => (await database.query(`
  SELECT (SELECT jsonb_agg(jsonb_build_array(version, submitted_at, md5(pdf)) ORDER BY version) FROM p32.thesis_versions WHERE request_id = $1) AS versions,
    (SELECT jsonb_agg(to_jsonb(r) ORDER BY version) FROM p32.thesis_reviews AS r WHERE request_id = $1) AS reviews,
    (SELECT jsonb_agg(to_jsonb(d) ORDER BY version) FROM p32.thesis_binding_decisions AS d WHERE request_id = $1) AS decisions`, [requestId])).rows[0])

test('PLAN-10 AC-13-01 returns and accepts delivery evidence against the approved thesis version without touching it', async () => {
  const requestId = await preparePlan10Thesis(id(1801), 'P10-FLOW', { approve: false })
  // ก่อนอนุมัติเข้าเล่ม ยังไม่มีรุ่นให้อ้างและส่งหลักฐานไม่ได้ (FR-13.04)
  assert.deepEqual(await readReceipts('student', requestId, otherStudent), { approved: [], submissions: [], nextBefore: null })
  assert.equal(await queueStatus(requestId), null)
  await expectCode(await sendReceipt(requestId, 2, 0, 'before approval'), 409, 'THESIS_RECEIPT_VERSION_NOT_APPROVED')
  assert.equal((await examCall(`/api/v1/course-manager/theses/${requestId}/versions/2/binding-decision`, manager, { json: { outcome: 'approved' } })).status, 204)
  const approvedThesis = await thesisSnapshot(requestId)

  const waiting = await readReceipts('student', requestId, otherStudent)
  assert.deepEqual(waiting.approved.map((item) => [item.version, item.pdfBytes]), [[2, receiptFile('P10-FLOW thesis 2').length]])
  assert.ok(Number.isFinite(Date.parse(waiting.approved[0].decidedAt)))
  assert.equal(await queueStatus(requestId), 'waiting')

  for (const version of [1, 3, 99]) {
    await expectCode(await sendReceipt(requestId, version, 0, 'wrong version'), 409, 'THESIS_RECEIPT_VERSION_NOT_APPROVED')
  }
  await expectCode(await reviewReceipt(requestId, 1, { outcome: 'accepted' }), 409, 'THESIS_RECEIPT_CONFLICT')
  const first = await sendReceipt(requestId, 2, 0, 'first')
  assert.equal(first.status, 201)
  assert.deepEqual(await first.json(), { sequence: 1 })
  assert.equal(await queueStatus(requestId), 'pending')
  // แนบหลักฐานอย่างเดียวไม่ถือว่าตรวจรับแล้ว และส่งซ้ำระหว่างรอตรวจไม่ได้
  const [pending] = (await readReceipts('course-manager', requestId, manager)).submissions
  assert.deepEqual([pending.sequence, pending.thesisVersion, pending.status, pending.review, pending.submittedByName],
    [1, 2, 'pending', null, otherStudent])
  for (const previous of [0, 1]) await expectCode(await sendReceipt(requestId, 2, previous, 'duplicate'), 409, 'THESIS_RECEIPT_CONFLICT')

  for (const json of [{ outcome: 'returned' }, { outcome: 'returned', reason: '   ' }, { outcome: 'returned', reason: 'ก'.repeat(2001) },
    { outcome: 'approved' }, { outcome: 'accepted', extra: true }, {}]) {
    await expectCode(await reviewReceipt(requestId, 1, json), 400, 'INVALID_THESIS_RECEIPT')
  }
  assert.equal((await reviewReceipt(requestId, 1, { outcome: 'returned', reason: 'หลักฐานไม่มีลายมือผู้รับ' })).status, 204)
  await expectCode(await reviewReceipt(requestId, 1, { outcome: 'accepted' }), 409, 'THESIS_RECEIPT_CONFLICT')
  assert.equal(await queueStatus(requestId), 'returned')

  await expectCode(await sendReceipt(requestId, 2, 0, 'stale page'), 409, 'THESIS_RECEIPT_CONFLICT')
  await expectCode(await sendReceipt(requestId, 1, 1, 'returned thesis'), 409, 'THESIS_RECEIPT_VERSION_NOT_APPROVED')
  assert.deepEqual(await (await sendReceipt(requestId, 2, 1, 'second')).json(), { sequence: 2 })
  await expectCode(await reviewReceipt(requestId, 1, { outcome: 'accepted' }), 409, 'THESIS_RECEIPT_CONFLICT')
  assert.equal((await reviewReceipt(requestId, 2, { outcome: 'accepted' })).status, 204)
  assert.equal(await queueStatus(requestId), 'accepted')
  await expectCode(await sendReceipt(requestId, 2, 2, 'after accepted'), 409, 'THESIS_RECEIPT_CONFLICT')

  for (const [area, actor] of [['student', otherStudent], ['course-manager', manager]]) {
    const history = await readReceipts(area, requestId, actor)
    assert.deepEqual(history.submissions.map((item) => [item.sequence, item.thesisVersion, item.status, item.review.outcome, item.review.reason, item.review.reviewer]),
      [[2, 2, 'accepted', 'accepted', null, manager], [1, 2, 'returned', 'returned', 'หลักฐานไม่มีลายมือผู้รับ', manager]])
    for (const item of history.submissions) {
      assert.ok(Number.isFinite(Date.parse(item.submittedAt)))
      assert.ok(Date.parse(item.review.reviewedAt) >= Date.parse(item.submittedAt))
      const bytes = receiptFile(item.sequence === 1 ? 'first' : 'second')
      assert.equal(item.pdfBytes, bytes.length)
      const file = await examCall(receiptPath(area, requestId.toUpperCase(), `/${item.sequence}/pdf`), actor)
      assert.equal(file.headers.get('content-disposition'), `attachment; filename=thesis-receipt-${requestId}-v${item.sequence}.pdf`)
      assert.deepEqual(await readCheckedPrivateFile(file), bytes)
    }
  }
  // ไฟล์เล่มที่อนุมัติ ผลรับรอง และผลอนุมัติเข้าเล่มคงเดิมทุกแถว
  assert.deepEqual(await thesisSnapshot(requestId), approvedThesis)

  // AC-13-02: รุ่น 3 ที่ยังไม่อนุมัติ (ใส่ตรงในฐานเพื่อจำลองข้อมูลที่ flow ปกติไม่สร้าง) ถูกปฏิเสธและไม่เปลี่ยนผลรับของรุ่น 2
  const second = await preparePlan10Thesis(id(1802), 'P10-AC02')
  assert.equal((await sendReceipt(second, 2, 0, 'ac02')).status, 201)
  assert.equal((await reviewReceipt(second, 1, { outcome: 'accepted', reason: 'ตรงกับฉบับ 2' })).status, 204)
  await asDatabaseOwner(() => database.query('INSERT INTO p32.thesis_versions (request_id, version, submitted_by, pdf) VALUES ($1, 3, $2, $3)',
    [second, otherStudent, receiptFile('unapproved 3')]))
  const accepted = await readReceipts('student', second, otherStudent)
  assert.deepEqual(accepted.approved.map((item) => item.version), [2])
  assert.equal(accepted.submissions[0].review.reason, 'ตรงกับฉบับ 2')
  await expectCode(await sendReceipt(second, 3, 1, 'for version 3'), 409, 'THESIS_RECEIPT_VERSION_NOT_APPROVED')
  assert.deepEqual(await readReceipts('student', second, otherStudent), accepted)
  // ผลตรวจรับของฉบับ 2 ไม่เปิดสิทธิ์ส่งหลักฐานของคำขออื่น
  await expectCode(await sendReceipt(second, 2, 1, 'accepted already'), 409, 'THESIS_RECEIPT_CONFLICT')
})

test('PLAN-10 AC-13-02 checks files, scope, roles, revocation and session on every receipt route', async () => {
  const project = id(1811)
  const requestId = await preparePlan10Thesis(project, 'P10-SCOPE')
  const path = receiptPath('student', requestId)
  const fields = (overrides = {}) => ({ thesisVersion: '2', previous: '0', pdf: receiptFile('scope'), ...overrides })
  for (const bad of [fields({ pdf: Buffer.from('not a pdf at all') }), fields({ thesisVersion: '0' }), fields({ thesisVersion: '02' }),
    fields({ previous: '-1' }), fields({ note: 'extra' }), { thesisVersion: '2', previous: '0' }]) {
    await expectCode(await examCall(path, otherStudent, { fields: bad }), 400, 'INVALID_THESIS_RECEIPT')
  }
  const form = new FormData()
  form.append('thesisVersion', '2')
  form.append('previous', '0')
  form.append('pdf', new Blob([receiptFile('png')], { type: 'image/png' }))
  await expectCode(await fetch(baseUrl + path, { method: 'POST', headers: { Origin: webOrigin, ...sessionHeaders(otherStudent) }, body: form }),
    400, 'INVALID_THESIS_RECEIPT')
  const sized = (bytes) => Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(bytes - 9)])
  await expectCode(await examCall(path, otherStudent, { fields: fields({ pdf: sized(5 * 1024 * 1024 + 1) }) }), 413, 'PAYLOAD_TOO_LARGE')
  await expectCode(await examCall(path, otherStudent, { json: { thesisVersion: 2, previous: 0 } }), 415, 'UNSUPPORTED_MEDIA_TYPE')
  for (const headers of [{ 'X-CSRF-Token': 'wrong' }, { Origin: 'http://elsewhere.example' }]) {
    assert.equal((await examCall(path, otherStudent, { fields: fields(), headers })).status, 403)
  }
  const countReceipts = () => asDatabaseOwner(async () => (await database.query(
    'SELECT count(*)::int AS count FROM p32.thesis_receipt_submissions WHERE request_id = $1', [requestId])).rows[0].count)
  // ข้ามกลุ่ม บทบาทอื่น และบทบาทที่ไม่มีเส้นทาง
  await expectCode(await sendReceipt(requestId, 2, 0, 'other group', student), 404, 'THESIS_NOT_AVAILABLE')
  for (const actor of [advisor, manager, examiner]) assert.equal((await sendReceipt(requestId, 2, 0, 'role', actor)).status, 403)
  assert.equal(await countReceipts(), 0)
  assert.equal((await examCall(path, otherStudent, { fields: fields({ pdf: sized(5 * 1024 * 1024) }) })).status, 201)

  const reads = (area) => [receiptPath(area, requestId), receiptPath(area, requestId, '/1/pdf')]
  const denied = async (area, actor, status) => {
    for (const target of reads(area)) {
      const response = await examCall(target, actor)
      assert.equal(response.status, status, target)
      assert.equal(response.headers.get('repr-digest'), null)
      await response.json()
    }
  }
  await denied('student', student, 404)
  await denied('course-manager', otherManager, 404)
  assert.equal((await reviewReceipt(requestId, 1, { outcome: 'accepted' }, otherManager)).status, 404)
  assert.equal((await reviewReceipt(requestId, 1, { outcome: 'accepted' }, otherStudent)).status, 403)
  for (const headers of [{ 'X-CSRF-Token': 'wrong' }, { Origin: 'http://elsewhere.example' }]) {
    assert.equal((await reviewReceipt(requestId, 1, { outcome: 'accepted' }, manager, { headers })).status, 403)
  }
  // SRS ไม่ได้ให้ที่ปรึกษาหรือกรรมการเปิดหลักฐานส่งเล่ม จึงไม่มีเส้นทาง
  for (const [area, actor] of [['advisor', advisor], ['examiner', examiner]]) {
    for (const target of reads(area)) assert.equal((await examCall(target, actor)).status, 404, target)
  }
  for (const target of [receiptPath('student', requestId, '/9/pdf'), receiptPath('student', id(95), '/1/pdf')]) {
    await expectCode(await examCall(target, otherStudent), 404, 'THESIS_NOT_AVAILABLE')
  }
  for (const target of [receiptPath('student', requestId, '/0/pdf'), receiptPath('student', requestId, '?before=0'),
    receiptPath('student', requestId, '?x=1'), receiptPath('student', 'bad', '/1/pdf')]) {
    assert.equal((await examCall(target, otherStudent)).status, 400, target)
  }
  const forged = sessionHeaders(otherStudent).Cookie.replace(/=.*/, '=invalid')
  for (const headers of [{}, { Cookie: forged }]) {
    for (const target of reads('student')) assert.equal((await fetch(baseUrl + target, { headers })).status, 401)
  }

  const revoke = async (change, restore, values, check) => {
    await asDatabaseOwner(() => database.query(change, values))
    try { await check() } finally { await asDatabaseOwner(() => database.query(restore, values)) }
  }
  await revoke("DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2 AND relationship = 'student'",
    "INSERT INTO p32.project_participants VALUES ($1, $2, 'student')", [project, otherStudent], async () => {
      await denied('student', otherStudent, 404)
      await expectCode(await sendReceipt(requestId, 2, 1, 'removed member'), 404, 'THESIS_NOT_AVAILABLE')
    })
  await revoke('DELETE FROM p32.course_manager_assignments WHERE course_offering_id = $1 AND user_id = $2',
    'INSERT INTO p32.course_manager_assignments VALUES ($1, $2)', [id(11), manager], async () => {
      await denied('course-manager', manager, 404)
      await expectCode(await reviewReceipt(requestId, 1, { outcome: 'accepted' }), 404, 'THESIS_NOT_AVAILABLE')
    })
  for (const [role, area, actor] of [['student', 'student', otherStudent], ['course_manager', 'course-manager', manager]]) {
    await revoke(`DELETE FROM p32.user_roles WHERE user_id = $1 AND role_code = '${role}'`,
      `INSERT INTO p32.user_roles (user_id, role_code, assigned_by) VALUES ($1, '${role}', $1)`, [actor], () => denied(area, actor, 403))
  }
  await revoke('UPDATE p32.users SET is_active = FALSE WHERE user_id = $1', 'UPDATE p32.users SET is_active = TRUE WHERE user_id = $1',
    [otherStudent], () => denied('student', otherStudent, 401))
  // รายการยังรอตรวจเหมือนเดิมหลังคำขอที่ถูกปฏิเสธทั้งหมด
  const [item] = (await readReceipts('student', requestId, otherStudent)).submissions
  assert.deepEqual([item.sequence, item.status], [1, 'pending'])
  assert.equal(await countReceipts(), 1)

  for (const table of ['thesis_receipt_submissions', 'thesis_receipt_reviews']) {
    await assert.rejects(database.query(`SELECT * FROM p32.${table}`), { code: '42501' })
  }
  // ฟังก์ชันบันทึกตรวจซ้ำเองใน SQL แม้ข้าม Router
  const direct = async (sql, values) => (await database.query(`SELECT ${sql} AS result`, values)).rows[0].result
  assert.equal(await direct('p32.submit_thesis_receipt($1, $2, 2, 1, $3)', [student, requestId, receiptFile('direct')]), 'not_found')
  assert.equal(await direct("p32.review_thesis_receipt($1, $2, 1, 'accepted', NULL)", [otherManager, requestId]), 'not_found')
  assert.equal(await direct("p32.review_thesis_receipt($1, $2, 1, 'returned', NULL)", [manager, requestId]), 'invalid')
  assert.equal(await direct('p32.get_thesis_receipts($1, \'advisor\', $2, NULL)', [advisor, requestId]), null)
  assert.equal(await direct('p32.get_thesis_receipt_pdf($1, \'advisor\', $2, 1)', [advisor, requestId]), null)
})

test('PLAN-10 pages receipt history newest first without losing older evidence', async () => {
  const requestId = await preparePlan10Thesis(id(1821), 'P10-PAGE')
  for (let sequence = 1; sequence <= 12; sequence += 1) {
    assert.equal((await sendReceipt(requestId, 2, sequence - 1, 'page ' + sequence)).status, 201)
    assert.equal((await reviewReceipt(requestId, sequence, { outcome: 'returned', reason: 'แก้ครั้งที่ ' + sequence })).status, 204)
  }
  const first = await readReceipts('student', requestId, otherStudent)
  assert.deepEqual(first.submissions.map((item) => item.sequence), [12, 11, 10, 9, 8, 7, 6, 5, 4, 3])
  assert.equal(first.nextBefore, 3)
  const second = await readReceipts('student', requestId, otherStudent, '?before=3')
  assert.deepEqual(second.submissions.map((item) => [item.sequence, item.review.reason]), [[2, 'แก้ครั้งที่ 2'], [1, 'แก้ครั้งที่ 1']])
  assert.equal(second.nextBefore, null)
})

test('PLAN-10 FR-18.04 lists delivery evidence in the document hub only for members and the course manager', async () => {
  const project = id(1831)
  const requestId = await preparePlan10Thesis(project, 'P10-HUB')
  const documents = async (area, actor, query = '?type=receipt') =>
    (await plan14Json(`/api/v1/${area}/documents/projects/${project}${query}`, actor)).documents
  assert.deepEqual(await documents('student', otherStudent), [])
  assert.equal((await sendReceipt(requestId, 2, 0, 'hub 1')).status, 201)
  assert.equal((await reviewReceipt(requestId, 1, { outcome: 'returned', reason: 'แก้' })).status, 204)
  assert.equal((await sendReceipt(requestId, 2, 1, 'hub 2')).status, 201)
  for (const [area, actor] of [['student', otherStudent], ['course-manager', manager]]) {
    const rows = await documents(area, actor)
    assert.deepEqual(rows.map((row) => [row.type, row.requestId, row.version, row.thesisVersion, row.status, row.review?.byRole ?? null, row.submittedByName]),
      [['receipt', requestId, 2, 2, 'pending', null, otherStudent], ['receipt', requestId, 1, 2, 'returned', 'course_manager', otherStudent]])
    assert.equal(rows[1].review.byName, manager)
    for (const row of rows) {
      assert.deepEqual(row.files, [{ kind: 'pdf', bytes: receiptFile('hub ' + row.version).length }])
      assert.deepEqual(await readCheckedPrivateFile(await examCall(receiptPath(area, requestId, `/${row.version}/pdf`), actor)),
        receiptFile('hub ' + row.version))
    }
    assert.ok((await documents(area, actor, '')).some((row) => row.type === 'thesis' && row.version === 2))
  }
  assert.deepEqual(await documents('advisor', advisor), [])
  assert.equal((await examCall(`/api/v1/student/documents/projects/${project}`, student)).status, 404)
})

test('PLAN-10 migration adds no records to legacy data, reverts to the previous functions and keeps stored evidence', async () => {
  const functions = () => asDatabaseOwner(async () => (await database.query(`
    SELECT p.oid::regprocedure::TEXT AS name, pg_get_functiondef(p.oid) AS body, has_function_privilege('p32_app', p.oid, 'EXECUTE') AS app
    FROM pg_proc AS p WHERE p.pronamespace = 'p32'::regnamespace ORDER BY 1`)).rows)
  await assert.rejects(asMigrator(() => executeMigration(dropPlan10)), /Preserve them before reverting/)
  // ฐานอีกชุดที่ยังไม่มีหลักฐาน ตรวจ up/down ใน plan10-migration.mjs ที่นี่ยืนยันสิทธิ์ของฟังก์ชันที่ติดตั้งแล้ว
  const installed = (await functions()).filter((row) => /thesis_receipt|before_plan10/.test(row.name))
  assert.deepEqual(installed.filter((row) => row.app).map((row) => row.name.replace(/\(.*/, '')).sort(),
    ['p32.get_thesis_receipt_pdf', 'p32.get_thesis_receipts', 'p32.review_thesis_receipt', 'p32.submit_thesis_receipt'])
  assert.ok(installed.some((row) => row.name.startsWith('p32.list_course_manager_theses_before_plan10') && !row.app))
})

test('PLAN-10 native orders duplicate evidence, duplicate reviews and member removal across connections', { skip: needsNativePostgres }, async () => {
  const [first, second] = [id(1841), id(1842)]
  const requests = { [first]: await preparePlan10Thesis(first, 'P10-NATIVE-1'), [second]: await preparePlan10Thesis(second, 'P10-NATIVE-2') }
  const submit = (client, project, previous) => outcomeOf(client,
    'SELECT p32.submit_thesis_receipt($1, $2, 2, $3, $4) AS outcome', [otherStudent, requests[project], previous, receiptFile('native')])
  const review = (client, project, sequence, outcome) => outcomeOf(client,
    "SELECT p32.review_thesis_receipt($1, $2, $3, $4, 'เหตุผล') AS outcome", [manager, requests[project], sequence, outcome])
  await withAppConnections(3, async (one, two, owner) => {
    await owner.query('RESET ROLE')
    const ordered = async (firstClient, firstOperation, secondClient, secondOperation) => {
      await firstClient.query('BEGIN')
      const firstResult = await firstOperation(firstClient)
      const waiting = secondOperation(secondClient)
      await assertBlocked(secondClient, waiting)
      await firstClient.query('COMMIT')
      return [firstResult, await waiting]
    }
    assert.deepEqual(await ordered(one, (c) => submit(c, first, 0), two, (c) => submit(c, first, 0)), ['saved', 'conflict'])
    assert.deepEqual(await ordered(one, (c) => review(c, first, 1, 'returned'), two, (c) => review(c, first, 1, 'accepted')), ['saved', 'conflict'])
    assert.deepEqual(await ordered(one, (c) => submit(c, first, 1), two, (c) => review(c, first, 1, 'accepted')), ['saved', 'conflict'])
    assert.deepEqual(await ordered(one, (c) => review(c, first, 2, 'accepted'), two, (c) => submit(c, first, 2)), ['saved', 'conflict'])
    // ถอนสมาชิกภายใต้ lock เดียวกันก่อน การส่งที่รออยู่ต้องไม่สำเร็จ
    const remove = async (client) => {
      await client.query('SELECT 1 FROM p32.exam_results WHERE request_id = $1 FOR UPDATE', [requests[second]])
      await client.query("DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2 AND relationship = 'student'", [second, otherStudent])
    }
    const [, afterRemoval] = await ordered(owner, remove, one, (c) => submit(c, second, 0))
    assert.equal(afterRemoval, 'not_found')
  })
  const { rows } = await asDatabaseOwner(() => database.query(
    'SELECT request_id, count(*)::int AS count FROM p32.thesis_receipt_submissions WHERE request_id = ANY($1) GROUP BY request_id', [Object.values(requests)]))
  assert.deepEqual(rows, [{ request_id: requests[first], count: 2 }])
})

// PLAN-15: ลำดับคำสั่งของสายรายงานทั้ง 3 รอบบน PostgreSQL หลาย connection (PGlite ใช้แทนผลนี้ไม่ได้)
test('PLAN-15 native orders advisor decisions, manager review, revisions and revocation across connections in rounds 1–3', { skip: needsNativePostgres }, async () => {
  const { offering, projects } = await addPlanCourse(1531, 15)
  for (const round of [1, 2, 3]) await storeWindow(offering, round, '2027-01-01T00:00:00Z', '2027-12-31T00:00:00Z')
  await setReportClock('2027-06-01T00:00:00Z')
  const signed = (label) => Buffer.from('%PDF-1.7\nplan15 signed ' + label + '\n%%EOF\n')
  const approveDirect = (client, project, round, version, label = 'ok') => outcomeOf(client,
    'SELECT p32.approve_report_with_pdf($1, $2, $3::smallint, $4, $5) AS outcome', [advisor, project, round, version, signed(label)])
  const returnDirect = (client, project, round, version) => outcomeOf(client,
    "SELECT p32.return_advisor_report($1, $2, $3::smallint, $4, 'แก้ไขส่วนที่สอง') AS outcome", [advisor, project, round, version])
  const reviewDirect = (client, project, round, version) => outcomeOf(client,
    "SELECT p32.record_course_manager_report_review($1, $2, $3::smallint, $4, 'ข้อเสนอแนะผู้ดูแล') AS outcome", [manager, project, round, version])
  const rows = (project, round, table) => asDatabaseOwner(async () => (await database.query(
    `SELECT * FROM p32.${table} WHERE project_id = $1 AND round_number = $2 ORDER BY version_number`, [project, round])).rows)
  const observed = []

  try {
    await withAppConnections(2, async (one, two) => {
      for (const round of [1, 2, 3]) {
        for (const client of [one, two]) assert.equal((await client.query('SELECT current_user AS role')).rows[0].role, 'p32_app')
        const [pa, pb, pc] = projects.slice((round - 1) * 5, (round - 1) * 5 + 3)

        // A) อนุมัติกับส่งกลับฉบับเดียวกันพร้อมกัน: ได้ผลเดียว ส่วนที่เหลือเห็นว่าไม่รอตรวจแล้ว
        assert.equal(await submitDirect(one, pa, round, examStudent, 0, `a${round}`), 'submitted')
        await one.query('BEGIN')
        assert.equal(await approveDirect(one, pa, round, 1, `a${round}`), 'approved')
        const losingReturn = returnDirect(two, pa, round, 1)
        await assertBlocked(two, losingReturn)
        await one.query('COMMIT')
        observed.push(['return-after-approve', round, await losingReturn])
        assert.equal(observed.at(-1)[2], 'not_pending')
        assert.equal((await rows(pa, round, 'report_reviews')).filter((row) => row.review_stage === 'advisor').length, 1)
        assert.equal((await rows(pa, round, 'report_approval_documents')).length, 1)

        // B) ผู้ดูแลตรวจซ้ำพร้อมกัน: บันทึกครั้งเดียวและคงผลรับรองของที่ปรึกษา
        await one.query('BEGIN')
        assert.equal(await reviewDirect(one, pa, round, 1), 'reviewed')
        const secondReview = reviewDirect(two, pa, round, 1)
        await assertBlocked(two, secondReview)
        await one.query('COMMIT')
        observed.push(['second-manager-review', round, await secondReview])
        assert.equal(observed.at(-1)[2], 'already_reviewed')
        const reviewStages = (await rows(pa, round, 'report_reviews')).map((row) => row.review_stage)
        assert.deepEqual(reviewStages.sort(), ['advisor', 'course_manager'])

        // C) ส่งกลับแล้วนักศึกษาส่งฉบับแก้พร้อมกัน: ได้ฉบับ 2 ฉบับเดียว แล้วการกระทำต่อฉบับ 1 ไม่แตะฉบับ 2
        assert.equal(await submitDirect(one, pb, round, examStudent, 0, `b${round}`), 'submitted')
        assert.equal(await returnDirect(one, pb, round, 1), 'returned')
        await one.query('BEGIN')
        assert.equal(await submitDirect(one, pb, round, examStudent, 1, `b${round} revised`), 'submitted')
        const duplicateRevision = submitDirect(two, pb, round, examStudent, 1, `b${round} revised`)
        await assertBlocked(two, duplicateRevision)
        await one.query('COMMIT')
        observed.push(['duplicate-revision', round, await duplicateRevision])
        assert.equal(observed.at(-1)[2], 'not_revisable')
        const versions = await rows(pb, round, 'report_versions')
        assert.deepEqual(versions.map((row) => row.version_number), [1, 2])
        assert.equal(await approveDirect(one, pb, round, 1, `stale${round}`), 'not_pending', 'a stale version cannot be approved')
        assert.equal(await returnDirect(one, pb, round, 1), 'not_pending')
        assert.equal(await approveDirect(one, pb, round, 2, `b${round}`), 'approved')
        const [approval] = await rows(pb, round, 'report_approval_documents')
        assert.equal(approval.version_number, 2)

        // D) ถอนที่ปรึกษาขณะอนุมัติ: คำสั่งรอแล้วปฏิเสธ ไม่เกิดผลตรวจหรือไฟล์รับรอง
        assert.equal(await submitDirect(one, pc, round, examStudent, 0, `c${round}`), 'submitted')
        await one.query('RESET ROLE')
        await one.query('BEGIN')
        await one.query("DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2 AND relationship = 'advisor'", [pc, advisor])
        await one.query('SET LOCAL ROLE p32_app')
        const orphaned = approveDirect(two, pc, round, 1, `c${round}`)
        await assertBlocked(two, orphaned)
        await one.query('COMMIT')
        await one.query('SET ROLE p32_app')
        observed.push(['approve-after-advisor-removed', round, await orphaned])
        assert.equal(observed.at(-1)[2], 'not_found')
        assert.equal((await rows(pc, round, 'report_reviews')).length, 0)
        assert.equal((await rows(pc, round, 'report_approval_documents')).length, 0)
        await asDatabaseOwner(() => database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'advisor')", [pc, advisor]))
      }

      // E) เสียสิทธิ์ที่ committed แล้ว: บทบาท ถูกปิดบัญชี และถอนการดูแลรายวิชา ปฏิเสธทุกขั้น ไม่มีผลค้าง
      const [pd, pe] = projects.slice(3, 5)
      assert.equal(await submitDirect(one, pd, 1, examStudent, 0, 'e'), 'submitted')
      assert.equal(await approveDirect(one, pd, 1, 1, 'e'), 'approved')
      assert.equal(await submitDirect(one, pe, 1, examStudent, 0, 'f'), 'submitted')
      const revoke = async (label, statement, values, restore, restoreValues, expectations) => {
        await asDatabaseOwner(() => database.query(statement, values))
        try { for (const [name, run, expected] of expectations) observed.push([label + ':' + name, 1, assert.equal(await run(), expected) ?? expected]) }
        finally { await asDatabaseOwner(() => database.query(restore, restoreValues)) }
      }
      const advisorGone = [['approve', () => approveDirect(one, pe, 1, 1, 'g'), 'not_found'], ['return', () => returnDirect(one, pe, 1, 1), 'not_found']]
      await revoke('advisor-role', "DELETE FROM p32.user_roles WHERE user_id = $1 AND role_code = 'advisor'", [advisor],
        "INSERT INTO p32.user_roles (user_id, role_code, assigned_by) VALUES ($1, 'advisor', $1)", [advisor], advisorGone)
      await revoke('advisor-inactive', 'UPDATE p32.users SET is_active = FALSE WHERE user_id = $1', [advisor],
        'UPDATE p32.users SET is_active = TRUE WHERE user_id = $1', [advisor], advisorGone)
      const managerGone = [['review', () => reviewDirect(one, pd, 1, 1), 'not_found']]
      await revoke('manager-assignment', 'DELETE FROM p32.course_manager_assignments WHERE course_offering_id = $1 AND user_id = $2', [offering, manager],
        'INSERT INTO p32.course_manager_assignments VALUES ($1, $2)', [offering, manager], managerGone)
      await revoke('manager-inactive', 'UPDATE p32.users SET is_active = FALSE WHERE user_id = $1', [manager],
        'UPDATE p32.users SET is_active = TRUE WHERE user_id = $1', [manager], managerGone)
      await revoke('student-inactive', 'UPDATE p32.users SET is_active = FALSE WHERE user_id = $1', [examStudent],
        'UPDATE p32.users SET is_active = TRUE WHERE user_id = $1', [examStudent],
        [['submit', async () => { try { return await submitDirect(one, projects[14], 1, examStudent, 0, 'h') } catch (error) { return error.code } }, 'forbidden']])
      assert.equal((await rows(pe, 1, 'report_reviews')).length, 0)
      assert.equal((await rows(pd, 1, 'report_reviews')).filter((row) => row.review_stage === 'course_manager').length, 0)
      assert.equal((await rows(projects[14], 1, 'report_versions')).length, 0)
      // ฟื้นสิทธิ์แล้วใช้งานได้ตามเดิม: ไม่มีสถานะค้างจากการปฏิเสธ
      assert.equal(await approveDirect(one, pe, 1, 1, 'g'), 'approved')
      assert.equal(await reviewDirect(one, pd, 1, 1), 'reviewed')
    })
  } finally {
    await setReportClock(null)
    console.log('PLAN-15 native outcomes', JSON.stringify(observed))
  }
})

test('PLAN-15 keeps history pages, cursors, review queues and the document hub in agreement across rounds 1–3', async () => {
  const { offering, projects: [project] } = await addPlanCourse(1541, 1)
  for (const round of [1, 2, 3]) await storeWindow(offering, round, '2027-01-01T00:00:00Z', '2027-12-31T00:00:00Z')
  await setReportClock('2027-06-01T00:00:00Z')
  const feedback = 'แก้ตามหมายเหตุ'
  const reviewPath = (round, version) => `/${project}/report-rounds/${round}/versions/${version}`
  try {
    // รอบ 1 มี 22 ฉบับ รอบ 2 มี 21 ฉบับ รอบ 3 มี 3 ฉบับ ทุกฉบับส่งและส่งกลับผ่านเส้นทางจริง
    const totals = new Map([[1, 22], [2, 21], [3, 3]])
    for (const [round, total] of totals) {
      await expectCode(await send(project, round, examStudent, `r${round}v1`), 201)
      for (let version = 1; version < total; version += 1) {
        assert.equal((await returnReport(project, round, version)).status, 204)
        await expectCode(await send(project, round, examStudent, `r${round}v${version + 1}`, version), 201)
      }
    }
    const finish = async (round, version) => {
      assert.equal((await approveLate(project, round, version, `final ${round}`)).status, 204)
      assert.equal((await managerReviewRequest({ path: reviewPath(round, version), body: { feedback: 'ตรวจรอบ ' + round } })).status, 204)
    }
    await finish(1, 22)

    // ตัวชี้หน้าเดิมหลังมีฉบับใหม่: หน้าเก่าเหมือนเดิม หน้าแรกใหม่ไม่ซ้ำและไม่ตกหล่น
    const firstPage = await history(project, 2, examStudent)
    assert.deepEqual(firstPage.versions.map(({ versionNumber }) => versionNumber), Array.from({ length: 20 }, (_, i) => 21 - i))
    assert.equal(firstPage.nextCursor, 2)
    const olderBefore = await history(project, 2, examStudent, '?before=2')
    assert.equal((await returnReport(project, 2, 21)).status, 204)
    await expectCode(await send(project, 2, examStudent, 'r2v22', 21), 201)
    const olderAfter = await history(project, 2, examStudent, '?before=2')
    assert.deepEqual([olderAfter.versions, olderAfter.nextCursor], [olderBefore.versions, olderBefore.nextCursor])
    const freshPage = await history(project, 2, examStudent)
    assert.deepEqual(freshPage.versions.map(({ versionNumber }) => versionNumber), Array.from({ length: 20 }, (_, i) => 22 - i))
    assert.equal(freshPage.nextCursor, 3)
    assert.deepEqual((await history(project, 2, examStudent, '?before=3')).versions.map(({ versionNumber }) => versionNumber), [2, 1])
    await finish(2, 22)

    // ตัวชี้หน้าที่ผิดรูปแบบ นอกช่วง และของคนนอกกลุ่ม
    const readHistory = (round, query, actor = examStudent) => studentReportRequest('/history' + query, { actor, project, round })
    for (const query of ['?before=0', '?before=abc', '?before=1.5', '?before=', '?before=-1', '?before=2147483648',
      '?before=2&before=3', '?before=2&after=1', '?after=2']) {
      const response = await readHistory(1, query)
      assert.equal(response.status, 400, query)
      assert.equal((await response.json()).code, 'INVALID_REPORT_CURSOR', query)
    }
    assert.deepEqual((await (await readHistory(1, '?before=1')).json()).versions, [])
    assert.equal((await history(project, 1, examStudent, '?before=2147483647')).versions.length, 20)
    for (const query of ['', '?before=2', '?before=2147483647']) {
      const response = await readHistory(1, query, student)
      assert.equal(response.status, 404, query)
      assert.equal((await response.text()).includes('versionNumber'), false)
    }

    // อ่านครบทุกรอบ: เรียงถูก ไม่ซ้ำ ไม่ตกหล่น และผลตรวจ ผู้ส่ง ไฟล์ตรงฉบับ
    const finalVersion = new Map([[1, 22], [2, 22], [3, 3]])
    const histories = new Map()
    for (const round of [1, 2, 3]) {
      const pages = []
      for (let query = ''; ;) {
        const page = await history(project, round, examStudent, query)
        pages.push(page)
        if (page.nextCursor === null) break
        assert.equal(page.nextCursor, page.versions.at(-1).versionNumber)
        query = '?before=' + page.nextCursor
      }
      const final = finalVersion.get(round)
      assert.deepEqual(pages.map((page) => page.versions.length), final > 20 ? [20, final - 20] : [final])
      const versions = pages.flatMap((page) => page.versions)
      assert.deepEqual(versions.map(({ versionNumber }) => versionNumber), Array.from({ length: final }, (_, i) => final - i))
      for (const item of versions) {
        const approved = round < 3 && item.versionNumber === final
        const waiting = round === 3 && item.versionNumber === final
        assert.equal(item.status, approved ? 'advisor_approved' : waiting ? 'awaiting_advisor' : 'changes_requested', `${round}/${item.versionNumber}`)
        assert.equal(item.advisorFeedback, approved || waiting ? null : feedback)
        assert.equal(item.submittedByName, examStudent)
        assert.equal(item.pdfBytes, planPdf(`r${round}v${item.versionNumber}`).length)
        assert.equal(item.hasSignedPdf, approved)
        assert.equal(item.signedPdfBytes !== null, approved)
        assert.equal(item.advisorReview === null, waiting)
        if (!waiting) assert.equal(item.advisorReview.reviewedByName, advisor)
        assert.equal(Object.hasOwn(item, 'reviewFeedback'), false)
        assert.equal(JSON.stringify(item).includes('ตรวจรอบ'), false)
      }
      histories.set(round, versions)
    }

    // คิวที่ปรึกษา คิวผู้ดูแล และหน้ารวมเอกสารต้องตรงกับประวัติของฉบับเดียวกัน
    const find = async (read, round) => {
      for (let after = ''; ;) {
        const response = await read(round, after)
        assert.equal(response.status, 200)
        const page = await response.json()
        const found = page.reports.find((item) => item.projectId === project)
        if (found) return found
        if (page.nextCursor === null) return null
        after = '&after=' + page.nextCursor
      }
    }
    const advisorQueue = (round, after) => advisorRequest('?round=' + round + after)
    const managerQueue = (round, after) => managerRequest('?round=' + round + after)
    assert.equal(await find(advisorQueue, 1), null)
    assert.equal(await find(advisorQueue, 2), null)
    const waitingEntry = await find(advisorQueue, 3)
    const [waitingVersion] = histories.get(3)
    assert.equal(waitingEntry.versionNumber, 3)
    assert.equal(Date.parse(waitingEntry.submittedAt), Date.parse(waitingVersion.submittedAt))
    assert.deepEqual(waitingEntry.receipt, waitingVersion.receipt)
    assert.equal(await find(managerQueue, 3), null)
    for (const round of [1, 2]) {
      const [latest] = histories.get(round)
      const entry = await find(managerQueue, round)
      assert.equal(entry.versionNumber, 22)
      assert.equal(entry.reviewFeedback, 'ตรวจรอบ ' + round)
      assert.ok(Number.isFinite(Date.parse(entry.reviewedAt)))
      assert.deepEqual(entry.receipt, latest.receipt)
      assert.ok(Date.parse(entry.reviewedAt) >= Date.parse(entry.approvedAt))
      assert.equal(latest.receipt.windowRound, round)
    }

    const hub = []
    for (let after = ''; ;) {
      const response = await fetch(`${baseUrl}/api/v1/student/documents/projects/${project}?type=report${after}`, { headers: sessionHeaders(examStudent) })
      assert.equal(response.status, 200)
      const page = await response.json()
      hub.push(...page.documents)
      if (page.nextCursor === null) break
      after = '&after=' + page.nextCursor
    }
    assert.equal(new Set(hub.map(({ key }) => key)).size, hub.length)
    assert.equal(hub.length, 22 + 22 + 3)
    for (const round of [1, 2, 3]) {
      for (const item of histories.get(round)) {
        const doc = hub.find(({ key }) => key === `report:${round}:${String(item.versionNumber).padStart(10, '0')}`)
        assert.ok(doc, `hub ${round}/${item.versionNumber}`)
        assert.equal(doc.status, item.status)
        assert.equal(doc.submittedByName, item.submittedByName)
        assert.equal(Date.parse(doc.occurredAt) > 0, true)
        assert.deepEqual(doc.files.map(({ kind, bytes: size }) => [kind, size]), [['original', item.pdfBytes], ['signed', item.signedPdfBytes]])
        if (item.advisorReview) {
          assert.equal(doc.review.byName, item.advisorReview.reviewedByName)
          assert.equal(Date.parse(doc.review.at), Date.parse(item.advisorReview.reviewedAt))
        } else assert.equal(doc.review, null)
        assert.deepEqual(doc.receipt, item.receipt)
      }
    }
  } finally {
    await setReportClock(null)
  }
})

test('PLAN-15 rechecks student, advisor and course manager rights on every report route with a session that was already open', async () => {
  const { offering, projects: [waiting, approved] } = await addPlanCourse(1542, 2)
  for (const round of [1, 2, 3]) await storeWindow(offering, round, '2027-01-01T00:00:00Z', '2027-12-31T00:00:00Z')
  await setReportClock('2027-06-01T00:00:00Z')
  const path = (project, round = 1, version = 1) => `/${project}/report-rounds/${round}/versions/${version}`
  const stored = async (project) => asDatabaseOwner(async () => {
    const count = async (table) => (await database.query(`SELECT count(*)::int AS count FROM p32.${table} WHERE project_id = $1`, [project])).rows[0].count
    return { versions: await count('report_versions'), reviews: await count('report_reviews'), signed: await count('report_approval_documents') }
  })
  const statuses = async (calls) => {
    const result = []
    for (const [name, call] of calls) {
      const response = await call()
      result.push([name, response.status])
      await response.arrayBuffer()
    }
    return result
  }
  try {
    await expectCode(await send(waiting, 1, examStudent, 'waiting'), 201)
    await expectCode(await send(approved, 1, examStudent, 'approved'), 201)
    assert.equal((await approveLate(approved, 1, 1, 'approved')).status, 204)
    const before = [await stored(waiting), await stored(approved)]
    assert.deepEqual(before, [{ versions: 1, reviews: 0, signed: 0 }, { versions: 1, reviews: 1, signed: 1 }])

    // อ่านได้ตามสิทธิ์ก่อนถอน ส่วนการเขียนที่ถูกปฏิเสธต้องไม่เกิดข้อมูลใหม่
    const calls = {
      student: [
        ['history', () => studentReportRequest('/history', { actor: examStudent, project: waiting, round: 1 })],
        ['original', () => studentReportRequest('/1/pdf', { actor: examStudent, project: approved, round: 1 })],
        ['signed', () => studentReportRequest('/1/signed-pdf', { actor: examStudent, project: approved, round: 1 })],
        ['revise', () => send(waiting, 1, examStudent, 'blocked revision', 1)],
        ['first-round-2', () => send(waiting, 2, examStudent, 'blocked first')],
      ],
      advisor: [
        ['download', () => advisorRequest(path(waiting) + '/pdf')],
        ['return', () => returnReport(waiting, 1, 1)],
        ['approve', () => approveLate(waiting, 1, 1, 'blocked')],
      ],
      manager: [
        ['download', () => managerRequest(path(approved) + '/pdf')],
        ['review', () => managerReviewRequest({ path: path(approved), body: { feedback: 'ต้องไม่ถูกบันทึก' } })],
      ],
    }
    const queueHas = async (read, project) => {
      for (let after = ''; ;) {
        const response = await read(after)
        if (response.status !== 200) { await response.arrayBuffer(); return response.status }
        const page = await response.json()
        if (page.reports.some((item) => item.projectId === project)) return true
        if (page.nextCursor === null) return false
        after = '&after=' + page.nextCursor
      }
    }
    const queues = async () => [
      await queueHas((after) => advisorRequest('?round=1' + after), waiting),
      await queueHas((after) => managerRequest('?round=1' + after), approved),
    ]
    assert.deepEqual(await queues(), [true, true])
    for (const [name, call] of [...calls.student.slice(0, 3), ...calls.advisor.slice(0, 1), ...calls.manager.slice(0, 1)]) {
      const response = await call()
      assert.equal(response.status, 200, name)
      await response.arrayBuffer()
    }

    const observed = []
    const queueOf = { advisor: async () => queueHas((after) => advisorRequest('?round=1' + after), waiting),
      manager: async () => queueHas((after) => managerRequest('?round=1' + after), approved), student: async () => null }
    const revoke = async (label, role, change, values, restore, expected) => {
      await asDatabaseOwner(() => database.query(change, values))
      try {
        const result = (await statuses(calls[role])).map(([, status]) => status)
        const queue = await queueOf[role]()
        observed.push([label, result, queue])
        assert.deepEqual(await stored(waiting), before[0], label)
        assert.deepEqual(await stored(approved), before[1], label)
        if (expected) assert.deepEqual([result, queue], expected, label)
      } finally { await asDatabaseOwner(() => database.query(restore, values)) }
    }
    const roleBack = (role) => `INSERT INTO p32.user_roles (user_id, role_code, assigned_by) VALUES ($1, '${role}', $1)`
    const roleOut = (role) => `DELETE FROM p32.user_roles WHERE user_id = $1 AND role_code = '${role}'`
    const inactive = 'UPDATE p32.users SET is_active = FALSE WHERE user_id = $1'
    const active = 'UPDATE p32.users SET is_active = TRUE WHERE user_id = $1'
    const member = (project, role) => [`DELETE FROM p32.project_participants WHERE project_id = '${project}' AND user_id = $1 AND relationship = '${role}'`,
      `INSERT INTO p32.project_participants VALUES ('${project}', $1, '${role}')`]
    await revoke('advisor-role', 'advisor', roleOut('advisor'), [advisor], roleBack('advisor'), [[403, 403, 403], 403])
    await revoke('advisor-inactive', 'advisor', inactive, [advisor], active, [[401, 401, 401], 401])
    await revoke('advisor-removed-from-project', 'advisor', member(waiting, 'advisor')[0], [advisor], member(waiting, 'advisor')[1], [[404, 404, 404], false])
    await revoke('manager-role', 'manager', roleOut('course_manager'), [manager], roleBack('course_manager'), [[403, 403], 403])
    await revoke('manager-inactive', 'manager', inactive, [manager], active, [[401, 401], 401])
    await revoke('manager-assignment', 'manager', `DELETE FROM p32.course_manager_assignments WHERE user_id = $1 AND course_offering_id = '${offering}'`, [manager],
      `INSERT INTO p32.course_manager_assignments VALUES ('${offering}', $1)`, [[404, 404], false])
    await revoke('student-removed-from-project', 'student', member(waiting, 'student')[0], [examStudent], member(waiting, 'student')[1], [[404, 200, 200, 404, 403], null])
    await revoke('student-role', 'student', roleOut('student'), [examStudent], roleBack('student'), [[403, 403, 403, 403, 403], null])
    await revoke('student-inactive', 'student', inactive, [examStudent], active, [[401, 401, 401, 401, 401], null])

    // session ที่หมดอายุถูกปฏิเสธทั้งอ่านและเขียน แล้วหลังฟื้นสิทธิ์ใช้งานได้ตามเดิมโดยไม่มีสถานะค้าง
    const sessions = await asDatabaseOwner(async () => (await database.query(
      'SELECT session_id, expires_at FROM p32.auth_sessions WHERE user_id = ANY($1::uuid[]) AND revoked_at IS NULL', [[advisor, manager, examStudent]])).rows)
    assert.ok(sessions.length >= 3)
    await asDatabaseOwner(() => database.query(
      "UPDATE p32.auth_sessions SET expires_at = created_at + interval '1 millisecond' WHERE user_id = ANY($1::uuid[])", [[advisor, manager, examStudent]]))
    try {
      for (const role of ['student', 'advisor', 'manager']) {
        assert.deepEqual((await statuses(calls[role])).map(([, status]) => status), calls[role].map(() => 401), role)
      }
      assert.deepEqual(await stored(waiting), before[0])
      assert.deepEqual(await stored(approved), before[1])
    } finally {
      for (const { session_id: sessionId, expires_at: expiresAt } of sessions) {
        await asDatabaseOwner(() => database.query('UPDATE p32.auth_sessions SET expires_at = $2 WHERE session_id = $1', [sessionId, expiresAt]))
      }
    }
    assert.equal((await approveLate(waiting, 1, 1, 'restored')).status, 204)
    assert.equal((await managerReviewRequest({ path: path(approved), body: { feedback: 'ตรวจหลังฟื้นสิทธิ์' } })).status, 204)
    assert.deepEqual(await stored(waiting), { versions: 1, reviews: 1, signed: 1 })
    assert.deepEqual(await stored(approved), { versions: 1, reviews: 2, signed: 1 })
  } finally {
    await setReportClock(null)
  }
})

// ---------------------------------------------------------------------------
// PLAN-16: ตรวจสายคำขอสอบ กำหนดสอบ ผล แก้หลังสอบ เล่ม และกรณี I ต่อเนื่องกันบน PostgreSQL หลาย connection
// ---------------------------------------------------------------------------
const plan16Committee = (chair) => JSON.stringify([
  { role: 'chair', name: 'ประธานสมมติ', username: chair, affiliation: 'internal_program' },
  { role: 'member', name: 'กรรมการในหลักสูตรสมมติ 1', affiliation: 'internal_program' },
  { role: 'member', name: 'กรรมการในหลักสูตรสมมติ 2', affiliation: 'internal_program' },
  { role: 'advisor', name: 'ที่ปรึกษาสมมติ', username: advisor, affiliation: 'internal_program' },
])

// คำขอที่ผู้ดูแลบันทึกเอกสารครบและมีสิทธิ์สอบแล้ว ยังไม่มีกำหนดสอบ (ข้อมูลสมมติ)
async function prepareEligibleExam(project, label) {
  return asDatabaseOwner(async () => {
    const { rows: [{ request_id: requestId }] } = await database.query(`
      INSERT INTO p32.exam_requests (project_id, title, submitted_by, form_pdf, manuscript_pdf, supporting_pdf)
      VALUES ($1, $2, $3, $4, $4, $4) RETURNING request_id`, [project, label, examStudent, pdf])
    await database.query(`INSERT INTO p32.exam_document_reviews (request_id, outcome, note, recorded_by)
      VALUES ($1, 'documents_complete', 'เอกสารครบสมมติ', $2)`, [requestId, manager])
    await database.query(`INSERT INTO p32.exam_eligibility_decisions (request_id, outcome, authority, note, recorded_by, evidence_pdf)
      VALUES ($1, 'eligible', 'ผู้มีอำนาจสมมติ', 'มีสิทธิ์สอบ', $2, $3)`, [requestId, manager, pdf])
    return requestId
  })
}

test('PLAN-16 native orders schedules, committee changes, result recorders, corrections, thesis decisions and I recorders across connections', { skip: needsNativePostgres }, async () => {
  const { projects: [project, specialProject] } = await addPlanCourse(1861, 2)
  const request = await prepareEligibleExam(project, 'PLAN-16 native')
  const schedule = (client, expected, chair) => outcomeOf(client,
    "SELECT p32.save_exam_schedule($1, $2, $3, DATE '2027-01-20', TIME '09:00', 'ห้องสอบสมมติ', $4::jsonb, $5) AS outcome",
    [manager, request, expected, plan16Committee(chair), pdf])
  const delegate = (client, revision, username) => outcomeOf(client,
    'SELECT p32.set_exam_result_recorder($1, $2, $3, $4) AS outcome', [manager, request, revision, username])
  const result = (client, actor, role, revision) => outcomeOf(client,
    "SELECT p32.record_exam_result($1, $2, $3, $4, 'passed_with_revisions', 'แก้ตามรายการ', $5) AS outcome", [actor, role, request, revision, pdf])
  const items = (client, actor, role, list) => outcomeOf(client,
    'SELECT p32.set_exam_correction_items($1, $2, $3, $4::text[]) AS outcome', [actor, role, request, list])
  const correction = async (client, previous) => (await client.query(
    "SELECT p32.submit_exam_correction($1, $2, $3, 'ฉบับแก้สมมติ', $4) AS version", [examStudent, request, previous, pdf])).rows[0].version
  const reviewCorrection = (client, version, outcomes) => outcomeOf(client,
    'SELECT p32.review_exam_correction($1, $2, $3, $4::jsonb) AS outcome', [advisor, request, version,
      JSON.stringify(outcomes.map((outcome, index) => ({ itemNumber: index + 1, outcome, note: outcome === 'accepted' ? null : 'แก้เพิ่ม' })))])
  const thesis = async (client, previous) => (await client.query(
    'SELECT p32.submit_thesis($1, $2, $3, $4) AS version', [examStudent, request, previous, pdf])).rows[0].version
  const reviewThesis = (client, version) => outcomeOf(client,
    "SELECT p32.review_thesis_for_revision($1, $2, $3, $4::jsonb, 'p32-dev-v1') AS outcome", [advisor, request, version,
      JSON.stringify([1, 2, 3, 4, 5].map((itemNumber) => ({ itemNumber, outcome: 'passed' })))])
  const binding = (client, version, outcome, note = null) => outcomeOf(client,
    'SELECT p32.record_thesis_binding_decision($1, $2, $3, $4, $5) AS outcome', [manager, request, version, outcome, note])
  const recorder = (client, username) => outcomeOf(client,
    'SELECT p32.set_special_case_recorder($1, $2, $3) AS outcome', [manager, specialProject, username])
  const createCase = (client, caseId) => outcomeOf(client,
    "SELECT p32.create_special_case($1, $2, $3, 'incomplete', 'เหตุผลสมมติ', $4) AS outcome", [advisor, specialProject, caseId, pdf])
  const observed = []

  await withAppConnections(2, async (one, two) => {
    for (const client of [one, two]) assert.equal((await client.query('SELECT current_user AS role')).rows[0].role, 'p32_app')
    const ordered = async (label, firstOperation, secondOperation, expected) => {
      await one.query('BEGIN')
      const first = await firstOperation(one)
      const waiting = secondOperation(two)
      await assertBlocked(two, waiting)
      await one.query('COMMIT')
      const outcome = [first, await waiting]
      observed.push([label, outcome])
      assert.deepEqual(outcome, expected, label)
    }
    // C) กำหนดสอบจากรุ่นเดียวกันพร้อมกัน ได้รุ่นเดียว
    await ordered('schedule-twice', (c) => schedule(c, 0, examiner), (c) => schedule(c, 0, examiner), ['saved', 'conflict'])
    assert.equal(await delegate(one, 1, examiner), 'saved')
    // D) เปลี่ยนประธานก่อน ผู้บันทึกผลของรุ่นเดิมเสียสิทธิ์ทันที
    await ordered('committee-change-before-result', (c) => schedule(c, 1, otherExaminer), (c) => result(c, examiner, 'examiner', 1), ['saved', 'not_found'])
    // ถอนผู้บันทึกก่อน การบันทึกผลที่รออยู่ต้องไม่สำเร็จ
    assert.equal(await delegate(one, 2, otherExaminer), 'saved')
    await ordered('recorder-removed-before-result', (c) => delegate(c, 2, null), (c) => result(c, otherExaminer, 'examiner', 2), ['saved', 'not_found'])
    // บันทึกผลก่อน การแก้กำหนดสอบ/ผู้บันทึก/ผลซ้ำหลังจากนั้นถูกปฏิเสธ
    assert.equal(await delegate(one, 2, otherExaminer), 'saved')
    await ordered('result-before-schedule-change', (c) => result(c, otherExaminer, 'examiner', 2), (c) => schedule(c, 2, examiner), ['saved', 'conflict'])
    assert.equal(await result(one, manager, 'course_manager', 2), 'conflict')
    assert.equal(await delegate(one, 2, null), 'conflict')
    // D) รายการแก้ตั้งได้ครั้งเดียว ฉบับแก้ซ้ำได้ฉบับเดียว และการตรวจผูกฉบับล่าสุด
    await ordered('correction-items-twice', (c) => items(c, otherExaminer, 'examiner', ['แก้บทที่สอง', 'เพิ่มอ้างอิง']),
      (c) => items(c, manager, 'course_manager', ['รายการแทน']), ['saved', 'conflict'])
    await ordered('correction-upload-twice', (c) => correction(c, 0), (c) => correction(c, 0), [1, 0])
    await ordered('correction-review-then-revision', (c) => reviewCorrection(c, 1, ['accepted', 'changes_required']), (c) => correction(c, 1), ['saved', 2])
    await ordered('correction-accepted-blocks-upload', (c) => reviewCorrection(c, 2, ['accepted', 'accepted']), (c) => correction(c, 2), ['saved', 0])
    // E) เล่มฉบับเดียว รับรองก่อนแล้วส่งซ้ำไม่ได้ ผู้ดูแลตัดสินครั้งเดียว และฉบับใหม่ตัดผลของฉบับเก่า
    await ordered('thesis-upload-twice', (c) => thesis(c, 0), (c) => thesis(c, 0), [1, 0])
    await ordered('thesis-endorsed-blocks-upload', (c) => reviewThesis(c, 1), (c) => thesis(c, 1), ['saved', 0])
    await ordered('binding-twice', (c) => binding(c, 1, 'changes_required', 'แก้หน้าลงนาม'), (c) => binding(c, 1, 'approved'), ['saved', 'conflict'])
    await ordered('new-thesis-before-approval', (c) => thesis(c, 1), (c) => binding(c, 1, 'approved'), [2, 'conflict'])
    assert.equal(await binding(one, 2, 'approved'), 'conflict', 'a new version needs the advisor first')
    assert.equal(await reviewThesis(one, 2), 'saved')
    await ordered('approval-blocks-upload', (c) => binding(c, 2, 'approved'), (c) => thesis(c, 2), ['saved', 0])
    // G) ถอนผู้บันทึกกรณีพิเศษก่อน การสร้างที่รออยู่ไม่สำเร็จ; สร้างก่อนถอนยังคงอยู่
    assert.equal(await recorder(one, advisor), 'saved')
    await ordered('special-recorder-removed-first', (c) => recorder(c, null), (c) => createCase(c, id(186190)), ['saved', 'not_found'])
    assert.equal(await recorder(one, advisor), 'saved')
    await ordered('special-case-before-removal', (c) => createCase(c, id(186191)), (c) => recorder(c, null), ['saved', 'saved'])
  })
  console.log('PLAN-16 native outcomes', JSON.stringify(observed))

  const stored = await asDatabaseOwner(async () => (await database.query(`SELECT
    (SELECT jsonb_agg(revision ORDER BY revision) FROM p32.exam_schedule_revisions WHERE request_id = $1) AS schedules,
    (SELECT jsonb_build_array(schedule_revision, recorded_by) FROM p32.exam_results WHERE request_id = $1) AS result,
    (SELECT count(*)::int FROM p32.exam_correction_items WHERE request_id = $1) AS items,
    (SELECT jsonb_agg(jsonb_build_array(version, accepted) ORDER BY version) FROM p32.exam_correction_reviews WHERE request_id = $1) AS corrections,
    (SELECT jsonb_agg(version ORDER BY version) FROM p32.thesis_versions WHERE request_id = $1) AS theses,
    (SELECT jsonb_agg(jsonb_build_array(version, outcome) ORDER BY version) FROM p32.thesis_binding_decisions WHERE request_id = $1) AS decisions,
    (SELECT jsonb_agg(case_id ORDER BY case_id) FROM p32.special_cases WHERE project_id = $2) AS cases`, [request, specialProject])).rows[0])
  assert.deepEqual(stored, {
    schedules: [1, 2], result: [2, otherExaminer], items: 2,
    corrections: [[1, false], [2, true]], theses: [1, 2],
    decisions: [[1, 'changes_required'], [2, 'approved']], cases: [id(186191)],
  })
})

test('PLAN-16 rechecks representative read, file, receipt, certification and I routes for four roles with existing sessions', async () => {
  const project = id(1871)
  const request = await preparePlan10Thesis(project, 'PLAN-16 session')
  const [pending] = [id(1872)]
  const pendingRequest = await asDatabaseOwner(async () => {
    await database.query("INSERT INTO p32.projects VALUES ($1, $2, 'PLAN-16 pending')", [pending, id(11)])
    await database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'advisor')", [pending, otherStudent, advisor])
    return (await database.query(`INSERT INTO p32.exam_requests (project_id, title, submitted_by, form_pdf, manuscript_pdf, supporting_pdf)
      VALUES ($1, 'รอที่ปรึกษารับรอง', $2, $3, $3, $3) RETURNING request_id`, [pending, otherStudent, pdf])).rows[0].request_id
  })
  const stored = () => asDatabaseOwner(async () => (await database.query(`SELECT
    (SELECT count(*)::int FROM p32.thesis_receipt_submissions WHERE request_id = $1) AS receipts,
    (SELECT count(*)::int FROM p32.exam_advisor_reviews WHERE request_id = $2) AS certifications,
    (SELECT count(*)::int FROM p32.special_cases WHERE project_id = $3) AS cases`, [request, pendingRequest, project])).rows[0])
  const thesisPath = (area, suffix = '') => `/api/v1/${area}/theses/${request}${suffix}`
  const casePath = '/api/v1/special-cases/projects/' + project
  const caseFields = (suffix) => ({ caseId: id(187100 + suffix), kind: 'incomplete', reason: 'ทดสอบสิทธิ์ที่เปิดค้าง', pdf })
  let caseSuffix = 0
  const calls = {
    student: [
      ['exam-requests', () => examCall('/api/v1/student/exam-requests/projects/' + project, otherStudent)],
      ['continuation', () => examCall('/api/v1/student/continuation/projects/' + project, otherStudent)],
      ['thesis', () => examCall(thesisPath('student'), otherStudent)],
      ['thesis-pdf', () => examCall(thesisPath('student', '/versions/2/pdf'), otherStudent)],
      ['documents', () => examCall('/api/v1/student/documents/projects/' + project, otherStudent)],
      ['receipt', () => sendReceipt(request, 2, 0, 'session')],
    ],
    advisor: [
      ['exam-queue', () => examCall(advisorExams, advisor)],
      ['thesis', () => examCall(thesisPath('advisor'), advisor)],
      ['schedule', () => examCall('/api/v1/examiner/exam-schedules', advisor)],
      ['certify', () => certifyExam(pendingRequest)],
    ],
    manager: [
      ['thesis', () => examCall(thesisPath('course-manager'), manager)],
      ['receipts', () => examCall(thesisPath('course-manager', '/receipts'), manager)],
      ['exam-queue', () => examCall('/api/v1/course-manager/exam-requests', manager)],
      ['appointment', () => examCall(`/api/v1/course-manager/exam-schedules/${request}/appointment/1`, manager)],
      ['special-cases', () => examCall(casePath, manager)],
      ['create-case', () => examCall(casePath, manager, { fields: caseFields(caseSuffix += 1) })],
    ],
    examiner: [
      ['schedules', () => examCall('/api/v1/examiner/exam-schedules', examiner)],
      ['appointment', () => examCall(`/api/v1/examiner/exam-schedules/${request}/appointment/1`, examiner)],
      ['assessment', () => examCall(`/api/v1/examiner/exam-schedules/${request}/assessment/1`, examiner)],
    ],
  }
  const statuses = async (role) => {
    const result = []
    for (const [, call] of calls[role]) {
      const response = await call()
      result.push(response.status)
      await response.arrayBuffer()
    }
    return result
  }
  const readsOnly = (role) => calls[role].filter(([name]) => !['receipt', 'certify', 'create-case'].includes(name))
  for (const role of Object.keys(calls)) {
    for (const [name, call] of readsOnly(role)) {
      const response = await call()
      assert.equal(response.status, 200, role + ' ' + name)
      await response.arrayBuffer()
    }
  }
  const before = await stored()
  assert.deepEqual(before, { receipts: 0, certifications: 0, cases: 0 })

  const observed = []
  // รายการที่ยังตอบ 200 ต้องไม่มีคำขอที่เสียสิทธิ์แล้ว
  const listed = async (path, actor, key, field = 'requestId') => {
    const ids = []
    for (let after = null; ;) {
      const response = await examCall(path + (after ? '?after=' + after : ''), actor)
      assert.equal(response.status, 200, path)
      const page = await response.json()
      ids.push(...page[key].map((item) => item[field]))
      if (!page.nextCursor) return ids
      after = page.nextCursor
    }
  }
  const revoke = async (label, role, change, values, restore, expected, check) => {
    await asDatabaseOwner(() => database.query(change, values))
    try {
      const result = await statuses(role)
      observed.push([label, result])
      assert.deepEqual(await stored(), before, label)
      assert.deepEqual(result, expected, label)
      if (check) await check()
    } finally { await asDatabaseOwner(() => database.query(restore, values)) }
  }
  const roleOut = (role) => `DELETE FROM p32.user_roles WHERE user_id = $1 AND role_code = '${role}'`
  const roleBack = (role) => `INSERT INTO p32.user_roles (user_id, role_code, assigned_by) VALUES ($1, '${role}', $1)`
  const inactive = 'UPDATE p32.users SET is_active = FALSE WHERE user_id = $1'
  const active = 'UPDATE p32.users SET is_active = TRUE WHERE user_id = $1'
  const member = (target, role) => [`DELETE FROM p32.project_participants WHERE project_id = '${target}' AND user_id = $1 AND relationship = '${role}'`,
    `INSERT INTO p32.project_participants VALUES ('${target}', $1, '${role}')`]
  const all = (role, status) => calls[role].map(() => status)
  await revoke('student-role', 'student', roleOut('student'), [otherStudent], roleBack('student'), all('student', 403))
  await revoke('student-inactive', 'student', inactive, [otherStudent], active, all('student', 401))
  await revoke('student-removed', 'student', member(project, 'student')[0], [otherStudent], member(project, 'student')[1], all('student', 404))
  await revoke('advisor-role', 'advisor', roleOut('advisor'), [advisor], roleBack('advisor'), all('advisor', 403))
  await revoke('advisor-inactive', 'advisor', inactive, [advisor], active, all('advisor', 401))
  await revoke('manager-role', 'manager', roleOut('course_manager'), [manager], roleBack('course_manager'), all('manager', 403))
  await revoke('manager-inactive', 'manager', inactive, [manager], active, all('manager', 401))
  await revoke('manager-assignment', 'manager', "DELETE FROM p32.course_manager_assignments WHERE user_id = $1 AND course_offering_id = '" + id(11) + "'", [manager],
    "INSERT INTO p32.course_manager_assignments VALUES ('" + id(11) + "', $1)", [404, 404, 200, 404, 404, 404],
    async () => assert.ok(!(await listed('/api/v1/course-manager/exam-requests', manager, 'requests')).includes(request)))
  await revoke('advisor-removed', 'advisor',
    `DELETE FROM p32.project_participants WHERE project_id IN ('${project}', '${pending}') AND user_id = $1 AND relationship = 'advisor'`, [advisor],
    `INSERT INTO p32.project_participants VALUES ('${project}', $1, 'advisor'), ('${pending}', $1, 'advisor')`, [200, 404, 200, 404], async () => {
      assert.ok(!(await listed(advisorExams, advisor, 'requests')).includes(pendingRequest))
      assert.ok(!(await listed('/api/v1/examiner/exam-schedules', advisor, 'exams')).includes(request))
    })
  await revoke('examiner-role', 'examiner', roleOut('examiner'), [examiner], roleBack('examiner'), all('examiner', 403))
  await revoke('examiner-inactive', 'examiner', inactive, [examiner], active, all('examiner', 401))

  // session หมดอายุ: ทุกบทบาทถูกปฏิเสธทั้งอ่านและเขียน ไม่มีข้อมูลค้าง
  const actors = [otherStudent, advisor, manager, examiner]
  const sessionRows = await asDatabaseOwner(async () => (await database.query(
    'SELECT session_id, expires_at FROM p32.auth_sessions WHERE user_id = ANY($1::uuid[]) AND revoked_at IS NULL', [actors])).rows)
  await asDatabaseOwner(() => database.query(
    "UPDATE p32.auth_sessions SET expires_at = created_at + interval '1 millisecond' WHERE user_id = ANY($1::uuid[])", [actors]))
  try {
    for (const role of Object.keys(calls)) assert.deepEqual(await statuses(role), all(role, 401), role + ' expired')
    assert.deepEqual(await stored(), before)
  } finally {
    for (const { session_id: sessionId, expires_at: expiresAt } of sessionRows) {
      await asDatabaseOwner(() => database.query('UPDATE p32.auth_sessions SET expires_at = $2 WHERE session_id = $1', [sessionId, expiresAt]))
    }
  }
  console.log('PLAN-16 session outcomes', JSON.stringify(observed))

  // ฟื้นสิทธิ์แล้วเขียนได้ตามเดิมครั้งเดียว ไม่มีสถานะค้างจากคำขอที่ถูกปฏิเสธ
  assert.equal((await sendReceipt(request, 2, 0, 'restored')).status, 201)
  assert.equal((await certifyExam(pendingRequest)).status, 204)
  assert.equal((await examCall(casePath, manager, { fields: caseFields(99) })).status, 201)
  assert.deepEqual(await stored(), { receipts: 1, certifications: 1, cases: 1 })
})

// P16-REVIEW-01: representative writes omitted by the first session test; each payload must succeed after rights are restored.
test('PLAN-16 rechecks selected continuation, result and correction writes after role, account, assignment and session changes', async () => {
  const { projects } = await addPlanCourse(1889, 4)
  const scenarios = []
  const continuation = async (project) => {
    const response = await examCall(`/api/v1/student/continuation/projects/${project}`, examStudent,
      { fields: { title: 'PLAN16 closeout', pdf } })
    assert.equal(response.status, 201)
    return (await response.json()).requestId
  }
  const assessmentId = await continuation(projects[0])
  scenarios.push({ name: 'continuation-assessment', role: 'advisor', actor: advisor, project: projects[0], requestId: assessmentId,
    call: () => examCall(`/api/v1/advisor/continuation/${assessmentId}/assessments`, advisor, { fields: assessFields(0, '80') }), saved: 204 })
  const exceptionId = await continuation(projects[1])
  assert.equal((await examCall(`/api/v1/advisor/continuation/${exceptionId}/assessments`, advisor,
    { fields: assessFields(0, '70', [true, true, false]) })).status, 204)
  scenarios.push({ name: 'continuation-exception', role: 'advisor', actor: advisor, project: projects[1], requestId: exceptionId,
    call: () => examCall(`/api/v1/advisor/continuation/${exceptionId}/assessments/1/exception`, advisor,
      { fields: { outcome: 'granted', reason: 'งานใกล้เสร็จสมมติ', pdf } }), saved: 204 })
  const decisionId = await continuation(projects[2])
  scenarios.push({ name: 'continuation-decision', role: 'course_manager', actor: manager, project: projects[2], requestId: decisionId,
    call: () => examCall(`/api/v1/course-manager/continuation/${decisionId}/decision`, manager,
      { fields: { outcome: 'approved', note: 'ผลตามเอกสารสมมติ', pdf } }), saved: 204 })
  scenarios.push({ name: 'continuation-submission', role: 'student', actor: examStudent, project: projects[3], requestId: null,
    call: () => examCall(`/api/v1/student/continuation/projects/${projects[3]}`, examStudent,
      { fields: { title: 'ส่งหลังฟื้นสิทธิ์', pdf } }), saved: 201 })

  for (const [index, role, actor] of [[1, 'examiner', examiner], [2, 'course_manager', manager]]) {
    const project = id(188000 + index)
    const requestId = await createPassedWithRevisions(project, 'P16 result ' + role)
    await asDatabaseOwner(async () => {
      await database.query('DELETE FROM p32.exam_results WHERE request_id = $1', [requestId])
      assert.equal((await database.query('SELECT p32.set_exam_result_recorder($1, $2, 1, $3) AS outcome',
        [manager, requestId, examiner])).rows[0].outcome, 'saved')
    })
    const area = role === 'course_manager' ? 'course-manager' : role
    scenarios.push({ name: 'exam-result-' + role, role, actor, project, requestId,
      call: () => examCall(`/api/v1/${area}/exam-schedules/${requestId}/result`, actor,
        { fields: { revision: '1', outcome: 'passed', confirmed: 'true', assessment: pdf } }), saved: 204 })
  }
  for (const [index, review] of [[3, false], [4, true]]) {
    const project = id(188000 + index)
    const requestId = await createPassedWithRevisions(project, 'P16 correction ' + review)
    assert.equal((await examCall(`/api/v1/course-manager/exam-corrections/${requestId}/items`, manager,
      { json: { items: ['แก้ตามรายการสมมติ'] } })).status, 204)
    const upload = () => examCall(`/api/v1/student/exam-corrections/${requestId}/versions`, otherStudent,
      { fields: { previous: '0', note: 'ฉบับแก้สมมติ', pdf } })
    if (review) assert.equal((await upload()).status, 201)
    scenarios.push({ name: review ? 'correction-review' : 'correction-submission', role: review ? 'advisor' : 'student',
      actor: review ? advisor : otherStudent, project, requestId,
      call: review ? () => examCall(`/api/v1/advisor/exam-corrections/${requestId}/versions/1/review`, advisor,
        { json: { items: [{ itemNumber: 1, outcome: 'accepted' }] } }) : upload, saved: review ? 204 : 201 })
  }

  const snapshot = (scenario) => asDatabaseOwner(async () => {
    const result = {}
    for (const [table, column, value] of [
      ['continuation_requests', 'project_id', scenario.project],
      ...['continuation_assessments', 'continuation_exceptions', 'continuation_decisions',
        'exam_results', 'exam_correction_items', 'exam_correction_versions', 'exam_correction_reviews', 'exam_correction_review_items']
        .map((table) => [table, 'request_id', scenario.requestId]),
    ]) {
      const { rows } = await database.query(`SELECT to_jsonb(t) AS row FROM p32.${table} AS t WHERE ${column} = $1 ORDER BY to_jsonb(t)::text`, [value])
      result[table] = rows.map(({ row }) => row)
    }
    return result
  })
  const restoreRows = async (table, rows) => {
    for (const row of rows) {
      const columns = Object.keys(row)
      await database.query(`INSERT INTO p32.${table} (${columns.map((column) => '"' + column + '"').join(',')}) VALUES (${columns.map((_, i) => '$' + (i + 1)).join(',')})`, Object.values(row))
    }
  }
  const observed = []
  for (const scenario of scenarios) {
    const before = await snapshot(scenario)
    const denyWhileDeleted = async (label, table, where, values, expected) => {
      const removed = await asDatabaseOwner(async () => (await database.query(`DELETE FROM p32.${table} WHERE ${where} RETURNING *`, values)).rows)
      assert.ok(removed.length > 0, scenario.name + ' removes a real ' + label)
      try {
        const response = await scenario.call()
        assert.equal(response.status, expected, scenario.name + ' ' + label)
        await response.arrayBuffer()
        assert.deepEqual(await snapshot(scenario), before, scenario.name + ' must not write after ' + label)
        observed.push([scenario.name, label, expected])
      } finally { await asDatabaseOwner(() => restoreRows(table, removed)) }
    }
    await denyWhileDeleted('role', 'user_roles', 'user_id = $1 AND role_code = $2', [scenario.actor, scenario.role], 403)
    await asDatabaseOwner(() => database.query('UPDATE p32.users SET is_active = FALSE WHERE user_id = $1', [scenario.actor]))
    try {
      const response = await scenario.call()
      assert.equal(response.status, 401, scenario.name + ' inactive')
      await response.arrayBuffer()
      assert.deepEqual(await snapshot(scenario), before)
      observed.push([scenario.name, 'inactive', 401])
    } finally { await asDatabaseOwner(() => database.query('UPDATE p32.users SET is_active = TRUE WHERE user_id = $1', [scenario.actor])) }
    if (scenario.role === 'course_manager') {
      const course = await asDatabaseOwner(async () => (await database.query('SELECT course_offering_id FROM p32.projects WHERE project_id = $1', [scenario.project])).rows[0].course_offering_id)
      await denyWhileDeleted('course-assignment', 'course_manager_assignments', 'course_offering_id = $1 AND user_id = $2', [course, scenario.actor], 404)
    } else if (scenario.role === 'examiner') {
      // Committee replacement is exercised by the native PLAN-16 schedule-change scenario.
      // Here revoke the delegation directly; deleting a referenced committee row would violate its FK.
      await denyWhileDeleted('delegation', 'exam_result_delegations', 'request_id = $1 AND user_id = $2', [scenario.requestId, scenario.actor], 404)
    } else {
      await denyWhileDeleted('project-membership', 'project_participants', 'project_id = $1 AND user_id = $2 AND relationship = $3',
        [scenario.project, scenario.actor, scenario.role], 404)
    }
    const sessions = await asDatabaseOwner(async () => (await database.query(
      'SELECT session_id, expires_at FROM p32.auth_sessions WHERE user_id = $1 AND revoked_at IS NULL', [scenario.actor])).rows)
    assert.ok(sessions.length > 0)
    await asDatabaseOwner(() => database.query("UPDATE p32.auth_sessions SET expires_at = created_at + interval '1 millisecond' WHERE user_id = $1", [scenario.actor]))
    try {
      const response = await scenario.call()
      assert.equal(response.status, 401, scenario.name + ' expired')
      await response.arrayBuffer()
      assert.deepEqual(await snapshot(scenario), before)
      observed.push([scenario.name, 'expired', 401])
    } finally {
      await asDatabaseOwner(async () => { for (const row of sessions) await database.query(
        'UPDATE p32.auth_sessions SET expires_at = $2 WHERE session_id = $1', [row.session_id, row.expires_at]) })
    }
    assert.deepEqual(await snapshot(scenario), before, 'all denied writes leave the exact domain state unchanged')
    const allowed = await scenario.call()
    assert.equal(allowed.status, scenario.saved, scenario.name + ' works after restoring the same session and assignment')
    await allowed.arrayBuffer()
    assert.notDeepEqual(await snapshot(scenario), before, scenario.name + ' positive control writes once')
  }
  assert.equal(observed.length, 32)
  console.log('PLAN-16 selected write authorization outcomes', JSON.stringify(observed))
})

// ---------------------------------------------------------------- PLAN-17 ประกาศ รูป ปฏิทิน เอกสาร และกรณีพิเศษ

const plan17Png = (color, width = 24, height = 16) => sharp({ create: { width, height, channels: 3, background: color } }).png().toBuffer()
const plan17Pdf = (label) => Buffer.from('%PDF-1.7\nplan17 ' + label + '\n%%EOF\n')

function plan17Announcement(offering, { actor = manager, itemId, revision, title = 'PLAN17', image, type = 'image/png', alt = 'ภาพสมมติ' } = {}) {
  const form = new FormData()
  form.set('title', title)
  form.set('content', 'เนื้อหาสมมติ ' + title)
  form.set('imageAlt', alt)
  form.set('image', new Blob([image], { type }), 'poster.png')
  if (revision !== undefined) form.set('revision', String(revision))
  return fetch(`${baseUrl}/api/v1/courses/${offering}/announcements${itemId ? '/' + itemId : ''}`, {
    method: itemId ? 'PUT' : 'POST', body: form, headers: { Origin: webOrigin, ...sessionHeaders(actor) },
  })
}

async function plan17Created(responsePromise, key) {
  const response = await responsePromise
  assert.equal(response.status, 201)
  return (await response.json())[key]
}

// สองภาคเรียนของรายวิชาเดียวกัน ผู้ดูแลคนเดียวกัน ผู้อ่านคนละกลุ่ม
async function plan17Terms(first, second) {
  const a = await addPlanCourse(first, 1)
  const b = await addPlanCourse(second, 1)
  await asDatabaseOwner(async () => {
    for (const [offering, term] of [[a.offering, '1'], [b.offering, '2']]) {
      await database.query('UPDATE p32.course_offerings SET course_code = $2, term_code = $3 WHERE course_offering_id = $1', [offering, 'P17-' + first, term])
    }
    await database.query('DELETE FROM p32.project_participants WHERE project_id = $1', [b.projects[0]])
    await database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'advisor')", [b.projects[0], otherStudent, otherAdvisor])
  })
  return [a, b]
}

test('TC02 PLAN-17 FR-02.01–03 keeps course content inside its own term, and a new term starts empty', async () => {
  const [a, b] = await plan17Terms(1971, 1972)
  const base = (offering) => `/${offering}`
  const announcementId = await plan17Created(plan17Announcement(a.offering, { image: await plan17Png('#102030') }), 'announcementId')
  const eventId = await plan17Created(courseRequest(base(a.offering) + '/schedule', { method: 'POST', body: { kind: 'event', title: 'เฉพาะเทอม 1', startsOn: '2099-03-02' } }), 'eventId')
  const documentId = await plan17Created(documentRequest('', { offering: a.offering, method: 'POST', body: documentForm('แบบฟอร์มเทอม 1', { category: 'form' }) }), 'documentId')

  const page = async (path, actor) => {
    const response = await courseRequest(path, { actor })
    assert.equal(response.status, 200, path)
    return response.json()
  }
  for (const actor of [manager, otherStudent, otherAdvisor]) {
    assert.deepEqual((await page(base(b.offering) + '/announcements', actor)).announcements, [])
    assert.deepEqual((await page(base(b.offering) + '/schedule?view=all', actor)).events, [])
    assert.deepEqual((await page(base(b.offering) + '/documents', actor)).documents, [])
    assert.deepEqual((await page(base(b.offering) + '/schedule/month?month=2099-03', actor)).days, [])
  }
  const imagePath = `/announcements/${announcementId}/image/1`
  const pdfPath = `/documents/${documentId}/pdf/1`
  // ผู้อ่านของอีกเทอมเปิดของเทอมแรกไม่ได้ ทั้งรายการและ URL ตรง
  for (const actor of [otherStudent, otherAdvisor, otherManager]) {
    for (const path of ['/announcements', '/schedule', '/schedule/month?month=2099-03', '/documents', imagePath, pdfPath]) {
      assert.equal((await courseRequest(base(a.offering) + path, { actor })).status, 404, actor + ' ' + path)
    }
  }
  // รหัสรายการของเทอมแรกใช้ผ่านเส้นทางเทอมที่สองไม่ได้ แม้เป็นผู้ดูแลทั้งสองเทอม
  for (const path of [imagePath, pdfPath]) assert.equal((await courseRequest(base(b.offering) + path)).status, 404, path)
  const crossWrites = [
    () => courseRequest(`${base(b.offering)}/announcements/${announcementId}`, { method: 'PUT', body: { title: 'ข้ามเทอม', content: 'ข้ามเทอม', revision: 1 } }),
    () => courseRequest(`${base(b.offering)}/announcements/${announcementId}/archive`, { method: 'POST', body: { revision: 1 } }),
    () => courseRequest(`${base(b.offering)}/schedule/${eventId}`, { method: 'PUT', body: { kind: 'event', title: 'ข้ามเทอม', startsOn: '2099-03-03', revision: 1 } }),
    () => courseRequest(`${base(b.offering)}/schedule/${eventId}/cancel`, { method: 'POST', body: { revision: 1 } }),
    () => documentRequest('/' + documentId, { offering: b.offering, method: 'PUT', body: documentForm('ข้ามเทอม', { revision: 1 }) }),
    () => documentRequest(`/${documentId}/archive`, { offering: b.offering, method: 'POST', body: JSON.stringify({ revision: 1 }), headers: { 'Content-Type': 'application/json' } }),
  ]
  for (const [index, call] of crossWrites.entries()) assert.equal((await call()).status, 404, 'cross-term write ' + index)
  assert.deepEqual((await page(base(a.offering) + '/announcements', examStudent)).announcements.map(({ title, revision }) => [title, revision]), [['PLAN17', 1]])
  assert.deepEqual((await page(base(a.offering) + '/schedule?view=all', examStudent)).events.map(({ title, revision }) => [title, revision]), [['เฉพาะเทอม 1', 1]])
  assert.deepEqual((await page(base(a.offering) + '/documents', examStudent)).documents.map(({ title, revision }) => [title, revision]), [['แบบฟอร์มเทอม 1', 1]])
})

test('PLAN-17 rejects unusable announcement images and keeps each revision with its own image', async () => {
  const { offering } = await addPlanCourse(1973, 1)
  const png = await plan17Png('#aa0000')
  const jpeg = await sharp(png).jpeg().toBuffer()
  const gif = await sharp(png).gif().toBuffer()
  const webp = await sharp(png).webp().toBuffer()
  const stored = () => asDatabaseOwner(async () => (await database.query(`SELECT
    (SELECT count(*)::int FROM p32.course_announcements WHERE course_offering_id = $1) AS items,
    (SELECT count(*)::int FROM p32.course_announcement_images AS i JOIN p32.course_announcements AS a USING (announcement_id) WHERE a.course_offering_id = $1) AS images`, [offering])).rows[0])
  const refused = [
    ['jpeg bytes declared png', { image: jpeg, type: 'image/png' }, 400],
    ['png bytes declared jpeg', { image: png, type: 'image/jpeg' }, 400],
    ['gif', { image: gif, type: 'image/gif' }, 400],
    ['webp upload', { image: webp, type: 'image/webp' }, 400],
    ['truncated png', { image: png.subarray(0, 40) }, 400],
    ['signature only', { image: Buffer.from('89504e470d0a1a0a', 'hex') }, 400],
    ['over 16 million pixels', { image: await plan17Png('#000000', 4001, 4000) }, 400],
    ['over 3 MiB', { image: Buffer.concat([png, Buffer.alloc(3 * 1024 * 1024)]) }, 413],
    ['alt too long', { image: png, alt: 'ก'.repeat(181) }, 400],
  ]
  for (const [name, options, status] of refused) {
    assert.equal((await plan17Announcement(offering, options)).status, status, name)
  }
  assert.deepEqual(await stored(), { items: 0, images: 0 }, 'refused uploads leave no announcement or image')

  const itemId = await plan17Created(plan17Announcement(offering, { image: png }), 'announcementId')
  const path = `/${offering}/announcements/${itemId}`
  const imageAt = async (revision, actor = examStudent) => {
    const response = await courseRequest(`${path}/image/${revision}`, { actor })
    return response.status === 200 ? readCheckedPrivateFile(response) : response.status
  }
  const first = await imageAt(1)
  const second = await sharp(await plan17Png('#0000aa', 2000, 400)).jpeg().toBuffer()
  assert.equal((await plan17Announcement(offering, { itemId, revision: 1, image: second, type: 'image/jpeg', title: 'รุ่นสอง' })).status, 200)
  assert.equal((await plan17Announcement(offering, { itemId, revision: 1, image: png, title: 'รุ่นเก่า' })).status, 409)
  const replaced = await imageAt(2)
  assert.notDeepEqual(replaced, first)
  assert.equal((await sharp(replaced).metadata()).width, 1600, 'resized inside 1600 px')
  assert.equal(await imageAt(1), 404, 'the previous revision URL no longer serves')
  assert.deepEqual(await stored(), { items: 1, images: 2 }, 'a stale revision stores no extra image')
  assert.equal((await courseRequest(`${path}/archive`, { method: 'POST', body: { revision: 2 } })).status, 200)
  assert.equal(await imageAt(3), 404)
  assert.deepEqual(await imageAt(3, manager), replaced)
  assert.equal(await imageAt(2, manager), 404)

  await asDatabaseOwner(async () => {
    const { rows } = await database.query(`SELECT r.revision, r.action, r.title, r.actor_user_id, i.image_webp, r.recorded_at
      FROM p32.course_announcement_revisions AS r LEFT JOIN p32.course_announcement_images AS i USING (announcement_id, image_id)
      WHERE r.announcement_id = $1 ORDER BY r.revision`, [itemId])
    assert.deepEqual(rows.map((row) => [row.revision, row.action, row.title, row.actor_user_id]),
      [[1, 'publish', 'PLAN17', manager], [2, 'edit', 'รุ่นสอง', manager], [3, 'archive', 'รุ่นสอง', manager]])
    assert.deepEqual(rows.map((row) => Buffer.from(row.image_webp)), [first, replaced, replaced])
    assert.ok(rows.every((row) => row.recorded_at))
  })
})

test('PLAN-17 pages announcements and documents past twenty without gaps', async () => {
  const { offering } = await addPlanCourse(1974, 1)
  for (let index = 0; index < 22; index += 1) {
    assert.equal((await courseRequest(`/${offering}/announcements`, { method: 'POST', body: { title: 'ประกาศ ' + index, content: 'สมมติ' } })).status, 201)
    assert.equal((await documentRequest('', { offering, method: 'POST', body: documentForm('เอกสาร ' + index) })).status, 201)
  }
  for (const [kind, key] of [['announcements', 'announcementId'], ['documents', 'documentId']]) {
    const first = await (await courseRequest(`/${offering}/${kind}`, { actor: examStudent })).json()
    assert.equal(first[kind].length, 20)
    const rest = await (await courseRequest(`/${offering}/${kind}?after=${first.nextCursor}`, { actor: examStudent })).json()
    assert.equal(rest[kind].length, 2)
    assert.equal(rest.nextCursor, null)
    assert.equal(new Set([...first[kind], ...rest[kind]].map((item) => item[key])).size, 22)
    assert.equal((await courseRequest(`/${offering}/${kind}?after=${first.nextCursor}`, { actor: otherStudent })).status, 404)
  }
})

test('PLAN-17 keeps calendar days across month, year and leap boundaries in Bangkok dates without changing report windows', async () => {
  const { offering } = await addPlanCourse(1975, 1)
  const windows = () => asDatabaseOwner(async () => (await database.query(
    'SELECT * FROM p32.report_windows WHERE course_offering_id = $1 ORDER BY round_number', [offering])).rows)
  await asDatabaseOwner(() => database.query(`INSERT INTO p32.report_windows (course_offering_id, round_number, opens_at, closes_at, changed_by)
    VALUES ($1, 1, '2098-01-01T00:00:00+07:00', '2098-02-01T00:00:00+07:00', $2)`, [offering, manager]))
  const before = await windows()
  assert.equal(before.length, 1)
  const path = `/${offering}/schedule`
  const create = (body) => courseRequest(path, { method: 'POST', body })
  const overYear = await plan17Created(create({ kind: 'event', title: 'คร่อมปี', startsOn: '2099-12-30', endsOn: '2100-01-02' }), 'eventId')
  assert.equal((await create({ kind: 'event', title: 'วันอธิกสุรทิน', startsOn: '2096-02-29' })).status, 201)
  assert.equal((await create({ kind: 'event', title: 'ปี 2100 ไม่มี 29 ก.พ.', startsOn: '2100-02-29' })).status, 400)
  const deadline = await plan17Created(create({ kind: 'deadline', title: 'กำหนดส่งรอบ 1', startsOn: '2098-06-30', reportRound: 1 }), 'eventId')

  const month = async (value, day) => {
    const response = await courseRequest(`${path}/month?month=${value}${day ? '&day=' + day : ''}`, { actor: examStudent })
    assert.equal(response.status, 200)
    return response.json()
  }
  assert.deepEqual((await month('2099-12')).days, [{ date: '2099-12-30', count: 1 }, { date: '2099-12-31', count: 1 }])
  assert.deepEqual((await month('2100-01')).days, [{ date: '2100-01-01', count: 1 }, { date: '2100-01-02', count: 1 }])
  assert.deepEqual((await month('2100-01', '2100-01-02')).events.map(({ title }) => title), ['คร่อมปี'])
  assert.deepEqual((await month('2096-02', '2096-02-29')).events.map(({ title }) => title), ['วันอธิกสุรทิน'])

  assert.equal((await courseRequest(`${path}/${deadline}`, { method: 'PUT', body: { kind: 'deadline', title: 'เลื่อน', startsOn: '2098-07-01', revision: 1 } })).status, 200)
  assert.equal((await courseRequest(`${path}/${deadline}/cancel`, { method: 'POST', body: { revision: 2 } })).status, 200)
  assert.equal((await courseRequest(`${path}/${overYear}/cancel`, { method: 'POST', body: { revision: 1 } })).status, 200)
  assert.deepEqual(await month('2100-01', '2100-01-01'), { days: [], events: [], nextCursor: null }, 'cancelled events leave the calendar')
  const reader = await (await courseRequest(path, { actor: examStudent })).json()
  assert.deepEqual(reader.events.map(({ title }) => title), ['วันอธิกสุรทิน'])
  assert.deepEqual(await windows(), before, 'calendar writes never change the report acceptance windows')

  // วันนี้ยึดเวลาไทย แม้ connection ตั้งเขตเวลาที่ต่างกันคนละวัน
  const bangkokDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date())
  try {
    for (const zone of ['Pacific/Kiritimati', 'Etc/GMT+12']) {
      await database.exec(`SET TIME ZONE '${zone}'`)
      const expected = bangkokDate()
      assert.equal((await (await courseRequest(path, { actor: examStudent })).json()).today, expected, zone)
    }
  } finally {
    await database.exec('RESET TIME ZONE')
  }
})

test('PLAN-17 serves each course document category with its exact current bytes', async () => {
  const { offering } = await addPlanCourse(1976, 1)
  for (const category of ['guide', 'regulation', 'form']) {
    const bytes = plan17Pdf('first ' + category)
    const documentId = await plan17Created(documentRequest('', { offering, method: 'POST', body: documentForm('ชื่อ ' + category, { category, content: bytes }) }), 'documentId')
    const next = plan17Pdf('second ' + category)
    assert.equal((await documentRequest('/' + documentId, { offering, method: 'PUT', body: documentForm('ใหม่ ' + category, { category, content: next, revision: 1 }) })).status, 200)
    const response = await documentRequest(`/${documentId}/pdf/2`, { offering, actor: examStudent })
    assert.equal(response.headers.get('content-type'), 'application/pdf')
    assert.match(response.headers.get('content-disposition'), /^attachment; filename="?course-document\.pdf"?$/)
    assert.deepEqual(await readCheckedPrivateFile(response), next)
    for (const actor of [examStudent, advisor, manager]) {
      assert.equal((await documentRequest(`/${documentId}/pdf/1`, { offering, actor })).status, 404, 'old revision stays closed')
    }
    const stored = await asDatabaseOwner(async () => (await database.query(
      'SELECT revision, title, pdf, actor_user_id FROM p32.course_document_revisions WHERE document_id = $1 ORDER BY revision', [documentId])).rows)
    assert.deepEqual(stored.map((row) => [row.revision, row.title, Buffer.from(row.pdf), row.actor_user_id]),
      [[1, 'ชื่อ ' + category, bytes, manager], [2, 'ใหม่ ' + category, next, manager]])
  }
})

const plan17Cases = '/api/v1/special-cases'
const plan17CaseFields = (caseId, kind = 'other', extra = {}) => ({ caseId, kind, reason: 'เหตุผลสมมติ ' + kind, pdf: plan17Pdf('case ' + caseId), ...extra })
const plan17Decision = (extra = {}) => ({ outcome: 'approved', authority: 'ผู้มีอำนาจสมมติ', note: 'ตามเอกสารสมมติ', pdf: plan17Pdf('decision'), ...extra })
function plan17Recorder(project, username, actor = manager) {
  return fetch(`${baseUrl}${plan17Cases}/projects/${project}/recorder`, {
    method: 'PUT', headers: { Origin: webOrigin, ...sessionHeaders(actor), 'Content-Type': 'application/json' },
    body: JSON.stringify({ username }),
  })
}

// FR-14.05–14.06: ผู้รับมอบต้องเป็นกรรมการสอบของโครงงาน จึงตั้งกำหนดสอบที่มีบัญชีเหล่านี้ก่อน
async function plan17Examiners(project, chair, member) {
  const request = await prepareEligibleExam(project, 'PLAN-17 examiners')
  const committee = JSON.parse(plan16Committee(chair))
  if (member) committee[1].username = member
  const { rows: [{ outcome }] } = await database.query(
    "SELECT p32.save_exam_schedule($1, $2, 0, DATE '2027-01-20', TIME '09:00', 'ห้องสอบสมมติ', $3::jsonb, $4) AS outcome",
    [manager, request, JSON.stringify(committee), pdf])
  assert.equal(outcome, 'saved')
  return request
}

test('PLAN-17 FR-14.01–02 keeps five case kinds, their files and authors apart per project without changing project data', async () => {
  const { projects: [first, second] } = await addPlanCourse(1977, 2)
  await plan17Examiners(first, examiner)
  await asDatabaseOwner(() => database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'advisor')", [first, otherAdvisor]))
  const projectData = () => asDatabaseOwner(async () => (await database.query(
    `SELECT to_jsonb(p) AS project, (SELECT jsonb_agg(to_jsonb(m) ORDER BY m.user_id) FROM p32.project_participants AS m WHERE m.project_id = p.project_id) AS members
     FROM p32.projects AS p WHERE p.project_id = ANY($1::uuid[]) ORDER BY p.project_id`, [[first, second]])).rows)
  const before = await projectData()
  assert.equal((await plan17Recorder(first, examiner)).status, 204)
  const path = (project) => `${plan17Cases}/projects/${project}`
  const count = () => asDatabaseOwner(async () => (await database.query(
    'SELECT count(*)::int AS n FROM p32.special_cases WHERE project_id = ANY($1::uuid[])', [[first, second]])).rows[0].n)

  const missing = (key) => { const fields = plan17CaseFields(id(197701)); delete fields[key]; return fields }
  for (const [name, fields, status] of [
    ['no reason', missing('reason'), 400], ['no file', missing('pdf'), 400], ['no kind', missing('kind'), 400],
    ['blank reason', plan17CaseFields(id(197701), 'other', { reason: '   ' }), 400],
    ['long reason', plan17CaseFields(id(197701), 'other', { reason: 'ก'.repeat(2001) }), 400],
    ['bad id', plan17CaseFields('not-a-uuid'), 400],
    ['extra field', plan17CaseFields(id(197701), 'other', { projectId: second }), 400],
    ['not a pdf', plan17CaseFields(id(197701), 'other', { pdf: Buffer.from('plain text file') }), 400],
    ['over 5 MiB', plan17CaseFields(id(197701), 'other', { pdf: Buffer.concat([pdf, Buffer.alloc(5 * 1024 * 1024)]) }), 413],
  ]) {
    assert.equal((await examCall(path(first), examiner, { fields })).status, status, name)
  }
  assert.equal(await count(), 0)

  const kinds = ['withdrawal', 'incomplete', 'member_change', 'topic_change', 'other']
  for (const [index, kind] of kinds.entries()) {
    assert.equal((await examCall(path(first), examiner, { fields: plan17CaseFields(id(197710 + index), kind) })).status, 201)
  }
  assert.equal((await examCall(path(second), manager, { fields: plan17CaseFields(id(197720), 'topic_change') })).status, 201)
  // รหัสกรณีของอีกโครงงานใช้ซ้ำไม่ได้ และผู้บันทึกของโครงงานแรกเปิดโครงงานที่สองไม่ได้
  assert.equal((await examCall(path(second), manager, { fields: plan17CaseFields(id(197710), 'withdrawal') })).status, 409)
  assert.equal((await examCall(path(second), examiner)).status, 404)
  for (const kind of ['case', 'decision']) assert.equal((await examCall(`${plan17Cases}/${id(197720)}/pdf/${kind}`, examiner)).status, 404)
  assert.equal((await examCall(`${plan17Cases}/${id(197720)}/decision`, examiner, { fields: plan17Decision() })).status, 404)

  const decide = (index, actor, extra) => examCall(`${plan17Cases}/${id(197710 + index)}/decision`, actor, { fields: plan17Decision(extra) })
  for (const [name, extra] of [['bad outcome', { outcome: 'maybe' }], ['blank authority', { authority: ' ' }], ['blank note', { note: ' ' }], ['not a pdf', { pdf: Buffer.from('plain text file') }]]) {
    assert.equal((await decide(0, examiner, extra)).status, 400, name)
  }
  assert.equal((await decide(0, examiner, { pdf: plan17Pdf('withdrawal result') })).status, 204)
  assert.equal((await decide(2, examiner, {})).status, 204)

  // เปลี่ยนผู้บันทึก: คนเดิมหมดสิทธิ์ คนใหม่บันทึกต่อได้ ชื่อผู้ทำรายการเดิมคงอยู่
  assert.equal((await plan17Recorder(first, otherAdvisor)).status, 204)
  assert.equal((await examCall(path(first), examiner)).status, 404)
  assert.equal((await decide(3, examiner)).status, 404)
  assert.equal((await examCall(`${plan17Cases}/${id(197710)}/pdf/case`, examiner)).status, 404)
  assert.equal((await decide(3, otherAdvisor, { outcome: 'declined' })).status, 204)
  assert.equal((await decide(3, manager)).status, 409)
  const page = await (await examCall(path(first), otherAdvisor)).json()
  assert.deepEqual(page.cases.map((item) => [item.caseId, item.kind, item.reason, item.decision?.outcome ?? null]), [
    [id(197710), 'withdrawal', 'เหตุผลสมมติ withdrawal', 'approved'],
    [id(197711), 'incomplete', 'เหตุผลสมมติ incomplete', null],
    [id(197712), 'member_change', 'เหตุผลสมมติ member_change', 'approved'],
    [id(197713), 'topic_change', 'เหตุผลสมมติ topic_change', 'declined'],
    [id(197714), 'other', 'เหตุผลสมมติ other', null],
  ])
  assert.equal(page.recorder, null, 'only the course manager sees the delegate name')
  assert.deepEqual([page.cases[0].recordedBy, page.cases[0].decision.recordedBy, page.cases[3].decision.recordedBy], [examiner, examiner, otherAdvisor])
  for (const [suffix, kind, expected] of [
    [197710, 'case', plan17Pdf('case ' + id(197710))], [197710, 'decision', plan17Pdf('withdrawal result')], [197720, 'case', plan17Pdf('case ' + id(197720))],
  ]) {
    const response = await examCall(`${plan17Cases}/${id(suffix)}/pdf/${kind}`, manager)
    assert.match(response.headers.get('content-disposition'), /^attachment; filename="?special-case-(case|decision)\.pdf"?$/)
    assert.deepEqual(await readCheckedPrivateFile(response), expected)
  }
  assert.deepEqual((await (await examCall(path(second), manager)).json()).cases.map((item) => item.caseId), [id(197720)])
  assert.deepEqual(await projectData(), before, 'approved cases do not change the project, members or advisor')
  const history = await asDatabaseOwner(async () => (await database.query(
    'SELECT user_id, assigned_by, assigned_at FROM p32.special_case_delegations WHERE project_id = $1 ORDER BY event_id', [first])).rows)
  assert.deepEqual(history.map((row) => [row.user_id, row.assigned_by]), [[examiner, manager], [otherAdvisor, manager]])
  assert.ok(history.every((row) => row.assigned_at))
  assert.equal((await plan17Recorder(first, null)).status, 204)
})

test('PLAN-17 rechecks course content and special case routes after revocation with sessions that were already open', async () => {
  const { offering, projects: [project] } = await addPlanCourse(1978, 1)
  const course = `/api/v1/courses/${offering}`
  const png = await plan17Png('#224466')
  const itemId = await plan17Created(plan17Announcement(offering, { image: png, title: 'รายการแก้' }), 'announcementId')
  const archiveItemId = await plan17Created(plan17Announcement(offering, { image: png, title: 'รายการเก็บ' }), 'announcementId')
  const eventBody = { kind: 'event', title: 'กิจกรรม', startsOn: '2099-04-04' }
  const eventId = await plan17Created(courseRequest(`/${offering}/schedule`, { method: 'POST', body: eventBody }), 'eventId')
  const cancelEventId = await plan17Created(courseRequest(`/${offering}/schedule`, { method: 'POST', body: eventBody }), 'eventId')
  await plan17Examiners(project, examiner, otherExaminer)
  const documentId = await plan17Created(documentRequest('', { offering, method: 'POST', body: documentForm('เอกสารแก้') }), 'documentId')
  const archiveDocumentId = await plan17Created(documentRequest('', { offering, method: 'POST', body: documentForm('เอกสารเก็บ') }), 'documentId')
  assert.equal((await plan17Recorder(project, examiner)).status, 204)
  const caseId = id(197801)
  assert.equal((await examCall(`${plan17Cases}/projects/${project}`, examiner, { fields: plan17CaseFields(caseId) })).status, 201)

  const send = (method, path, actor, body) => fetch(baseUrl + path, {
    method, body: body instanceof FormData ? body : body && JSON.stringify(body),
    headers: { Origin: webOrigin, ...sessionHeaders(actor), ...(body && !(body instanceof FormData) && { 'Content-Type': 'application/json' }) },
  })
  const reads = (actor) => [
    ['GET announcements', () => send('GET', course + '/announcements', actor)],
    ['GET image', () => send('GET', `${course}/announcements/${itemId}/image/1`, actor)],
    ['GET schedule', () => send('GET', course + '/schedule', actor)],
    ['GET month', () => send('GET', course + '/schedule/month?month=2099-04', actor)],
    ['GET documents', () => send('GET', course + '/documents', actor)],
    ['GET document pdf', () => send('GET', `${course}/documents/${documentId}/pdf/1`, actor)],
  ]
  const managerWrites = [
    ['POST announcement', () => send('POST', course + '/announcements', manager, { title: 'ใหม่', content: 'ใหม่' }), 201],
    ['POST announcement image', () => plan17Announcement(offering, { image: png, title: 'ใหม่พร้อมรูป' }), 201],
    ['PUT announcement image', () => plan17Announcement(offering, { itemId, revision: 1, image: png, title: 'แก้' }), 200],
    ['POST announcement archive', () => send('POST', `${course}/announcements/${archiveItemId}/archive`, manager, { revision: 1 }), 200],
    ['POST event', () => send('POST', course + '/schedule', manager, eventBody), 201],
    ['PUT event', () => send('PUT', `${course}/schedule/${eventId}`, manager, { ...eventBody, title: 'แก้', revision: 1 }), 200],
    ['POST event cancel', () => send('POST', `${course}/schedule/${cancelEventId}/cancel`, manager, { revision: 1 }), 200],
    ['POST document', () => send('POST', course + '/documents', manager, documentForm('ใหม่')), 201],
    ['PUT document', () => send('PUT', `${course}/documents/${documentId}`, manager, documentForm('แก้', { revision: 1 })), 200],
    ['POST document archive', () => send('POST', `${course}/documents/${archiveDocumentId}/archive`, manager, { revision: 1 }), 200],
    ['PUT recorder', () => plan17Recorder(project, otherExaminer), 204],
  ]
  const caseReads = (actor) => [
    ['GET case list', () => examCall(`${plan17Cases}/projects/${project}`, actor)],
    ['GET case pdf', () => examCall(`${plan17Cases}/${caseId}/pdf/case`, actor)],
  ]
  const recorderWrites = [
    ['POST case', () => examCall(`${plan17Cases}/projects/${project}`, examiner, { fields: plan17CaseFields(id(197802)) }), 201],
    ['POST decision', () => examCall(`${plan17Cases}/${caseId}/decision`, examiner, { fields: plan17Decision() }), 204],
  ]
  const state = () => asDatabaseOwner(async () => {
    const result = {}
    for (const table of ['course_announcements', 'course_announcement_revisions', 'course_announcement_images', 'course_schedule_events',
      'course_schedule_revisions', 'course_documents', 'course_document_revisions', 'special_cases', 'special_case_decisions', 'special_case_delegations']) {
      result[table] = (await database.query(`SELECT count(*)::int AS n, md5(string_agg(md5(t::text), '' ORDER BY md5(t::text))) AS hash FROM p32.${table} AS t`)).rows[0]
    }
    return result
  })
  const actors = {
    manager: { userId: manager, role: 'course_manager', assignment: ['course_manager_assignments', 'course_offering_id = $1 AND user_id = $2', [offering, manager]],
      calls: [...reads(manager), ...caseReads(manager), ...managerWrites] },
    student: { userId: examStudent, role: 'student', assignment: ['project_participants', 'project_id = $1 AND user_id = $2', [project, examStudent]],
      calls: reads(examStudent) },
    advisor: { userId: advisor, role: 'advisor', assignment: ['project_participants', 'project_id = $1 AND user_id = $2', [project, advisor]],
      calls: reads(advisor) },
    recorder: { userId: examiner, role: 'examiner', calls: [...caseReads(examiner), ...recorderWrites] },
  }

  for (const [name, actor] of Object.entries(actors)) {
    for (const [label, call] of actor.calls.filter(([label]) => label.startsWith('GET '))) {
      const response = await call()
      assert.equal(response.status, 200, `${name} ${label} before revocation`)
      await response.arrayBuffer()
    }
  }
  const outcomes = []
  const baseline = await state()
  const denied = async (name, actor, label, statuses) => {
    const observed = []
    for (const [call, run] of actor.calls) {
      const response = await run()
      await response.arrayBuffer()
      assert.ok(statuses.includes(response.status), `${name} ${label} ${call}: ${response.status}`)
      observed.push(response.status)
    }
    outcomes.push([name, label, [...new Set(observed)].sort().join('/'), observed.length])
  }
  const restoreRows = async (table, rows) => {
    for (const row of rows) {
      const columns = Object.keys(row)
      await database.query(`INSERT INTO p32.${table} (${columns.map((column) => '"' + column + '"').join(',')}) VALUES (${columns.map((_, i) => '$' + (i + 1)).join(',')})`, Object.values(row))
    }
  }
  const whileRemoved = async (table, where, values, run) => {
    const rows = await asDatabaseOwner(async () => (await database.query(`DELETE FROM p32.${table} WHERE ${where} RETURNING *`, values)).rows)
    assert.ok(rows.length > 0, `removes a real ${table} row`)
    try { await run() } finally { await asDatabaseOwner(() => restoreRows(table, rows)) }
  }

  for (const [name, actor] of Object.entries(actors)) {
    // บทบาทเดียวของบัญชีถูกถอน: ด่านบทบาทตอบ 403 ส่วนข้อมูลรายวิชาที่คิดจากบทบาทตอบ 404
    await whileRemoved('user_roles', 'user_id = $1 AND role_code = $2', [actor.userId, actor.role], () => denied(name, actor, 'role removed', [403, 404]))
    if (name === 'recorder') {
      // FR-14.06: คืนบทบาทแล้วการมอบหมายที่สิ้นสุดไม่กลับมาเอง
      await denied(name, actor, 'role restored without a new delegation', [404])
      assert.equal((await plan17Recorder(project, examiner)).status, 204)
    }
    await asDatabaseOwner(() => database.query('UPDATE p32.users SET is_active = FALSE WHERE user_id = $1', [actor.userId]))
    try { await denied(name, actor, 'account inactive', [401]) } finally {
      await asDatabaseOwner(() => database.query('UPDATE p32.users SET is_active = TRUE WHERE user_id = $1', [actor.userId]))
    }
    if (actor.assignment) {
      // ผู้ดูแลที่ถูกถอนรายวิชา เส้นทางกรณีพิเศษของโครงงานในรายวิชานั้นตอบ 404 เช่นกัน
      await whileRemoved(...actor.assignment, () => denied(name, actor, 'assignment removed', [404]))
    } else {
      assert.equal((await plan17Recorder(project, null)).status, 204)
      try {
        const listed = await (await examCall(`${plan17Cases}/projects`, examiner)).json()
        assert.ok(!listed.projects.some((item) => item.projectId === project), 'the queue answers 200 without the revoked project')
        const afterRevocation = await state()
        await denied(name, actor, 'delegation removed', [404])
        assert.deepEqual(await state(), afterRevocation)
      } finally { assert.equal((await plan17Recorder(project, examiner)).status, 204) }
    }
    const saved = await asDatabaseOwner(async () => (await database.query(
      'SELECT session_id, expires_at FROM p32.auth_sessions WHERE user_id = $1 AND revoked_at IS NULL', [actor.userId])).rows)
    assert.ok(saved.length > 0)
    await asDatabaseOwner(() => database.query("UPDATE p32.auth_sessions SET expires_at = created_at + interval '1 millisecond' WHERE user_id = $1", [actor.userId]))
    try { await denied(name, actor, 'session expired', [401]) } finally {
      await asDatabaseOwner(async () => { for (const row of saved) await database.query(
        'UPDATE p32.auth_sessions SET expires_at = $2 WHERE session_id = $1', [row.session_id, row.expires_at]) })
    }
  }

  // ผู้ดูแลระบบเทคนิคไม่มีสิทธิ์ข้อมูลรายวิชาหรือกรณีพิเศษ และคำขอที่ไม่มี session ถูกปฏิเสธ
  const technical = id(197899)
  const password = randomBytes(24).toString('hex')
  const passwordHash = await hashPassword(password)
  await asDatabaseOwner(async () => {
    await database.query(`INSERT INTO p32.users (user_id, username, email, display_name, password_hash, is_active, email_verified_at)
      VALUES ($1, $2, $3, $2, $4, TRUE, now())`, [technical, technical, technical + '@example.test', passwordHash])
    await database.query("INSERT INTO p32.user_roles (user_id, role_code, assigned_by) VALUES ($1, 'system_admin', $1)", [technical])
  })
  await signIn(technical, password, sessionHeaders(manager).Cookie.split('=')[0])
  await denied('system_admin', { calls: [...reads(technical), ...caseReads(technical)] }, 'no relationship', [403, 404])
  await denied('anonymous', { calls: [...reads(null), ...caseReads(null)] }, 'no session', [401])

  const afterDenials = await state()
  for (const table of Object.keys(baseline)) {
    // การถอนและคืนผู้บันทึกเพิ่มประวัติการมอบหมายตามที่ควร
    if (table !== 'special_case_delegations') assert.deepEqual(afterDenials[table], baseline[table], 'denied requests change nothing: ' + table)
  }
  // คืนสิทธิ์แล้ว คำขอเดิมทุกรายการสำเร็จจริง (ผู้บันทึกทำก่อน เพราะ PUT recorder จะเปลี่ยนผู้บันทึก)
  for (const [label, call, status] of [...recorderWrites, ...managerWrites]) {
    const response = await call()
    assert.equal(response.status, status, label + ' after restoring the same session')
    await response.arrayBuffer()
  }
  console.log('PLAN-17 authorization outcomes', JSON.stringify(outcomes))
})

test('PLAN-17 native orders concurrent course content and special case writes across connections', { skip: needsNativePostgres }, async () => {
  const { offering, projects: [project] } = await addPlanCourse(1979, 1)
  await plan17Examiners(project, examiner, otherExaminer)
  const itemId = await plan17Created(courseRequest(`/${offering}/announcements`, { method: 'POST', body: { title: 'แข่ง', content: 'แข่ง' } }), 'announcementId')
  const eventId = await plan17Created(courseRequest(`/${offering}/schedule`, { method: 'POST', body: { kind: 'event', title: 'แข่ง', startsOn: '2099-05-05' } }), 'eventId')
  const documentId = await plan17Created(documentRequest('', { offering, method: 'POST', body: documentForm('แข่ง') }), 'documentId')
  const evidence = plan17Pdf('native')

  const announce = (client, revision, action) => outcomeOf(client, 'SELECT outcome FROM p32.write_course_announcement_image($1, $2, $3, $4, $5, $6, $6, NULL, NULL, FALSE)',
    [manager, offering, itemId, revision, action, action === 'archive' ? null : 'แก้พร้อมกัน'])
  const schedule = (client, revision, action) => outcomeOf(client, 'SELECT outcome FROM p32.write_course_schedule($1, $2, $3, $4, $5, $6, $7, NULL, $8, NULL, NULL, FALSE)',
    [manager, offering, eventId, revision, action, ...(action === 'cancel' ? [null, null, null] : ['event', 'แก้', '2099-05-06'])])
  const roundDeadline = (client) => outcomeOf(client, "SELECT outcome FROM p32.write_course_schedule($1, $2, NULL, NULL, 'create', 'deadline', 'รอบ 2', NULL, '2099-07-01', NULL, 2::smallint, TRUE)",
    [manager, offering])
  const replace = (client, revision) => outcomeOf(client, "SELECT outcome FROM p32.write_course_document($1, $2, $3, $4, 'replace', 'แก้', 'guide', $5)",
    [manager, offering, documentId, revision, evidence])
  const archive = (client, revision) => outcomeOf(client, "SELECT outcome FROM p32.write_course_document($1, $2, $3, $4, 'archive', NULL, NULL, NULL)",
    [manager, offering, documentId, revision])
  const recorder = (client, user) => outcomeOf(client, 'SELECT p32.set_special_case_recorder($1, $2, $3) AS outcome', [manager, project, user])
  const createCase = (client, actor, caseId) => outcomeOf(client, "SELECT p32.create_special_case($1, $2, $3, 'other', 'แข่ง', $4) AS outcome",
    [actor, project, caseId, evidence])
  const decide = (client, actor, caseId) => outcomeOf(client, "SELECT p32.record_special_case_decision($1, $2, 'approved', 'ผู้อนุมัติ', 'ผล', $3, NULL, NULL) AS outcome",
    [actor, caseId, evidence])

  await withAppConnections(2, async (one, two) => {
    for (const client of [one, two]) assert.equal((await client.query('SELECT current_user AS role')).rows[0].role, 'p32_app')
    const observed = {}
    const ordered = async (name, first, second) => {
      await one.query('BEGIN')
      const early = await first(one)
      const pending = second(two)
      await assertBlocked(two, pending)
      await one.query('COMMIT')
      observed[name] = [early, await pending]
    }
    await ordered('announcement edit then edit', (c) => announce(c, 1, 'edit'), (c) => announce(c, 1, 'edit'))
    await ordered('announcement archive then edit', (c) => announce(c, 2, 'archive'), (c) => announce(c, 2, 'edit'))
    await ordered('schedule edit then cancel', (c) => schedule(c, 1, 'edit'), (c) => schedule(c, 1, 'cancel'))
    await ordered('round deadline twice', roundDeadline, roundDeadline)
    await ordered('document replace then replace', (c) => replace(c, 1), (c) => replace(c, 1))
    await ordered('document archive then replace', (c) => archive(c, 2), (c) => replace(c, 2))
    assert.equal(await recorder(one, examiner), 'saved')
    await ordered('same case twice', (c) => createCase(c, examiner, id(197901)), (c) => createCase(c, examiner, id(197901)))
    await ordered('decision twice', (c) => decide(c, examiner, id(197901)), (c) => decide(c, manager, id(197901)))
    assert.equal(await createCase(one, manager, id(197902)), 'saved')
    await ordered('recorder replaced before decision', (c) => recorder(c, otherExaminer), (c) => decide(c, examiner, id(197902)))
    assert.deepEqual(observed, {
      'announcement edit then edit': ['saved', 'conflict'],
      'announcement archive then edit': ['saved', 'conflict'],
      'schedule edit then cancel': ['saved', 'conflict'],
      'round deadline twice': ['saved', 'round_deadline_exists'],
      'document replace then replace': ['saved', 'conflict'],
      'document archive then replace': ['saved', 'conflict'],
      'same case twice': ['saved', 'replayed'],
      'decision twice': ['saved', 'conflict'],
      'recorder replaced before decision': ['saved', 'not_found'],
    })
  })
  await asDatabaseOwner(async () => {
    const { rows: [counts] } = await database.query(`SELECT
      (SELECT count(*)::int FROM p32.course_announcement_revisions WHERE announcement_id = $1) AS announcements,
      (SELECT count(*)::int FROM p32.course_schedule_revisions WHERE event_id = $2) AS schedule,
      (SELECT count(*)::int FROM p32.course_document_revisions WHERE document_id = $3) AS documents,
      (SELECT count(*)::int FROM p32.special_case_decisions AS d JOIN p32.special_cases AS c USING (case_id) WHERE c.project_id = $4) AS decisions`,
    [itemId, eventId, documentId, project])
    assert.deepEqual(counts, { announcements: 3, schedule: 2, documents: 2, decisions: 1 })
  })
})

// อีเมลเข้าคิวใน transaction เดียวกับงานหลัก จึงต้องล็อกโครงงานก่อนคำขอเหมือนการประเมินของที่ปรึกษา มิฉะนั้นสองงานรอกันเองแล้วงานหนึ่งล้ม
test('CFR-09.08 native queues a decision email without deadlocking the advisor assessment of the same request', { skip: needsNativePostgres }, async () => {
  const { projects: [project] } = await addPlanCourse(1985, 1)
  const request = await asDatabaseOwner(async () => {
    await database.query('INSERT INTO p32.notification_settings (user_id, email_enabled) VALUES ($1, TRUE) ON CONFLICT (user_id) DO UPDATE SET email_enabled = TRUE', [examStudent])
    return (await database.query(`INSERT INTO p32.continuation_requests (project_id, version_number, title, submitted_by, form_pdf)
      VALUES ($1, 1, 'พร้อมกัน', $2, $3) RETURNING request_id`, [project, examStudent, pdf])).rows[0].request_id
  })
  try {
    await withAppConnections(2, async (one, two) => {
      // เปิดจังหวะที่ฝั่งที่ปรึกษาล็อกโครงงานแล้วแต่ยังไม่ถึงคำขอ ซึ่งในฟังก์ชันจริงสั้นมาก
      await one.query('RESET ROLE')
      await one.query('BEGIN')
      await one.query('SELECT 1 FROM p32.projects WHERE project_id = $1 FOR UPDATE', [project])
      const decided = outcomeOf(two, "SELECT p32.record_continuation_decision($1, $2, 'changes_requested', 'แก้', $3) AS outcome", [manager, request, pdf])
      await assertBlocked(two, decided)
      const assessed = await outcomeOf(one, 'SELECT p32.record_continuation_assessment($1, $2, 0, 70, TRUE, TRUE, TRUE, $3) AS outcome', [advisor, request, pdf])
      await one.query('COMMIT')
      assert.deepEqual([assessed, await decided], ['saved', 'saved'])
    })
    const { rows } = await asDatabaseOwner(() => database.query(
      'SELECT user_id, event_key FROM p32.email_deliveries WHERE project_id = $1', [project]))
    assert.deepEqual(rows, [{ user_id: examStudent, event_key: `continuation:${request}:decided` }])
  } finally {
    await asDatabaseOwner(() => database.query('DELETE FROM p32.notification_settings WHERE user_id = $1', [examStudent]))
  }
})

test('FR-14.06 native orders a delegation against the removal of the same person across connections', { skip: needsNativePostgres }, async () => {
  const { projects: [advised, examined] } = await addPlanCourse(1980, 2)
  const request = await plan17Examiners(examined, examiner)
  const recorder = (client, project, user) => outcomeOf(client, 'SELECT p32.set_special_case_recorder($1, $2, $3) AS outcome', [manager, project, user])
  const schedule = (client, expected, chair) => outcomeOf(client,
    "SELECT p32.save_exam_schedule($1, $2, $3, DATE '2027-01-21', TIME '09:00', 'ห้องสอบสมมติ', $4::jsonb, $5) AS outcome",
    [manager, request, expected, plan16Committee(chair), pdf])
  const holders = (project) => asDatabaseOwner(async () => (await database.query(
    'SELECT user_id FROM p32.special_case_delegations WHERE project_id = $1 ORDER BY event_id', [project])).rows.map((row) => row.user_id))

  await withAppConnections(2, async (one, two) => {
    const ordered = async (first, second) => {
      await one.query('BEGIN')
      const early = await first()
      const pending = second()
      await assertBlocked(two, pending)
      await one.query('COMMIT')
      return [early, await pending]
    }
    assert.deepEqual(await ordered(() => recorder(one, examined, examiner), () => schedule(two, 1, otherExaminer)), ['saved', 'saved'])
    assert.deepEqual(await holders(examined), [examiner, null], 'the later removal sees the delegation')
    assert.equal(await recorder(one, examined, otherExaminer), 'saved')
    // คนที่กำลังถูกถอนเป็นผู้รับมอบอยู่ และผู้ดูแลมอบซ้ำพร้อมกัน ต้องไม่รอกันเป็นวง
    assert.deepEqual(await ordered(() => schedule(one, 2, examiner), () => recorder(two, examined, otherExaminer)), ['saved', 'invalid'])
    assert.deepEqual(await holders(examined), [examiner, null, otherExaminer, null])

    // ถอนที่ปรึกษาด้วยสิทธิ์เจ้าของฐาน เพราะแอปยังไม่มีเส้นทางถอนที่ปรึกษา
    const remove = async (client) => {
      await client.query('RESET ROLE')
      await client.query("DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2 AND relationship = 'advisor'", [advised, advisor])
      return 'removed'
    }
    assert.deepEqual(await ordered(() => recorder(one, advised, advisor), () => remove(two)), ['saved', 'removed'])
    assert.deepEqual(await holders(advised), [advisor, null])
  })
})

// สองแท็บหรือผู้ดูแลสองคนยืนยันพร้อมกันต้องได้โครงงานเดียว และการถอนคนต้องเรียงกับการมอบหมายที่ทำอยู่
test('FR-01.03 native orders the same pack, person links and removals across connections', { skip: needsNativePostgres }, async () => {
  const { offering } = await addPlanCourse(1990, 1)
  const [{ academic_year: year, term_code: term }] = await asDatabaseOwner(async () =>
    (await database.query('SELECT academic_year, term_code FROM p32.course_offerings WHERE course_offering_id = $1', [offering])).rows)
  const pack = (batchId, version, advisorRef) => ({
    ...readImportPack({
      schema_version: '1.0', interface_id: 'IF02', source_system: 'P31', target_system: 'P32', batch_id: batchId, exported_at: '2026-12-25T00:00:00Z',
      period: { academic_year_id: `AY${year}`, term_id: term }, attachments: [],
      records: [{ source_record_id: 'NATIVE-R', source_record_version: version, data: {
        approved_project_id: 'NATIVE-P', approval_status: 'approved', proposal_version: version, member_refs: ['NATIVE-S'], advisor_ref: advisorRef } }],
    }, 'IF02'), courseOfferingId: offering, managers: {},
  })
  const rows = (sql, values) => asDatabaseOwner(async () => (await database.query(sql, values)).rows)
  await withAppConnections(2, async (one, two) => {
    const [first, second] = [one, two].map(createDataImportRepository)
    const ordered = async (early, late) => {
      await one.query('BEGIN')
      const done = await early()
      const pending = late()
      await assertBlocked(two, pending)
      await one.query('COMMIT')
      return [done, await pending]
    }
    const original = pack('NATIVE-1', 1, 'NATIVE-T1')
    const { fingerprint } = await first.preview(manager, original)
    const [saved, replayed] = await ordered(() => first.confirm(manager, original, fingerprint), () => second.confirm(manager, original, fingerprint))
    assert.deepEqual([saved.outcome, replayed.outcome, replayed.receiptId], ['saved', 'replayed', saved.receiptId])
    const [source] = await rows("SELECT project_id FROM p32.project_sources WHERE project_ref = 'NATIVE-P'")
    assert.equal((await rows("SELECT 1 FROM p32.projects WHERE group_label LIKE 'NATIVE-P%'")).length, 1)

    // จับคู่รหัสเดียวกันพร้อมกัน คนแรกได้ คนที่สองถูกปฏิเสธ
    const person = async (ref) => (await rows('SELECT person_ref_id FROM p32.person_refs WHERE ref = $1', [ref]))[0].person_ref_id
    const [advisorRef, studentRef] = [await person('NATIVE-T1'), await person('NATIVE-S')]
    assert.deepEqual(await ordered(() => first.linkPerson(manager, 'course_manager', advisorRef, advisor, null),
      () => second.linkPerson(manager, 'course_manager', advisorRef, otherAdvisor, null)), ['saved', 'locked'])
    assert.equal(await first.linkPerson(manager, 'course_manager', studentRef, examStudent, null), 'saved')

    // รุ่นใหม่ที่เปลี่ยนที่ปรึกษา รอการมอบหมายกรณีพิเศษที่ทำอยู่ แล้วสิ้นสุดการมอบหมายนั้น (FR-14.06)
    const next = pack('NATIVE-2', 2, 'NATIVE-T2')
    const checked = await first.preview(manager, next)
    const [delegated, updated] = await ordered(
      () => outcomeOf(one, 'SELECT p32.set_special_case_recorder($1, $2, $3) AS outcome', [manager, source.project_id, advisor]),
      () => second.confirm(manager, next, checked.fingerprint))
    assert.deepEqual([delegated, updated.outcome], ['saved', 'saved'])
    assert.deepEqual((await rows('SELECT user_id FROM p32.special_case_delegations WHERE project_id = $1 ORDER BY event_id', [source.project_id])).map((row) => row.user_id), [advisor, null])
    assert.deepEqual(await rows('SELECT user_id, relationship FROM p32.project_participants WHERE project_id = $1', [source.project_id]), [{ user_id: examStudent, relationship: 'student' }])

    // รุ่นเดียวกันจากสองแพ็กที่ตรวจไว้พร้อมกัน แพ็กหลังต้องตรวจใหม่
    const [a, b] = [pack('NATIVE-3', 3, 'NATIVE-T3'), pack('NATIVE-4', 3, 'NATIVE-T3')]
    const [left, right] = [await first.preview(manager, a), await first.preview(manager, b)]
    const [won, lost] = await ordered(() => first.confirm(manager, a, left.fingerprint), () => second.confirm(manager, b, right.fingerprint))
    assert.deepEqual([won.outcome, lost.outcome], ['saved', 'changed'])
  })
})

// ระบบเพื่อนส่งซ้ำพร้อมกัน คนตรวจกดพร้อมกัน และเพิกถอนกุญแจระหว่างส่ง
test('CFR-01.02 FR-01.07 native keeps one received batch and one result across connections', { skip: needsNativePostgres }, async () => {
  const { offering } = await addPlanCourse(1994, 1)
  const [{ key_id: keyId }] = await asDatabaseOwner(async () => (await database.query(`INSERT INTO p32.partner_api_keys (caller_system, interfaces, key_hash, expires_at)
    VALUES ('P31', '{IF02}', sha256('native'), now() + INTERVAL '1 day') RETURNING key_id`)).rows)
  const pack = (batchId, ref) => readImportPack({
    schema_version: '1.0', interface_id: 'IF02', source_system: 'P31', target_system: 'P32', batch_id: batchId, exported_at: '2026-12-25T03:00:00Z',
    period: { academic_year_id: 'AY2573', term_id: '1' }, attachments: [],
    records: [{ source_record_id: ref, source_record_version: 1, data: { approved_project_id: ref, approval_status: 'approved', proposal_version: 1, member_refs: [ref + '-S'], advisor_ref: ref + '-T' } }],
  }, 'IF02')
  await withAppConnections(2, async (one, two) => {
    const [sender, resender] = [one, two].map(createPartnerRepository)
    const [reviewer, other] = [one, two].map(createDataImportRepository)
    const ordered = async (early, late) => {
      await one.query('BEGIN')
      const done = await early()
      const pending = late()
      await assertBlocked(two, pending)
      await one.query('COMMIT')
      return [done, await pending.catch((error) => error.code)]
    }
    const checksum = 'a'.repeat(64)
    const [created, known] = await ordered(() => sender.receive(keyId, pack('PARTNER-1', 'PARTNER-P'), checksum), () => resender.receive(keyId, pack('PARTNER-1', 'PARTNER-P'), checksum))
    assert.deepEqual([created.outcome, known.outcome, known.receipt], ['created', 'known', created.receipt])
    const conflicting = await ordered(() => sender.receive(keyId, pack('PARTNER-2', 'PARTNER-Q'), checksum), () => resender.receive(keyId, pack('PARTNER-2', 'PARTNER-X'), checksum))
    assert.deepEqual(conflicting.map((result) => result.outcome), ['created', 'conflict'])

    // คนหนึ่งไม่รับ อีกคนกดยืนยันจากผลตรวจที่เปิดค้างไว้: ผลเดียวเท่านั้น และไม่มีโครงงานค้าง
    const receivedId = created.receipt.import_batch_id
    const received = { ...await reviewer.readReceived(manager, receivedId), courseOfferingId: offering, managers: {} }
    const { fingerprint, canConfirm } = await reviewer.preview(manager, received)
    assert.equal(canConfirm, true)
    assert.deepEqual(await ordered(() => reviewer.rejectReceived(manager, receivedId, 'ทดสอบ'), () => other.confirm(manager, received, fingerprint)), ['saved', 'P3202'])
    const projects = await asDatabaseOwner(async () => (await database.query("SELECT 1 FROM p32.project_sources WHERE project_ref LIKE 'PARTNER-%'")).rows)
    assert.equal(projects.length, 0)
    assert.equal((await sender.receipt(keyId, receivedId)).status, 'rejected')

    // เพิกถอนก่อน การส่งที่รออยู่ต้องถูกปฏิเสธ
    await database.query('BEGIN')
    await database.exec('RESET ROLE')
    await database.query('UPDATE p32.partner_api_keys SET revoked_at = now() WHERE key_id = $1', [keyId])
    const late = resender.receive(keyId, pack('PARTNER-3', 'PARTNER-R'), checksum)
    await assertBlocked(two, late)
    await database.query('COMMIT')
    await database.exec('SET ROLE p32_app')
    assert.equal((await late).outcome, 'unauthenticated')
  })
})

// กดเตรียมหรือกดส่งพร้อมกันจากสองแท็บ ต้องไม่ได้สองแพ็กหรือส่งซ้อนกัน
test('FR-16.04 native prepares one pack and sends it once across connections', { skip: needsNativePostgres }, async () => {
  const { offering, projects: [project] } = await addPlanCourse(1992, 1)
  await asDatabaseOwner(() => database.query(`INSERT INTO p32.project_sources (project_id, source_system, project_ref, source_record_id, proposal_version)
    VALUES ($1, 'P31', 'NATIVE-EXPORT', 'NATIVE-EXPORT', 1)`, [project]))
  await withAppConnections(2, async (one, two) => {
    const [first, second] = [one, two].map(createDataExportRepository)
    const ordered = async (early, late) => {
      await one.query('BEGIN')
      const done = await early()
      const pending = late()
      await assertBlocked(two, pending)
      await one.query('COMMIT')
      return [done, await pending]
    }
    const source = await first.source(manager, offering)
    const save = (repository) => repository.save(manager, offering, source.fingerprint, buildIf03Pack(source))
    const [saved, late] = await ordered(() => save(first), () => save(second))
    assert.deepEqual([saved.outcome, late.outcome], ['saved', 'changed'])

    const [sending, busy] = await ordered(() => first.start(manager, saved.exportId, 'api'), () => second.start(manager, saved.exportId, 'api'))
    assert.deepEqual([sending.outcome, busy.outcome], ['started', 'busy'])
    assert.equal(await second.record(sending.attemptId, { state: 'waiting', importBatchId: 'IMP-NATIVE' }), 'waiting')

    // ถอนผู้ดูแลก่อน การส่งที่ค้างอยู่ต้องถูกปฏิเสธ
    await database.query('BEGIN')
    await database.exec('RESET ROLE')
    await database.query('DELETE FROM p32.course_manager_assignments WHERE user_id = $1 AND course_offering_id = $2', [manager, offering])
    const revoked = second.start(manager, saved.exportId, 'api')
    await assertBlocked(two, revoked)
    await database.query('COMMIT')
    await database.exec('SET ROLE p32_app')
    assert.equal((await revoked).outcome, 'not_found')
  })
})

// OVERVIEW: สถานะงานต่อกลุ่ม ใช้ทั้งคิว "รอคุณ" และหน้า "ทุกกลุ่ม" ผู้ดูแลเห็นเฉพาะข้อเท็จจริงที่หน้าเดิมของตนเปิดได้
const STAGE_KEYS = ['report1', 'report2', 'continuation', 'report3', 'examRequest', 'exam', 'correction', 'thesis', 'receipt']

async function overviewProjects(area, actor) {
  const projects = []
  let after = null
  do {
    const response = await examCall(`/api/v1/${area}/work-overview` + (after ? '?after=' + after : ''), actor)
    assert.equal(response.status, 200, area)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    const page = await response.json()
    projects.push(...page.projects)
    after = page.nextCursor
  } while (after !== null)
  return projects
}

// คืนสถานะของโครงงานเดียวแบบย่อ { report1: 'you', ... } หรือ null เมื่อบทบาทนั้นไม่เห็นโครงงาน
async function overviewStates(area, actor, project) {
  const found = (await overviewProjects(area, actor)).find((entry) => entry.projectId === project)
  return found ? Object.fromEntries(Object.entries(found.stages).map(([key, value]) => [key, value.state])) : null
}

const allStages = (changes = {}) => ({ ...Object.fromEntries(STAGE_KEYS.map((key) => [key, 'none'])), ...changes })
// ที่ปรึกษาไม่มีช่องจัดสอบและรับเล่ม เพราะหน้าของที่ปรึกษาไม่เปิดข้อมูลสองส่วนนั้น
const advised = (changes = {}) => ({ ...Object.fromEntries(STAGE_KEYS.filter((key) => key !== 'exam' && key !== 'receipt').map((key) => [key, 'none'])), ...changes })

test('TC17 OVERVIEW moves each report and continuation task between advisor and course manager without exposing unsigned work', async () => {
  const project = id(1901)
  await asDatabaseOwner(async () => {
    await database.query("INSERT INTO p32.projects VALUES ($1, $2, 'OVERVIEW A')", [project, id(11)])
    await database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'advisor')", [project, otherStudent, advisor])
  })
  const both = async () => [await overviewStates('course-manager', manager, project), await overviewStates('advisor', advisor, project)]
  assert.deepEqual(await both(), [allStages(), advised()])

  const submitted = await studentReportRequest('', {
    actor: otherStudent, project, body: Buffer.from('%PDF-1.7\noverview report\n%%EOF\n'),
  })
  assert.equal(submitted.status, 201)
  // ผู้ดูแลยังไม่รู้ว่ามีรายงานที่รอที่ปรึกษา
  assert.deepEqual(await both(), [allStages(), advised({ report1: 'you' })])

  assert.equal((await approveReport({ path: `/${project}/report-rounds/1/versions/1` })).status, 204)
  assert.deepEqual(await both(), [allStages({ report1: 'you' }), advised({ report1: 'done' })])
  const waiting = (await overviewProjects('course-manager', manager)).find((entry) => entry.projectId === project)
  assert.ok(Number.isFinite(Date.parse(waiting.stages.report1.since)))
  assert.deepEqual([waiting.groupLabel, waiting.courseCode, waiting.academicYear, waiting.termCode], ['OVERVIEW A', 'PROJECT', 2569, '1'])

  assert.ok((await managerReviewRequest({ path: `/${project}/report-rounds/1/versions/1` })).ok)
  assert.deepEqual(await both(), [allStages({ report1: 'done' }), advised({ report1: 'done' })])

  const created = await continuationRequest('student', `/projects/${project}`, {
    actor: otherStudent, fields: { title: 'ขอทำต่อ OVERVIEW', pdf },
  })
  assert.equal(created.status, 201)
  const { requestId } = await created.json()
  assert.deepEqual(await both(), [allStages({ report1: 'done', continuation: 'you' }), advised({ report1: 'done', continuation: 'you' })])

  assert.equal((await continuationRequest('advisor', `/${requestId}/assessments`, {
    actor: advisor, fields: { previous: '0', progressPercent: '85', chapter1Complete: 'true', chapter2Complete: 'true', chapter3Complete: 'true', pdf },
  })).status, 204)
  assert.deepEqual(await both(), [allStages({ report1: 'done', continuation: 'you' }), advised({ report1: 'done', continuation: 'waiting' })])

  assert.equal((await continuationRequest('course-manager', `/${requestId}/decision`, {
    actor: manager, fields: { outcome: 'changes_requested', note: 'แนบเพิ่ม', pdf },
  })).status, 204)
  assert.deepEqual(await both(), [allStages({ report1: 'done', continuation: 'waiting' }), advised({ report1: 'done', continuation: 'waiting' })])
})

test('TC17 OVERVIEW follows exam request, correction, thesis and receipt tasks to the role that must act', async () => {
  const pending = id(1902)
  const request = await asDatabaseOwner(async () => {
    await database.query("INSERT INTO p32.projects VALUES ($1, $2, 'OVERVIEW B')", [pending, id(11)])
    await database.query("INSERT INTO p32.project_participants VALUES ($1, $2, 'student'), ($1, $3, 'advisor')", [pending, otherStudent, advisor])
    return (await database.query(`INSERT INTO p32.exam_requests (project_id, title, submitted_by, form_pdf, manuscript_pdf, supporting_pdf)
      VALUES ($1, 'คำขอสอบ OVERVIEW', $2, $3, $3, $3) RETURNING request_id`, [pending, otherStudent, pdf])).rows[0].request_id
  })
  const both = async (project) => [await overviewStates('course-manager', manager, project), await overviewStates('advisor', advisor, project)]
  assert.deepEqual(await both(pending), [allStages(), advised({ examRequest: 'you' })])
  assert.equal((await certifyExam(request)).status, 204)
  assert.deepEqual(await both(pending), [allStages({ examRequest: 'you' }), advised({ examRequest: 'waiting' })])

  const revising = id(1903)
  const revisingRequest = await createPassedWithRevisions(revising, 'OVERVIEW C')
  // ผู้ดูแลยังต้องบันทึกวันประกาศผลและรายการแก้ไข
  assert.deepEqual(await both(revising), [allStages({ examRequest: 'done', exam: 'done', correction: 'you', thesis: 'none' }),
    advised({ examRequest: 'done', correction: 'waiting' })])

  const finished = id(1904)
  await preparePlan10Thesis(finished, 'OVERVIEW D', { approve: false })
  const passed = { examRequest: 'done', exam: 'done', correction: 'done' }
  const advisorPassed = { examRequest: 'done', correction: 'done' }
  assert.deepEqual(await both(finished), [allStages({ ...passed, thesis: 'you', receipt: 'none' }), advised({ ...advisorPassed, thesis: 'waiting' })])
  const { rows: [{ request_id: thesisRequest }] } = await asDatabaseOwner(() =>
    database.query('SELECT request_id FROM p32.exam_requests WHERE project_id = $1', [finished]))
  assert.equal((await examCall(`/api/v1/course-manager/theses/${thesisRequest}/versions/2/binding-decision`, manager, {
    json: { outcome: 'approved' },
  })).status, 204)
  assert.deepEqual(await both(finished), [allStages({ ...passed, thesis: 'done', receipt: 'waiting' }), advised({ ...advisorPassed, thesis: 'done' })])
  assert.equal((await sendReceipt(thesisRequest, 2, 0, 'overview')).status, 201)
  assert.deepEqual(await both(finished), [allStages({ ...passed, thesis: 'done', receipt: 'you' }), advised({ ...advisorPassed, thesis: 'done' })])
  assert.equal((await reviewReceipt(thesisRequest, 1, { outcome: 'accepted' })).status, 204)
  assert.deepEqual(await both(finished), [allStages({ ...passed, thesis: 'done', receipt: 'done' }), advised({ ...advisorPassed, thesis: 'done' })])
  assert.ok(revisingRequest)
})

async function dueOf(area, actor, project) {
  const found = (await overviewProjects(area, actor)).find((entry) => entry.projectId === project)
  return Object.fromEntries(Object.entries(found.stages).flatMap(([key, value]) => value.dueOn ? [[key, value.dueOn]] : []))
}

test('TC17 OVERVIEW carries the recorded report deadline to both roles and drops a cancelled one', async () => {
  const project = id(1901)
  const asOwner = (sql, values) => asDatabaseOwner(() => database.query(sql, values))
  // กำหนดส่งรอบ 2 และ 3 ของรายวิชานี้ถูกตั้งไว้โดย test ปฏิทินก่อนหน้า
  const { rows } = await asOwner(`SELECT event_id, report_round_number AS round, starts_on::text AS day FROM p32.course_schedule_events
    WHERE course_offering_id = $1 AND report_round_number IS NOT NULL AND NOT cancelled ORDER BY report_round_number`, [id(11)])
  const expected = Object.fromEntries(rows.map((row) => ['report' + row.round, row.day]))
  const second = rows.find((row) => row.round === 2)
  assert.ok(second)
  assert.deepEqual(await dueOf('course-manager', manager, project), expected)
  assert.deepEqual(await dueOf('advisor', advisor, project), expected)
  await asOwner('UPDATE p32.course_schedule_events SET cancelled = TRUE, revision = revision + 1 WHERE event_id = $1', [second.event_id])
  try {
    const { report2, ...rest } = expected
    assert.deepEqual(await dueOf('advisor', advisor, project), rest)
  } finally {
    await asOwner('UPDATE p32.course_schedule_events SET cancelled = FALSE, revision = revision + 1 WHERE event_id = $1', [second.event_id])
  }
  // ถอน migration แล้วต้องกลับเป็นพฤติกรรมเดิม (ที่ปรึกษาได้เฉพาะงานรอ) และลงซ้ำได้
  await asMigrator(() => executeMigration(dropOverviewStatus))
  try {
    assert.equal(await overviewStates('advisor', advisor, project), null)
  } finally {
    await asMigrator(() => executeMigration(addOverviewStatus))
  }
  assert.deepEqual(await overviewStates('advisor', advisor, project), advised({ report1: 'done', continuation: 'waiting' }))
})

test('TC17 OVERVIEW rechecks role, assignment, account and session on every call', async () => {
  const project = id(1902)
  const call = (area, actor, query = '') => examCall(`/api/v1/${area}/work-overview${query}`, actor)
  assert.equal((await call('course-manager', '')).status, 401)
  assert.equal((await call('course-manager', student)).status, 403)
  assert.equal((await call('course-manager', advisor)).status, 403)
  assert.equal((await call('advisor', manager)).status, 403)
  assert.equal((await call('course-manager', manager, '?after=not-a-uuid')).status, 400)
  assert.equal((await call('course-manager', manager, '?role=advisor')).status, 400)
  assert.equal(await overviewStates('course-manager', otherManager, project), null)
  assert.equal(await overviewStates('advisor', otherAdvisor, project), null)

  const without = async (remove, restore, values, check) => {
    await asDatabaseOwner(() => database.query(remove, values))
    try {
      await check()
    } finally {
      await asDatabaseOwner(() => database.query(restore, values))
    }
  }
  await without(
    'DELETE FROM p32.course_manager_assignments WHERE course_offering_id = $1 AND user_id = $2',
    'INSERT INTO p32.course_manager_assignments VALUES ($1, $2)', [id(11), manager],
    async () => assert.equal(await overviewStates('course-manager', manager, project), null),
  )
  await without(
    "DELETE FROM p32.project_participants WHERE project_id = $1 AND user_id = $2 AND relationship = 'advisor'",
    "INSERT INTO p32.project_participants VALUES ($1, $2, 'advisor')", [id(1901), advisor],
    async () => assert.equal(await overviewStates('advisor', advisor, id(1901)), null),
  )
  await without(
    "DELETE FROM p32.user_roles WHERE user_id = $1 AND role_code = 'course_manager'",
    "INSERT INTO p32.user_roles (user_id, role_code, assigned_by) VALUES ($1, 'course_manager', $1)", [manager],
    async () => assert.equal((await call('course-manager', manager)).status, 403),
  )
  await without(
    'UPDATE p32.users SET is_active = FALSE WHERE user_id = $1',
    'UPDATE p32.users SET is_active = TRUE WHERE user_id = $1', [advisor],
    async () => assert.equal((await call('advisor', advisor)).status, 401),
  )
  assert.equal((await call('course-manager', manager)).status, 200)
  const menu = async (actor) => (await (await examCall('/api/v1/report-menu', actor)).json()).items
  assert.ok((await menu(manager)).includes('manager-overview'))
  assert.ok(!(await menu(advisor)).includes('manager-overview'))
  assert.ok((await menu(advisor)).includes('advisor-overview'))
  assert.ok(!(await menu(manager)).includes('advisor-overview'))
  // ฟังก์ชันภายในเรียกจากบทบาทแอปได้เฉพาะตัวอ่านรวม
  await assert.rejects(database.query('SELECT * FROM p32.exam_results'), { code: '42501' })
})

test('TC17 OVERVIEW covers scheduling, advisor corrections and thesis reviews, failed outcomes and paging', async () => {
  const project = id(1905)
  const request = await createPassedWithRevisions(project, 'OVERVIEW E')
  const manage = async () => overviewStates('course-manager', manager, project)
  const advise = async () => overviewStates('advisor', advisor, project)
  const asOwner = (sql, values = [request]) => asDatabaseOwner(() => database.query(sql, values))
  const row = (sql, values) => asOwner(sql, values).then(({ rows }) => rows[0])

  // ยังไม่ประกาศผลและยังไม่มีรายการแก้ → ผู้ดูแล, มีครบแล้ว → รอนักศึกษา
  await asOwner(`INSERT INTO p32.exam_result_announcements (request_id, sequence, announced_on, note, evidence_pdf, recorded_by)
    VALUES ($1, 1, DATE '2026-11-21', 'ประกาศสมมติ', $2, $3)`, [request, pdf, manager])
  await asOwner(`INSERT INTO p32.exam_correction_items (request_id, item_number, instruction, recorded_by)
    VALUES ($1, 1, 'แก้บทที่ 4', $2)`, [request, manager])
  assert.equal((await manage()).correction, 'waiting')
  assert.deepEqual(await advise(), advised({ examRequest: 'done', correction: 'waiting' }))
  // กำหนดแก้ 14 วันนับจากวันประกาศผล เห็นตรงกันทั้งสองบทบาท
  assert.equal((await dueOf('course-manager', manager, project)).correction, '2026-12-05')
  assert.equal((await dueOf('advisor', advisor, project)).correction, '2026-12-05')

  assert.equal((await examCall(`/api/v1/student/exam-corrections/${request}/versions`, otherStudent, {
    fields: { previous: '0', note: 'สรุปการแก้', pdf },
  })).status, 201)
  assert.deepEqual(await advise(), advised({ examRequest: 'done', correction: 'you' }))
  assert.equal((await examCall(`/api/v1/advisor/exam-corrections/${request}/versions/1/review`, advisor, {
    json: { items: [{ itemNumber: 1, outcome: 'accepted' }] },
  })).status, 204)
  assert.deepEqual(await advise(), advised({ examRequest: 'done', correction: 'done', thesis: 'waiting' }))
  assert.deepEqual([(await manage()).correction, (await manage()).thesis], ['done', 'waiting'])

  assert.equal((await examCall(`/api/v1/student/theses/${request}/versions`, otherStudent, {
    fields: { previous: '0', pdf },
  })).status, 201)
  assert.deepEqual(await advise(), advised({ examRequest: 'done', correction: 'done', thesis: 'you' }))
  assert.equal((await manage()).thesis, 'waiting')

  // ถอยข้อมูลสมมติเพื่อดูขั้นก่อนมีผลสอบและผลไม่ผ่าน ด้วยโครงงานใหม่
  const scheduled = id(1906)
  const exam = await createPassedWithRevisions(scheduled, 'OVERVIEW F')
  await asOwner('DELETE FROM p32.exam_results WHERE request_id = $1', [exam])
  // พ้นวันสอบแล้วและไม่ได้มอบหมายกรรมการบันทึกผล
  assert.equal((await overviewStates('course-manager', manager, scheduled)).exam, 'you')
  await asOwner(`INSERT INTO p32.exam_result_delegations (request_id, schedule_revision, user_id, assigned_by)
    VALUES ($1, 1, $2, $3)`, [exam, examiner, manager])
  assert.equal((await overviewStates('course-manager', manager, scheduled)).exam, 'waiting')
  await asOwner(`INSERT INTO p32.exam_results (request_id, schedule_revision, outcome, note, recorded_by, assessment_pdf)
    VALUES ($1, 1, 'failed', 'ไม่ผ่าน', $2, $3)`, [exam, manager, pdf])
  const failed = await overviewStates('course-manager', manager, scheduled)
  assert.deepEqual([failed.exam, failed.correction, failed.thesis, failed.receipt], ['failed', 'none', 'none', 'none'])

  // หน้าละไม่เกิน 20 โครงงาน ไม่ซ้ำ และ cursor ไปต่อได้
  const first = await (await examCall('/api/v1/course-manager/work-overview', manager)).json()
  // ผู้ดูแลคนนี้ถูกเทสต์ก่อนหน้ามอบหมายหลายรายวิชา จึงนับตามการมอบหมายจริง
  const { count } = await row(`SELECT count(*)::int AS count FROM p32.projects AS p
    JOIN p32.course_manager_assignments AS a USING (course_offering_id) WHERE a.user_id = $1`, [manager])
  assert.equal(first.projects.length, 20)
  assert.equal(first.nextCursor, first.projects[19].projectId)
  const everything = await overviewProjects('course-manager', manager)
  assert.equal(new Set(everything.map((entry) => entry.projectId)).size, count)
  // คำขอสอบฉบับใหม่กว่าเป็นฉบับที่ใช้ กำหนดแก้ของฉบับเก่าต้องไม่ค้างมาแสดง
  await asOwner(`INSERT INTO p32.exam_requests (project_id, version_number, title, submitted_by, form_pdf, manuscript_pdf, supporting_pdf)
    VALUES ($1, 2, 'คำขอสอบรอบใหม่', $2, $3, $3, $3)`, [project, otherStudent, pdf])
  assert.equal((await dueOf('advisor', advisor, project)).correction, undefined)
  assert.equal((await dueOf('course-manager', manager, project)).correction, undefined)
})
