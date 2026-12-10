const ADMIN_DEMO_USER_ID = '00000000-0000-4000-8000-000000000001'

export const REPORT_DEMO_ADVISOR = {
    userId: '00000032-0000-4000-8000-000000000003',
    username: 'advisor_report_demo',
    email: 'advisor_report_demo@example.test',
    displayName: 'ที่ปรึกษาทดสอบรายงาน',
    roleCode: 'advisor',
    assignedByUserId: ADMIN_DEMO_USER_ID,
    passwordEnvName: 'P32_SEED_ADVISOR_PASSWORD',
}

export const REPORT_DEMO_COURSE_MANAGER = {
    userId: '00000032-0000-4000-8000-000000000004',
    username: 'course_manager_report_demo',
    email: 'course_manager_report_demo@example.test',
    displayName: 'ผู้ดูแลรายวิชาทดสอบรายงาน',
    roleCode: 'course_manager',
    assignedByUserId: ADMIN_DEMO_USER_ID,
    passwordEnvName: 'P32_SEED_COURSE_MANAGER_PASSWORD',
}

export const REPORT_WORKSPACE_USERS = [REPORT_DEMO_ADVISOR, REPORT_DEMO_COURSE_MANAGER]

export const DEVELOPMENT_USERS = [
    {
        userId: ADMIN_DEMO_USER_ID,
        username: 'admin_demo',
        email: 'admin_demo@example.test',
        displayName: 'ผู้ดูแลระบบทดสอบ',
        roleCode: 'system_admin',
        assignedByUserId: ADMIN_DEMO_USER_ID,
        passwordEnvName: 'P32_SEED_ADMIN_PASSWORD',
    },
    {
        userId: '00000000-0000-4000-8000-000000000002',
        username: 'student_demo',
        email: 'student_demo@example.test',
        displayName: 'นักศึกษาทดสอบ',
        roleCode: 'student',
        assignedByUserId: ADMIN_DEMO_USER_ID,
        passwordEnvName: 'P32_SEED_STUDENT_PASSWORD',
    },
]