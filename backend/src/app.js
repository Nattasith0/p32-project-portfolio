import express from 'express'
import { securityHeaders } from './middleware/security-headers.middleware.js'
import { healthRouter } from './modules/health/health.routes.js'
import { createAuthRouter } from './modules/auth/auth.routes.js'
import { createErrorRecorder, createLoginRecorder } from './modules/logs/system-log.recorder.js'
import { createSystemLogRouter } from './modules/logs/system-log.routes.js'
import { createRoleRouter } from './modules/roles/roles.routes.js'
import { createRoleChangeRouter } from './modules/roles/role-change.routes.js'
import { createUserSearchRouter } from './modules/users/user-search.routes.js'
import { createMockImportRouter } from './modules/imports/import-preview.routes.js'
import { createCourseManagerReportRouter } from './modules/reports/course-manager-report.routes.js'
import { createAdvisorReportRouter } from './modules/reports/advisor-report.routes.js'
import { createDocumentHubRouter } from './modules/documents/document-hub.routes.js'
import { createWorkOverviewRouter } from './modules/overview/work-overview.routes.js'
import { createCourseDocumentsRouter, createCourseFormTemplatesRouter } from './modules/courses/course-documents.routes.js'
import { createCourseScheduleRouter } from './modules/courses/course-schedule.routes.js'
import { createReportWindowRouter } from './modules/courses/report-window.routes.js'
import { createCourseAnnouncementsRouter } from './modules/courses/course-announcements.routes.js'
import { createThesisReviewRouter } from './modules/exam-requests/thesis-review.routes.js'
import { createExamCorrectionRouter } from './modules/exam-requests/exam-correction.routes.js'
import { createExamScheduleRouter } from './modules/exam-requests/exam-schedule.routes.js'
import { createExamRequestRouter } from './modules/exam-requests/exam-request.routes.js'
import { createPortfolioRouter } from './modules/portfolio/portfolio.routes.js'
import { createPortfolioViewerRouter } from './modules/portfolio/portfolio-viewer.routes.js'
import { createProfileRouter } from './modules/profile/profile.routes.js'
import { createSpecialCaseRouter } from './modules/special-cases/special-case.routes.js'
import { createContinuationRouter } from './modules/continuation/continuation.routes.js'
import { createReportMenuRouter } from './modules/reports/report-menu.routes.js'
import { createReportSubmissionRouter } from './modules/reports/report-submission.routes.js'
import { createReportNotificationsRouter } from './modules/reports/report-notifications.routes.js'
import { requestContext } from './middleware/request-context.middleware.js'
import { createApiErrorHandler } from './middleware/api-error.middleware.js'
import { createRequireOrigin } from './middleware/origin.middleware.js'

