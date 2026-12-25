import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import { createApp } from './app.js'
import { createAuthorizationRepository } from './modules/authorization/authorization.repository.js'
import { createAuthorizationService } from './modules/authorization/authorization.service.js'
import { createSystemLogRepository } from './modules/logs/system-log.repository.js'
import { createRoleRepository } from './modules/roles/roles.repository.js'
import { createRoleService } from './modules/roles/roles.service.js'
import { createRoleChangeRuntimeRepository } from './modules/roles/role-change.runtime.repository.js'
import { createRoleChangeService } from './modules/roles/role-change.service.js'
import { createUserSearchRuntimeRepository } from './modules/users/user-search.runtime.repository.js'
import { createUserSearchService } from './modules/users/user-search.service.js'
import { createUserRolesRuntimeRepository } from './modules/users/user-roles.runtime.repository.js'
import { createUserRolesService } from './modules/users/user-roles.service.js'
import { createCourseDocumentsRepository } from './modules/courses/course-documents.repository.js'
import { createCourseScheduleRepository } from './modules/courses/course-schedule.repository.js'
import { createReportWindowRepository } from './modules/courses/report-window.repository.js'
import { createCourseAnnouncementsRepository } from './modules/courses/course-announcements.repository.js'
import { createCourseManagerReportRepository } from './modules/reports/course-manager-report.repository.js'
import { createAdvisorReportRepository } from './modules/reports/advisor-report.repository.js'
import { createThesisReviewRepository } from './modules/exam-requests/thesis-review.repository.js'
import { createExamCorrectionRepository } from './modules/exam-requests/exam-correction.repository.js'
import { createExamRequestRepository } from './modules/exam-requests/exam-request.repository.js'
import { createPortfolioRepository } from './modules/portfolio/portfolio.repository.js'
import { createPortfolioViewerRepository } from './modules/portfolio/portfolio-viewer.repository.js'
import { createProfileRepository } from './modules/profile/profile.repository.js'
import { createPrivacyRepository } from './modules/privacy/privacy.repository.js'
import { createSignatureRepository } from './modules/signature/signature.repository.js'
import { createSpecialCaseRepository } from './modules/special-cases/special-case.repository.js'
import { createContinuationRepository } from './modules/continuation/continuation.repository.js'
import { createDocumentHubRepository } from './modules/documents/document-hub.repository.js'
import { createWorkOverviewRepository } from './modules/overview/work-overview.repository.js'
import { createReportSubmissionRepository } from './modules/reports/report-submission.repository.js'
import { createReportNotificationsRepository } from './modules/reports/report-notifications.repository.js'
import { readAuthConfig } from './config/auth.config.js'
import { readLineConfig } from './config/line.config.js'
import { readMailConfig } from './config/mail.config.js'
import { readPartnerConfig } from './config/partner.config.js'
import { createDataExportRepository } from './modules/exports/data-export.repository.js'
import { createPartnerRepository } from './modules/partners/partner.repository.js'
import { createP1p2Client } from './modules/exports/p1p2-client.js'
import { createEmailWorker, createLineWorker } from './modules/notifications/delivery-worker.js'
import { createLineClient } from './modules/notifications/line-client.js'
import { createMailSender } from './modules/notifications/mail-sender.js'
import { createNotificationRepository } from './modules/notifications/notification.repository.js'
import { createDataImportRepository } from './modules/imports/data-import.repository.js'
import { loadMockImportTools } from './modules/imports/import-preview.mock.js'
import { createJwtService } from './security/jwt.js'
import { createSessionCookie } from './modules/auth/session.cookie.js'
import { createSessionRepository } from './modules/auth/session.repository.js'
import { createSessionAuthService } from './modules/auth/session-auth.service.js'
import { createRequireSession } from './modules/auth/auth.middleware.js'
import { createCsrfProtection } from './security/csrf.js'
import { createSessionService } from './modules/auth/session.service.js'
import { createLoginCsrfProtection } from './security/login-csrf.js'
import { createLoginCsrfCookie } from './modules/auth/login-csrf.cookie.js'
import { createAuthRepository } from './modules/auth/auth.repository.js'
import { createAuthService } from './modules/auth/auth.service.js'
import { hashPassword } from './security/password.js'

const port = 3003
let databasePool