export function createApp({
    webOrigin,
    requireSession,
    authorizationService,
    roleService,
    roleChangeService,
    userSearchService,
    userRolesService,
    mockImportTools,
    systemLogRepository,
    continuationRepository,
    documentHubRepository,
    workOverviewRepository,
    specialCaseRepository,
    portfolioRepository,
    portfolioViewerRepository,
    profileRepository,
    examRequestRepository,
    examCorrectionRepository,
    thesisReviewRepository,
    reportSubmissionRepository,
    reportNotificationsRepository,
    advisorReportRepository,
    courseManagerReportRepository,
    courseAnnouncementsRepository,
    courseDocumentsRepository,
    courseScheduleRepository,
    reportWindowRepository,
    authService,
    jwtService,
    sessionService,
    sessionRepository,
    sessionCookie,
    loginCsrfProtection,
    loginCsrfCookie,
    logger = console,
}) {
    const app = express()

    app.disable('x-powered-by')
    app.use(securityHeaders)

    // ทุกคำขอมี request ID ก่อนเข้า routes
    app.use(requestContext)

    if (systemLogRepository !== undefined) {
        app.use(createErrorRecorder({ repository: systemLogRepository, logger }))
    }

    app.use('/api/health', healthRouter)

    app.use(
        '/api/v1/auth',
        createRequireOrigin({ webOrigin }),
        createAuthRouter({
            requireSession,
            authService,
            jwtService,
            sessionService,
            sessionRepository,
            sessionCookie,
            loginCsrfProtection,
            loginCsrfCookie,
            profileRepository,
            recordLogin: systemLogRepository && createLoginRecorder({ repository: systemLogRepository, logger }),
            logger,
        }),
    )

    if (profileRepository !== undefined) {
        app.use('/api/v1/profile', createProfileRouter({
            webOrigin, requireSession, sessionService, repository: profileRepository,
        }))
    }

    app.use(
        '/api/v1/admin/roles',
        createRequireOrigin({ webOrigin }),
        createRoleRouter({ requireSession, authorizationService, roleService }),
    )

    app.use(
        '/api/v1/admin/users',
        createRequireOrigin({ webOrigin }),
        createUserSearchRouter({ requireSession, authorizationService, userSearchService, userRolesService }),
    )

    // Router นี้บังคับ Origin/session/system_admin/CSRF ก่อนอ่าน JSON ภายใน
    app.use(
        '/api/v1/admin/role-changes',
        createRoleChangeRouter({
            webOrigin,
            requireSession,
            authorizationService,
            sessionService,
            roleChangeService,
        }),
    )

    if (systemLogRepository !== undefined) {
        app.use('/api/v1/admin/logs', createSystemLogRouter({
            webOrigin, requireSession, authorizationService, repository: systemLogRepository,
        }))
    }

    if (mockImportTools !== undefined) {
        app.use(
            '/api/v1/admin/imports',
            createMockImportRouter({
                webOrigin,
                requireSession,
                authorizationService,
                sessionService,
                mockImportTools,
            }),
        )
    }

    if (courseScheduleRepository !== undefined) {
        app.use('/api/v1/courses/:offeringId/schedule', createCourseScheduleRouter({
            webOrigin, requireSession, authorizationService, sessionService, courseScheduleRepository,
        }))
    }

    // ช่วงรับรายงานสามรอบของรายวิชา แยกจากวันกำหนดส่งในปฏิทิน
    if (reportWindowRepository !== undefined) {
        app.use('/api/v1/courses/:offeringId/report-windows', createReportWindowRouter({
            webOrigin, requireSession, authorizationService, sessionService, reportWindowRepository,
        }))
    }

    if (courseDocumentsRepository !== undefined) {
        app.use('/api/v1/courses/templates/engse212-2569-2', createCourseFormTemplatesRouter({
            requireSession, courseDocumentsRepository,
        }))
        app.use('/api/v1/courses/:offeringId/documents', createCourseDocumentsRouter({
            webOrigin, requireSession, authorizationService, sessionService, courseDocumentsRepository,
        }))
    }

    if (courseAnnouncementsRepository !== undefined) {
        app.use('/api/v1/courses', createCourseAnnouncementsRouter({
            webOrigin, requireSession, authorizationService, sessionService, courseAnnouncementsRepository,
        }))
    }

    // หน้ารวมเอกสารย้อนหลัง อ่านอย่างเดียว ไฟล์ยังดาวน์โหลดผ่านเส้นทางของแต่ละโมดูล
    if (documentHubRepository !== undefined) {
        for (const [area, role] of [['student', 'student'], ['advisor', 'advisor'], ['course-manager', 'course_manager'], ['examiner', 'examiner']]) {
            app.use(`/api/v1/${area}/documents`, createDocumentHubRouter({ requireSession, authorizationService, documentHubRepository, role }))
        }
    }

    // คิวรอดำเนินการและภาพรวมทุกกลุ่ม อ่านอย่างเดียว
    if (workOverviewRepository !== undefined) {
        for (const [area, role] of [['advisor', 'advisor'], ['course-manager', 'course_manager']]) {
            app.use(`/api/v1/${area}/work-overview`, createWorkOverviewRouter({ requireSession, authorizationService, workOverviewRepository, role }))
        }
    }

    if (continuationRepository !== undefined) {
        for (const [area, role] of [['student', 'student'], ['course-manager', 'course_manager'], ['advisor', 'advisor']]) {
            app.use(`/api/v1/${area}/continuation`, createContinuationRouter({
                webOrigin, requireSession, authorizationService, sessionService, continuationRepository, role,
            }))
        }
    }

    if (examRequestRepository !== undefined) {
        for (const [area, role] of [['student', 'student'], ['course-manager', 'course_manager']]) {
            app.use(`/api/v1/${area}/exam-requests`, createExamRequestRouter({
                webOrigin, requireSession, authorizationService, sessionService, examRequestRepository, role,
            }))
            app.use(`/api/v1/${area}/exam-schedules`, createExamScheduleRouter({
                webOrigin, requireSession, authorizationService, sessionService, examRequestRepository, role,
            }))
        }
        app.use('/api/v1/advisor/exam-requests', createExamRequestRouter({
            webOrigin, requireSession, authorizationService, sessionService, examRequestRepository, role: 'advisor',
        }))
        app.use('/api/v1/examiner/exam-schedules', createExamScheduleRouter({
            webOrigin, requireSession, authorizationService, sessionService, examRequestRepository, role: 'examiner',
        }))
    }

    if (examCorrectionRepository !== undefined) {
        for (const [area, role] of [['student', 'student'], ['course-manager', 'course_manager'], ['examiner', 'examiner'], ['advisor', 'advisor']]) {
            app.use(`/api/v1/${area}/exam-corrections`, createExamCorrectionRouter({
                webOrigin, requireSession, authorizationService, sessionService, repository: examCorrectionRepository, role,
            }))
        }
    }

    if (thesisReviewRepository !== undefined) {
        for (const [area, role] of [['student', 'student'], ['advisor', 'advisor'], ['course-manager', 'course_manager']]) {
            app.use(`/api/v1/${area}/theses`, createThesisReviewRouter({
                webOrigin, requireSession, authorizationService, sessionService, repository: thesisReviewRepository, role,
            }))
        }
    }

    if (specialCaseRepository !== undefined) {
        app.use('/api/v1/special-cases', createSpecialCaseRouter({
            webOrigin, requireSession, authorizationService, sessionService, repository: specialCaseRepository,
        }))
    }

    if (portfolioRepository !== undefined) {
        app.use('/api/v1/student/portfolio', createPortfolioRouter({
            webOrigin, requireSession, authorizationService, sessionService, repository: portfolioRepository,
        }))
    }

    if (portfolioViewerRepository !== undefined) {
        app.use('/api/v1/portfolio/shared', createPortfolioViewerRouter({
            requireSession, authorizationService, repository: portfolioViewerRepository,
        }))
    }

    if (reportNotificationsRepository !== undefined) {
        app.use('/api/v1/report-notifications', createReportNotificationsRouter({
            webOrigin, requireSession, sessionService, repository: reportNotificationsRepository,
        }))
    }

    const reportMenuRoles = []
    if (reportSubmissionRepository !== undefined) {
        reportMenuRoles.push('student')
        app.use(
            '/api/v1/projects',
            createReportSubmissionRouter({
                webOrigin, requireSession, authorizationService, sessionService, reportSubmissionRepository,
            }),
        )
    }

    if (advisorReportRepository !== undefined) {
        reportMenuRoles.push('advisor')
        app.use(
            '/api/v1/advisor/reports',
            createAdvisorReportRouter({
                webOrigin, requireSession, authorizationService, sessionService, advisorReportRepository,
            }),
        )
    }

    if (courseManagerReportRepository !== undefined) {
        reportMenuRoles.push('course_manager')
        app.use(
            '/api/v1/course-manager/reports',
            createCourseManagerReportRouter({
                webOrigin, requireSession, authorizationService, sessionService, courseManagerReportRepository,
            }),
        )
    }

    app.use(
        '/api/v1/report-menu',
        createReportMenuRouter({
            requireSession, authorizationService, enabledRoles: reportMenuRoles,
            continuationEnabled: continuationRepository !== undefined,
            documentHubEnabled: documentHubRepository !== undefined,
            workOverviewEnabled: workOverviewRepository !== undefined,
            examRequestsEnabled: examRequestRepository !== undefined,
            examCorrectionsEnabled: examCorrectionRepository !== undefined,
            thesisReviewsEnabled: thesisReviewRepository !== undefined,
            portfolioEnabled: portfolioRepository !== undefined,
            portfolioViewerEnabled: portfolioViewerRepository !== undefined,
            profileEnabled: profileRepository !== undefined,
            hasSpecialCaseProjects: specialCaseRepository && (async (userId) => (await specialCaseRepository.listProjects(userId, null)).projects.length > 0),
            courseContentEnabled: courseAnnouncementsRepository !== undefined,
            mockImportEnabled: mockImportTools !== undefined,
        }),
    )

    // ทำงานเมื่อไม่มี route ใดรับคำขอ
    app.use((request, response) => {
        response.set('Cache-Control', 'no-store')

        return response.status(404).json({
            code: 'NOT_FOUND',
            message: 'ไม่พบเส้นทางที่ร้องขอ',
            request_id: request.requestId,
        })
    })

    // Error handler ต้องอยู่หลัง routes
    app.use(createApiErrorHandler({ logger }))

    return app
}