try {
    // ตรวจค่าตั้งก่อนโหลด pool และเปิดรับคำขอ
    const authConfig = readAuthConfig(process.env)
    const mailConfig = readMailConfig(process.env, authConfig.environment)
    const lineConfig = readLineConfig(process.env, authConfig.environment)
    const line = lineConfig && { ...lineConfig, client: createLineClient(lineConfig) }
    const partnerConfig = readPartnerConfig(process.env, authConfig.environment)
    const partner = partnerConfig && { mode: partnerConfig.mode, client: createP1p2Client(partnerConfig) }

    const { pool } = await import('./database/pool.js')
    databasePool = pool

    const authRepository = createAuthRepository(pool)
    // สร้างเพียงครั้งเดียว เพื่อใช้ตรวจแบบเดียวกันเมื่อไม่พบชื่อบัญชี
    const dummyPasswordHash = await hashPassword(randomBytes(32).toString('hex'))
    const authService = createAuthService({
        findUserByUsername: authRepository.findUserByUsername,
        findUserById: authRepository.findUserById,
        dummyPasswordHash,
    })
    const sessionRepository = createSessionRepository(pool)

    const sessionService = createSessionService({
        sessionRepository,
        csrfProtection: createCsrfProtection(authConfig.csrfSecretHex),
    })

    const jwtService = createJwtService({
        secretHex: authConfig.jwtSecretHex,
    })

    const sessionCookie = createSessionCookie(authConfig.cookie)
    const loginCsrfProtection = createLoginCsrfProtection({
        secretHex: authConfig.csrfSecretHex,
    })
    const loginCsrfCookie = createLoginCsrfCookie(authConfig.cookie.options)

    const sessionAuthService = createSessionAuthService({
        jwtService,
        sessionRepository,
    })

    const requireSession = createRequireSession({
        sessionCookie,
        sessionAuthService,
    })

    const authorizationRepository = createAuthorizationRepository(pool)
    const authorizationService = createAuthorizationService({ authorizationRepository })
    const roleRepository = createRoleRepository(pool)
    const roleService = createRoleService({ roleRepository })
    const roleChangeRepository = createRoleChangeRuntimeRepository(pool)
    const roleChangeService = createRoleChangeService({ roleChangeRepository })
    const userSearchRepository = createUserSearchRuntimeRepository(pool)
    const userSearchService = createUserSearchService({ userSearchRepository })
    const userRolesRepository = createUserRolesRuntimeRepository(pool)
    const userRolesService = createUserRolesService({ userRolesRepository })

    const mockImportTools = await loadMockImportTools({
        environment: authConfig.environment,
        enabled: process.env.P32_ENABLE_IMPORT_MOCK,
        pool,
    })

    const reportWorkflowEnabled =
        authConfig.environment === 'development' && process.env.P32_ENABLE_REPORT_SUBMISSION === 'true'

    const notificationRepository = reportWorkflowEnabled ? createNotificationRepository(pool) : undefined

    const app = createApp({
        notificationRepository,
        emailMode: mailConfig === null ? 'off' : mailConfig.testRecipient ? 'test' : 'on',
        line,
        mockImportTools,
        dataImportRepository: reportWorkflowEnabled ? createDataImportRepository(pool) : undefined,
        partnerRepository: reportWorkflowEnabled ? createPartnerRepository(pool) : undefined,
        dataExportRepository: reportWorkflowEnabled ? createDataExportRepository(pool) : undefined,
        partner,
        systemLogRepository: createSystemLogRepository(pool),
        courseDocumentsRepository: authConfig.environment === 'development' ? createCourseDocumentsRepository(pool) : undefined,
        courseScheduleRepository: authConfig.environment === 'development' ? createCourseScheduleRepository(pool) : undefined,
        courseAnnouncementsRepository: authConfig.environment === 'development' ? createCourseAnnouncementsRepository(pool) : undefined,
        examCorrectionRepository: reportWorkflowEnabled ? createExamCorrectionRepository(pool) : undefined,
        thesisReviewRepository: reportWorkflowEnabled ? createThesisReviewRepository(pool) : undefined,
        examRequestRepository: reportWorkflowEnabled ? createExamRequestRepository(pool) : undefined,
        continuationRepository: reportWorkflowEnabled ? createContinuationRepository(pool) : undefined,
        documentHubRepository: reportWorkflowEnabled ? createDocumentHubRepository(pool) : undefined,
        workOverviewRepository: reportWorkflowEnabled ? createWorkOverviewRepository(pool) : undefined,
        specialCaseRepository: reportWorkflowEnabled ? createSpecialCaseRepository(pool) : undefined,
        portfolioRepository: reportWorkflowEnabled ? createPortfolioRepository(pool) : undefined,
        portfolioViewerRepository: reportWorkflowEnabled ? createPortfolioViewerRepository(pool) : undefined,
        profileRepository: reportWorkflowEnabled ? createProfileRepository(pool) : undefined,
        privacyRepository: reportWorkflowEnabled ? createPrivacyRepository(pool) : undefined,
        signatureRepository: reportWorkflowEnabled ? createSignatureRepository(pool) : undefined,
        reportNotificationsRepository: reportWorkflowEnabled ? createReportNotificationsRepository(pool) : undefined,
        reportSubmissionRepository: reportWorkflowEnabled ? createReportSubmissionRepository(pool) : undefined,
        reportWindowRepository: reportWorkflowEnabled ? createReportWindowRepository(pool) : undefined,
        advisorReportRepository: reportWorkflowEnabled ? createAdvisorReportRepository(pool) : undefined,
        courseManagerReportRepository: reportWorkflowEnabled ? createCourseManagerReportRepository(pool) : undefined,
        authorizationService,
        roleService,
        roleChangeService,
        userSearchService,
        userRolesService,
        webOrigin: authConfig.webOrigin,
        requireSession,
        authService,
        jwtService,
        sessionService,
        sessionRepository,
        sessionCookie,
        loginCsrfProtection,
        loginCsrfCookie,
    })

    const server = app.listen(port, '127.0.0.1')

    // หากเปิดพอร์ตไม่สำเร็จ จะเข้า catch
    await once(server, 'listening')

    if (notificationRepository && mailConfig) {
        createEmailWorker({
            repository: notificationRepository, sendMail: createMailSender(mailConfig), webOrigin: authConfig.webOrigin,
        }).start()
    }
    if (notificationRepository && line) {
        createLineWorker({ repository: notificationRepository, lineClient: line.client, webOrigin: authConfig.webOrigin }).start()
    }

    console.log(`P32 API is running at http://127.0.0.1:${port}`)
} catch (error) {
    const message = error instanceof TypeError
        ? error.message
        : 'Unexpected startup error'

    console.error('P32 startup failed:', message)
    process.exitCode = 1

    if (databasePool) {
        await databasePool.end().catch(() => {
            console.error('P32 database pool cleanup failed')
        })
    }
}
